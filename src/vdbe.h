#include "sqliteInt.h"

#ifndef SQLITE_VDBE_H
#define SQLITE_VDBE_H


ExecuteResult sqlite3VdbeExec(Vdbe *p, sqlite3 *db);


void sqlite3VdbeSerialPut(Row *pSrc, void *pDest);

void sqlite3VdbeSerialGet(void *pSrc, Row *pDest);

#endif 
