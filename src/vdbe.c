/*
** vdbe.c
**
** The virtual machine: run a prepared statement. It reads and writes
** rows only through a BtCursor, and converts between Row and its
** on-disk bytes with sqlite3VdbeSerialPut() / sqlite3VdbeSerialGet().
*/
#include "sqliteInt.h"

/*
** print_row
**    Print one row as "(id, username, email)".
*/
static void print_row(Row *row) {
  printf("(%d, %s, %s)\n", row->id, row->username, row->email);
}

/*
** vdbeExecInsert
**    Serialize p->row_to_insert and append it to the table.
**
** Returns EXECUTE_TABLE_FULL if the table already holds TABLE_MAX_ROWS
** rows, EXECUTE_SUCCESS otherwise.
*/
static ExecuteResult vdbeExecInsert(Vdbe *p, sqlite3 *db)
{
  char aRecord[sizeof(Row)];
  /* Row <> Octets */
  sqlite3VdbeSerialPut(&p->row_to_insert, aRecord);

  BtCursor cur;
  sqlite3BtreeCursor(db, &cur);
  if (sqlite3BtreeInsert(&cur, aRecord, ROW_SIZE)) {
    return EXECUTE_TABLE_FULL;
  }
  return EXECUTE_SUCCESS;
}

/*
** vdbeExecSelect
**    Walk the table from the first row to the last with a cursor and
**    print every row. Always returns EXECUTE_SUCCESS.
*/
static ExecuteResult vdbeExecSelect(Vdbe *p, sqlite3 *db) {
  (void)p;
  Row row;
  BtCursor cur;

  sqlite3BtreeCursor(db, &cur);
  sqlite3BtreeFirst(&cur);
  while (!sqlite3BtreeEof(&cur)) {
    sqlite3VdbeSerialGet(sqlite3BtreePayloadFetch(&cur), &row);
    print_row(&row);
    sqlite3BtreeNext(&cur);
  }
  return EXECUTE_SUCCESS;
}

/*
** sqlite3VdbeExec
**    Execute the prepared statement p against database db by dispatching
**    on p->type.
*/
ExecuteResult sqlite3VdbeExec(Vdbe *p, sqlite3 *db) {
  switch (p->type) {
  case (STATEMENT_INSERT):
    return vdbeExecInsert(p, db);
  case (STATEMENT_SELECT):
    return vdbeExecSelect(p, db);
  }
  return EXECUTE_SUCCESS;
}
