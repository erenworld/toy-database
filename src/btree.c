/*
** btree.c
**
** Table storage accessed through cursors. Despite the name there is no
** tree yet: rows are stored back to back, ROWS_PER_PAGE per page, and a
** cursor is just a row index. The interface mirrors SQLite's so the VDBE
** will not change when a real B-tree replaces this.
*/
#include "sqliteInt.h"

/*
** rowSlot
**    Return the address of row iRow inside its page.
**
** Row iRow lives on page iRow / ROWS_PER_PAGE, at byte offset
** (iRow % ROWS_PER_PAGE) * ROW_SIZE. The page is fetched through the
** pager, so it is loaded from disk if needed.
*/
static void *rowSlot(sqlite3 *db, u32 iRow) {
    Pgno pgno = iRow / ROWS_PER_PAGE;
    void *page = sqlite3PagerGet(db->pPager, pgno);
    u32 row_offset = iRow % ROWS_PER_PAGE; // which row on that page
    u32 byte_offset = row_offset * ROW_SIZE;  // byte position of that row in the page
    return page + byte_offset;
}

/*
** sqlite3BtreeCursor
**    Initialize pCur on database db, positioned nowhere (eof set).
*/
void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur)
{
    pCur->db = db;
    pCur->iRow = 0;
    pCur->eof = 1;
}

/*
** sqlite3BtreeFirst
**    Move pCur to the first row. Sets eof if the table is empty.
*/
void sqlite3BtreeFirst(BtCursor *pCur)
{
    pCur->iRow = 0;
    pCur->eof = (pCur->db->nRow == 0);
}

/*
** sqlite3BtreeNext
**    Move pCur to the next row. Sets eof when moving past the last row.
*/
void sqlite3BtreeNext(BtCursor *pCur)
{
    pCur->iRow++;
    pCur->eof = (pCur->iRow >= pCur->db->nRow);
}

/*
** sqlite3BtreeEof
**    Return true if pCur points past the last row.
*/
int sqlite3BtreeEof(BtCursor *pCur)
{
    return pCur->eof;
}

/*
** sqlite3BtreePayloadFetch
**    Return a pointer to the bytes of the row under pCur. The pointer
**    points into the pager's cache, not into a copy.
*/
void *sqlite3BtreePayloadFetch(BtCursor *pCur)
{
    return rowSlot(pCur->db, pCur->iRow);
}

/*
** sqlite3BtreeInsert
**    Append nData bytes from pData after the last row (slot db->nRow)
**    and increment db->nRow.
**
** The cursor position is ignored: rows are always appended. With a real
** B-tree, this is where the slot would be found from the row's key.
**
** Returns 0 on success, 1 if the table already holds TABLE_MAX_ROWS rows.
*/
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