#include "sqlite3.h"
#include "sqliteInt.h"

static void print_row(Row *row) {
  printf("(%d, %s, %s)\n", row->id, row->username, row->email);
}

static ExecuteResult vdbeExecInsert(Vdbe *p, sqlite3 *db) {
  char aRecord[sizeof(Row)];
  sqlite3VdbeSerialPut(&p->row_to_insert, aRecord);

  BtCursor cur;
  sqlite3BtreeCursor(db, &cur);
  int rc = sqlite3BtreeInsert(&cur, aRecord, ROW_SIZE);
  if( rc == 1 ) {
    return EXECUTE_TABLE_FULL;
  }
  if( rc == 2 ) {
    return EXECUTE_DUPLICATE_KEY;
  }
  return EXECUTE_SUCCESS;
}

static ExecuteResult vdbeExecSelect(Vdbe *p, sqlite3 *db) {
  (void)p;
  Row row;
  BtCursor cur;

  sqlite3BtreeCursor(db, &cur);
  sqlite3BtreeFirst(&cur);
  while( !sqlite3BtreeEof(&cur) ) {
    sqlite3VdbeSerialGet(sqlite3BtreePayloadFetch(&cur), &row);
    print_row(&row);
    sqlite3BtreeNext(&cur);
  }
  return EXECUTE_SUCCESS;
}

ExecuteResult sqlite3VdbeExec(Vdbe *p, sqlite3 *db) {
  switch( p->type ) {
    case(STATEMENT_INSERT):
      return vdbeExecInsert(p, db);
    case(STATEMENT_SELECT):
      return vdbeExecSelect(p, db);
  }
  return EXECUTE_SUCCESS;
}
