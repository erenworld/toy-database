#include "sqliteInt.h"
#include <stdint.h>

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