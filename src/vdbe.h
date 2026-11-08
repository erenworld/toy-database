/*
** Pulls in the types this header uses (u32, Row, Vdbe, sqlite3...) when it
** is parsed on its own, e.g. by clangd. Kept above the include guard so
** sqliteInt.h can include this file back and see its declarations.
*/
#include "sqliteInt.h"

#ifndef SQLITE_VDBE_H
#define SQLITE_VDBE_H

/*
** vdbe.c
*/

/*
** Execute the prepared statement p against database db: append
** p->row_to_insert for an insert, print every row for a select.
**
** Return EXECUTE_TABLE_FULL if an insert does not fit, otherwise
** EXECUTE_SUCCESS.
*/
ExecuteResult sqlite3VdbeExec(Vdbe *p, sqlite3 *db);

/*
** vdbeaux.c
*/

/*
** Serialize the Row pSrc into ROW_SIZE bytes at pDest, using the
** compact layout ID_OFFSET / USERNAME_OFFSET / EMAIL_OFFSET.
*/
void sqlite3VdbeSerialPut(Row *pSrc, void *pDest);

/*
** Inverse of sqlite3VdbeSerialPut(): decode ROW_SIZE bytes at pSrc
** into the Row pDest.
*/
void sqlite3VdbeSerialGet(void *pSrc, Row *pDest);

#endif /* SQLITE_VDBE_H */
