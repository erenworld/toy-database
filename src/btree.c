#include "btree.h"
#include "sqlite3.h"
#include "sqliteInt.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <assert.h>

static const u32 NODE_TYPE_SIZE = sizeof(uint8_t);
static const u32 NODE_TYPE_OFFSET = 0;

static const u32 IS_ROOT_SIZE = sizeof(uint8_t);
static const u32 IS_ROOT_OFFSET = NODE_TYPE_OFFSET + NODE_TYPE_SIZE;

static const u32 PARENT_POINTER_SIZE = sizeof(uint32_t);
static const u32 PARENT_POINTER_OFFSET = IS_ROOT_OFFSET + IS_ROOT_SIZE;
static const u32 COMMON_NODE_HEADER_SIZE =
    NODE_TYPE_SIZE + IS_ROOT_SIZE + PARENT_POINTER_SIZE;

static const u32 LEAF_NODE_NUM_CELLS_SIZE = sizeof(uint32_t);
static const u32 LEAF_NODE_NUM_CELLS_OFFSET = COMMON_NODE_HEADER_SIZE;
static const u32 LEAF_NODE_HEADER_SIZE =
    COMMON_NODE_HEADER_SIZE + LEAF_NODE_NUM_CELLS_SIZE;
static const u32 LEAF_NODE_KEY_SIZE = sizeof(uint32_t);
static const u32 LEAF_NODE_KEY_OFFSET = 0;
static const u32 LEAF_NODE_VALUE_SIZE = ROW_SIZE;
static const u32 LEAF_NODE_VALUE_OFFSET =
    LEAF_NODE_KEY_OFFSET + LEAF_NODE_KEY_SIZE;
static const u32 LEAF_NODE_CELL_SIZE =
    LEAF_NODE_KEY_SIZE + LEAF_NODE_VALUE_SIZE;
static const u32 LEAF_NODE_SPACE_FOR_CELLS =
    SQLITE_DEFAULT_PAGE_SIZE - LEAF_NODE_HEADER_SIZE;
static const u32 LEAF_NODE_MAX_CELLS =
    LEAF_NODE_SPACE_FOR_CELLS / LEAF_NODE_CELL_SIZE;
static const u32 LEAF_NODE_RIGHT_SPLIT_COUNT = (LEAF_NODE_MAX_CELLS + 1) / 2;
static const u32 LEAF_NODE_LEFT_SPLIT_COUNT =
    (LEAF_NODE_MAX_CELLS + 1) - LEAF_NODE_RIGHT_SPLIT_COUNT;

static const u32 INTERNAL_NODE_NUM_KEYS_SIZE = sizeof(uint32_t);
static const u32 INTERNAL_NODE_NUM_KEYS_OFFSET = COMMON_NODE_HEADER_SIZE;
static const u32 INTERNAL_NODE_RIGHT_CHILD_SIZE = sizeof(uint32_t);
static const u32 INTERNAL_NODE_RIGHT_CHILD_OFFSET =
    INTERNAL_NODE_NUM_KEYS_OFFSET + INTERNAL_NODE_NUM_KEYS_SIZE;
static const u32 INTERNAL_NODE_HEADER_SIZE = COMMON_NODE_HEADER_SIZE +
                                             INTERNAL_NODE_NUM_KEYS_SIZE +
                                             INTERNAL_NODE_RIGHT_CHILD_SIZE;
static const u32 INTERNAL_NODE_KEY_SIZE = sizeof(uint32_t);
static const u32 INTERNAL_NODE_CHILD_SIZE = sizeof(uint32_t);
static const u32 INTERNAL_NODE_CELL_SIZE =
    INTERNAL_NODE_KEY_SIZE + INTERNAL_NODE_CHILD_SIZE;

enum NODE_TYPE { INTERNAL_NODE, LEAF_NODE };

static u32 get4byte(const void *p) {
  u32 v;
  memcpy(&v, p, sizeof(u32));
  return v;
}

static void put4byte(void *p, u32 v) {
  memcpy(p, &v, sizeof(u32));
}

static void *internalNodeNumKeys(void *pNode) {
  return pNode + INTERNAL_NODE_NUM_KEYS_OFFSET;
}

static void *internalNodeRightChild(void *pNode) {
  return pNode + INTERNAL_NODE_RIGHT_CHILD_OFFSET;
}

static void *internalNodeCell(void *pNode, u32 cell_num) {
  return pNode + INTERNAL_NODE_HEADER_SIZE + cell_num * INTERNAL_NODE_CELL_SIZE;
}

static void *internalNodeKey(void *pNode, u32 key_num) {
  return internalNodeCell(pNode, key_num) + INTERNAL_NODE_CHILD_SIZE;
}

static void *internalNodeChild(void *pNode, u32 child_num) {
  u32 num_keys = get4byte(internalNodeNumKeys(pNode));

  if( child_num > num_keys ) {
    printf("Tried to access child_num %u > num_keys %u\n", child_num, num_keys);
    exit(EXIT_FAILURE);
  } else if( child_num == num_keys ) {
    return internalNodeRightChild(pNode);
  } else {
    return internalNodeCell(pNode, child_num);
  }
}

static void *leafNodeNumCells(void *pNode) {
  return pNode + LEAF_NODE_NUM_CELLS_OFFSET;
}

static void *nodeType(void *pNode) {
  return pNode + NODE_TYPE_OFFSET;
}

static void *nodeIsRoot(void *pNode) {
  return pNode + IS_ROOT_OFFSET;
}

static void *leafNodeCell(void *pNode, u32 cell_num) {
  return (pNode + LEAF_NODE_HEADER_SIZE + (LEAF_NODE_CELL_SIZE * cell_num));
}

static void *leafNodeKey(void *pNode, u32 cell_num) {
  void *cell = leafNodeCell(pNode, cell_num);
  return cell + LEAF_NODE_KEY_OFFSET;
}

static void *leafNodeValue(void *pNode, u32 cell_num) {
  void *cell = leafNodeCell(pNode, cell_num);
  return (cell + LEAF_NODE_VALUE_OFFSET);
}

static void initializeLeafNode(void *pNode) {
  *(uint8_t *)nodeType(pNode) = LEAF_NODE;
  *(uint8_t *)nodeIsRoot(pNode) = 0;
  put4byte(leafNodeNumCells(pNode), 0);
}

static void initializeInternalNode(void *pNode) {
  *(uint8_t *)nodeType(pNode) = INTERNAL_NODE;
  *(uint8_t *)nodeIsRoot(pNode) = 0;
  put4byte(internalNodeNumKeys(pNode), 0);
}

void sqlite3BtreeInit(sqlite3 *db) {
  void *pRoot = sqlite3PagerGet(db->pPager, 0);
  initializeLeafNode(pRoot);
  *(uint8_t *)nodeIsRoot(pRoot) = 1;
}

static void createNewRoot(BtCursor *pCur, u32 right_child_page_num) {
  void *pRoot = sqlite3PagerGet(pCur->db->pPager, 0);
  u32 left_child_page_num = sqlite3PagerPagecount(pCur->db->pPager);
  void *pLeft = sqlite3PagerGet(pCur->db->pPager, left_child_page_num);

  memcpy(pLeft, pRoot, SQLITE_DEFAULT_PAGE_SIZE);
  *(uint8_t *)nodeIsRoot(pLeft) = 0;
  initializeInternalNode(pRoot);
  *(uint8_t *)nodeIsRoot(pRoot) = 1;

  put4byte(internalNodeNumKeys(pRoot), 1);
  put4byte(internalNodeRightChild(pRoot), right_child_page_num);
  put4byte(internalNodeChild(pRoot, 0), left_child_page_num);

  u32 left_num_cells = get4byte(leafNodeNumCells(pLeft));
  u32 left_max_key = get4byte(leafNodeKey(pLeft, left_num_cells - 1));
  put4byte(internalNodeKey(pRoot, 0), left_max_key);
}

static void leafNodeSplitAndInsert(BtCursor *pCur, u32 key, void *value) {
  void *pOld = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  u32 new_page_num = sqlite3PagerPagecount(pCur->db->pPager);
  void *pNew = sqlite3PagerGet(pCur->db->pPager, new_page_num);
  initializeLeafNode(pNew);

  for( u32 n = LEAF_NODE_MAX_CELLS + 1; n > 0; n-- ) {
    u32 i = n - 1;
    void *pDest = i >= LEAF_NODE_LEFT_SPLIT_COUNT ? pNew : pOld;
    u32 idx_within_node =
        i >= LEAF_NODE_LEFT_SPLIT_COUNT ? i - LEAF_NODE_LEFT_SPLIT_COUNT : i;
    void *pCell = leafNodeCell(pDest, idx_within_node);

    if( i == pCur->ix ) {
      put4byte(leafNodeKey(pDest, idx_within_node), key);
      memcpy(leafNodeValue(pDest, idx_within_node), value, ROW_SIZE);
    } else if( i > pCur->ix ) {
      memcpy(pCell, leafNodeCell(pOld, i - 1), LEAF_NODE_CELL_SIZE);
    } else {
      memcpy(pCell, leafNodeCell(pOld, i), LEAF_NODE_CELL_SIZE);
    }
  }

  put4byte(leafNodeNumCells(pOld), LEAF_NODE_LEFT_SPLIT_COUNT);
  put4byte(leafNodeNumCells(pNew), LEAF_NODE_RIGHT_SPLIT_COUNT);

  createNewRoot(pCur, new_page_num);
}

static void leafNodeInsert(BtCursor *pCur, u32 key, void *value) {
  void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  u32 cell_num = pCur->ix;
  u32 num_cells = get4byte(leafNodeNumCells(pNode));

  if( num_cells >= LEAF_NODE_MAX_CELLS ) {
    leafNodeSplitAndInsert(pCur, key, value);
    return;
  }

  if( cell_num < num_cells ) {
    for( u32 i = num_cells; i > cell_num; i-- ) {
      memcpy(leafNodeCell(pNode, i), leafNodeCell(pNode, i - 1),
             LEAF_NODE_CELL_SIZE);
    }
  }
  put4byte(leafNodeKey(pNode, cell_num), key);
  memcpy(leafNodeValue(pNode, cell_num), value, ROW_SIZE);
  put4byte(leafNodeNumCells(pNode), num_cells + 1);
}

void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur) {
  pCur->db = db;
  pCur->ix = 0;
  pCur->eof = 1;
  pCur->pgno = 0;
}

static void moveToRoot(BtCursor *pCur) {
  pCur->pgno = 0;
  pCur->ix = 0;
  pCur->iPage = 0;
}

static void moveToChild(BtCursor *pCur, Pgno newPgno) {
  pCur->aPgno[pCur->iPage] = pCur->pgno;
  pCur->aiIdx[pCur->iPage] = pCur->ix;
  pCur->pgno = newPgno;
  pCur->ix = 0;
  pCur->iPage++;
}

static void moveToLeftmost(BtCursor *pCur)
{
  void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);

  while (*(uint8_t *)nodeType(pNode) == INTERNAL_NODE) {
    u32 child = get4byte(internalNodeChild(pNode, pCur->ix));
    moveToChild(pCur, child);
    pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  }
}

void sqlite3BtreeMoveto(BtCursor *pCur, u32 intKey, int *pRes) {
  assert(pCur != NULL);
  assert(pRes != NULL);

  moveToRoot(pCur);

  for( ;; ) {
    void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
    int leaf = *(uint8_t *)nodeType(pNode) == LEAF_NODE;

    assert(*(uint8_t *)nodeType(pNode) == LEAF_NODE || *(uint8_t *)nodeType(pNode) == INTERNAL_NODE);

    u32 nCell = get4byte(leafNodeNumCells(pNode));
    int lwr = 0;
    int upr = nCell - 1;

    while( lwr <= upr ) {
      int idx = (upr + lwr) >> 1;
      u32 nCellKey = leaf == 1
              ? get4byte(leafNodeKey(pNode, idx)) 
              : get4byte(internalNodeKey(pNode, idx));

      if( leaf && intKey == nCellKey ) {
        pCur->ix = idx;
        *pRes = 0;
        return;
      } else if( intKey <= nCellKey ) {
        upr = idx - 1;
      } else {
        lwr = idx + 1;
      }
    }

    assert(lwr == upr + 1);

    if( leaf ) {
      *pRes = 1;
      pCur->ix = lwr;
      return;
    }

    u32 child = get4byte(internalNodeChild(pNode, lwr));
    moveToChild(pCur, child);
  }
}

void sqlite3BtreeFirst(BtCursor *pCur) {
  moveToRoot(pCur);
  moveToLeftmost(pCur);
  void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  pCur->ix = 0;
  pCur->eof = (get4byte(leafNodeNumCells(pNode)) == 0);
}

void sqlite3BtreeNext(BtCursor *pCur) {
  void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  pCur->ix++;
  pCur->eof = (pCur->ix >= get4byte(leafNodeNumCells(pNode)));
}

int sqlite3BtreeEof(BtCursor *pCur) {
  return pCur->eof;
}

void *sqlite3BtreePayloadFetch(BtCursor *pCur) {
  void *pNode = sqlite3PagerGet(pCur->db->pPager, pCur->pgno);
  return leafNodeValue(pNode, pCur->ix);
}

int sqlite3BtreeInsert(BtCursor *pCur, void *pData, u32 nData) {
  sqlite3 *db = pCur->db;
  u32 key = get4byte(pData);
  int res;
  sqlite3BtreeMoveto(pCur, key, &res);

  if( res == 0 ) {
    return 2;
  }

  leafNodeInsert(pCur, key, pData);
  return 0;
}

void sqlite3BtreePrintConstants(void) {
  printf("ROW_SIZE: %u\n", ROW_SIZE);
  printf("COMMON_NODE_HEADER_SIZE: %u\n", COMMON_NODE_HEADER_SIZE);
  printf("LEAF_NODE_HEADER_SIZE: %u\n", LEAF_NODE_HEADER_SIZE);
  printf("LEAF_NODE_CELL_SIZE: %u\n", LEAF_NODE_CELL_SIZE);
  printf("LEAF_NODE_SPACE_FOR_CELLS: %u\n", LEAF_NODE_SPACE_FOR_CELLS);
  printf("LEAF_NODE_MAX_CELLS: %u\n", LEAF_NODE_MAX_CELLS);
}

static void indent(u32 level) {
  for( u32 i = 0; i < level; i++ ) {
    printf("  ");
  }
}

static void printTree(Pager *pager, u32 page_num, u32 indent_level) {
  void *pNode = sqlite3PagerGet(pager, page_num);
  uint8_t node_type = *(uint8_t *)nodeType(pNode);

  switch( node_type ) {
    case LEAF_NODE: {
      u32 nCell = get4byte(leafNodeNumCells(pNode));
      indent(indent_level);
      printf("- leaf (size %u):", nCell);
      for( u32 i = 0; i < nCell; i++ ) {
        printf(" %u", get4byte(leafNodeKey(pNode, i)));
      }
      printf("\n");
      break;
    }
    case INTERNAL_NODE: {
      u32 num_keys = get4byte(internalNodeNumKeys(pNode));
      indent(indent_level);
      printf("- internal (size %u)\n", num_keys);
      for( u32 i = 0; i < num_keys; i++ ) {
        printTree(pager, get4byte(internalNodeChild(pNode, i)),
                  indent_level + 1);
        indent(indent_level + 1);
        printf("- key %u\n", get4byte(internalNodeKey(pNode, i)));
      }
      printTree(pager, get4byte(internalNodeRightChild(pNode)),
                indent_level + 1);
      break;
    }
  }
}

void sqlite3BtreePrintTree(sqlite3 *db) {
  void *pNode = sqlite3PagerGet(db->pPager, 0);
  u32 nCell = get4byte(leafNodeNumCells(pNode));

  printf("Tree:\n");
  printTree(db->pPager, 0, 0);
}