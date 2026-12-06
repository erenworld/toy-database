#include "sqliteInt.h"
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

/* Node header layout */
static const u32 NODE_TYPE_SIZE = sizeof(uint8_t);
static const u32 NODE_TYPE_OFFSET = 0;

static const u32 IS_ROOT_SIZE = sizeof(uint8_t);
static const u32 IS_ROOT_OFFSET = NODE_TYPE_OFFSET + NODE_TYPE_SIZE;

static const u32 PARENT_POINTER_SIZE = sizeof(uint32_t);
static const u32 PARENT_POINTER_OFFSET = IS_ROOT_OFFSET + IS_ROOT_SIZE;
static const u32 COMMON_NODE_HEADER_SIZE = NODE_TYPE_SIZE + IS_ROOT_SIZE + PARENT_POINTER_SIZE;

static const u32 LEAF_NODE_NUM_CELLS_SIZE = sizeof(uint32_t);
static const u32 LEAF_NODE_NUM_CELLS_OFFSET = COMMON_NODE_HEADER_SIZE;
static const u32 LEAF_NODE_HEADER_SIZE = COMMON_NODE_HEADER_SIZE + LEAF_NODE_NUM_CELLS_SIZE;

/* Leaf node body layout */
static const u32 LEAF_NODE_KEY_SIZE = sizeof(uint32_t);
static const u32 LEAF_NODE_KEY_OFFSET = 0;
static const u32 LEAF_NODE_VALUE_SIZE = ROW_SIZE;
static const u32 LEAF_NODE_VALUE_OFFSET = LEAF_NODE_KEY_OFFSET + LEAF_NODE_KEY_SIZE;
static const u32 LEAF_NODE_CELL_SIZE = LEAF_NODE_KEY_SIZE + LEAF_NODE_VALUE_SIZE;
static const u32 LEAF_NODE_SPACE_FOR_CELLS = SQLITE_DEFAULT_PAGE_SIZE - LEAF_NODE_HEADER_SIZE;
static const u32 LEAF_NODE_MAX_CELLS = LEAF_NODE_SPACE_FOR_CELLS / LEAF_NODE_CELL_SIZE;

static u32 *leafNodeNumCells(void *pNode)
{
    return (u32 *)(pNode + LEAF_NODE_NUM_CELLS_OFFSET);
}

static void *leafNodeCell(void *pNode, u32 cell_num)
{
    return (pNode + LEAF_NODE_HEADER_SIZE + (LEAF_NODE_CELL_SIZE * cell_num));
}

static u32 *leafNodeKey(void *pNode, u32 cell_num)
{
    void *cell = leafNodeCell(pNode, cell_num);
    return (u32 *)(cell + LEAF_NODE_KEY_OFFSET);
}

static void *leafNodeValue(void *pNode, u32 cell_num)
{
    void *cell = leafNodeCell(pNode, cell_num);
    return (cell + LEAF_NODE_VALUE_OFFSET);
}

static void initializeLeafNode(void *pNode)
{
    *leafNodeNumCells(pNode) = 0;
}

static void leafNodeInsert(void *pNode, u32 key, Row *value)
{
    u32 num_cells = *leafNodeNumCells(pNode);

    if (num_cells >= LEAF_NODE_MAX_CELLS) {
        printf("TODO: implement splitting a leaf node.\n");
        exit(EXIT_FAILURE);
    }

    *leafNodeKey(pNode, num_cells) = key;
    memcpy(leafNodeValue(pNode, num_cells), value, ROW_SIZE);
    *leafNodeNumCells(pNode) = num_cells + 1;
}

static void *rowSlot(sqlite3 *db, u32 iRow) {
    Pgno pgno = iRow / ROWS_PER_PAGE;
    void *page = sqlite3PagerGet(db->pPager, pgno);
    u32 row_offset = iRow % ROWS_PER_PAGE;
    u32 byte_offset = row_offset * ROW_SIZE;
    return page + byte_offset;
}

void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur)
{
    pCur->db = db;
    pCur->iRow = 0;
    pCur->eof = 1;
}

void sqlite3BtreeFirst(BtCursor *pCur)
{
    pCur->iRow = 0;
    pCur->eof = (pCur->db->nRow == 0);
}

void sqlite3BtreeNext(BtCursor *pCur)
{
    pCur->iRow++;
    pCur->eof = (pCur->iRow >= pCur->db->nRow);
}

int sqlite3BtreeEof(BtCursor *pCur)
{
    return pCur->eof;
}

void *sqlite3BtreePayloadFetch(BtCursor *pCur)
{
    return rowSlot(pCur->db, pCur->iRow);
}

int sqlite3BtreeInsert(BtCursor *pCur, void *pData, u32 nData)
{
    sqlite3 *db = pCur->db;
    
    if (db->nRow >= TABLE_MAX_ROWS) {
        return 1;
    }
    memcpy(rowSlot(db, db->nRow), pData, nData);
    db->nRow += 1;
    return 0;
}