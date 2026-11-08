#ifndef SQLITE_BTREE_H
#define SQLITE_BTREE_H

#include "sqlite3.h"

#include <stdint.h>

typedef uint32_t u32;

/*
** A cursor is a pointer to a particular row of the table. The VDBE uses
** it to walk the table (select) or to locate where a row goes (insert)
** without knowing how rows are laid out in pages.
**
** For now the "btree" is a flat array of fixed-size rows: iRow is the
** row index, translated into (page, offset) by rowSlot() in btree.c.
*/
typedef struct BtCursor BtCursor;
struct BtCursor {
    sqlite3 *db;  /* Database connection this cursor reads from */
    u32 iRow;     /* Index of the row the cursor points to */
    int eof;      /* True if the cursor is past the last row */
};

/*
** Initialize pCur on database db. The cursor starts in the eof state;
** call sqlite3BtreeFirst() before reading.
*/
void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur);

/*
** Move the cursor to the first row of the table. Sets eof if the
** table is empty.
*/
void sqlite3BtreeFirst(BtCursor *pCur);

/*
** Advance the cursor to the next row. Sets eof when moving past the
** last row.
*/
void sqlite3BtreeNext(BtCursor *pCur);

/*
** Return true if the cursor points past the last row, i.e. there is no
** row to read.
*/
int sqlite3BtreeEof(BtCursor *pCur);

/*
** Return a pointer to the serialized row the cursor points to, directly
** inside the pager's page buffer. Decode it with sqlite3VdbeSerialGet().
*/
void *sqlite3BtreePayloadFetch(BtCursor *pCur);

/*
** Append nData bytes from pData after the last row of the table and
** increment db->nRow. The cursor position is not used.
**
** Return 0 on success, 1 if the table is full (TABLE_MAX_ROWS).
*/
int sqlite3BtreeInsert(BtCursor *pCur, void *pData, u32 nData);

#endif // !SQLITE_BTREE_H