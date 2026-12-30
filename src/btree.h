#ifndef SQLITE_BTREE_H
#define SQLITE_BTREE_H

#include "sqlite3.h"
#include "sqliteInt.h"

#include <stdint.h>

typedef uint32_t u32;

typedef struct BtCursor BtCursor;

#define BTCURSOR_MAX_DEPTH 20
struct BtCursor {
  sqlite3 *db;
  u32 ix;
  int eof;
  int iPage;
  Pgno pgno;
  Pgno aPgno[BTCURSOR_MAX_DEPTH - 1];
  u32 aiIdx[BTCURSOR_MAX_DEPTH - 1];
};

void sqlite3BtreeCursor(sqlite3 *db, BtCursor *pCur);

void sqlite3BtreeFirst(BtCursor *pCur);

void sqlite3BtreeNext(BtCursor *pCur);

int sqlite3BtreeEof(BtCursor *pCur);

void *sqlite3BtreePayloadFetch(BtCursor *pCur);

int sqlite3BtreeInsert(BtCursor *pCur, void *pData, u32 nData);

void sqlite3BtreeInit(sqlite3 *db);

void sqlite3BtreePrintConstants(void);

void sqlite3BtreePrintTree(sqlite3 *db);

void sqlite3BtreeMoveto(BtCursor *pCur, u32 intKey, int *pRes);

#endif