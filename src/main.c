#include "sqliteInt.h"

sqlite3 *sqlite3_open(const char *zFilename) {
  Pager *pPager = sqlite3PagerOpen(zFilename);

  sqlite3 *db = malloc(sizeof(sqlite3));
  db->pPager = pPager;

  if( pPager->szFile == 0 ) {
    sqlite3BtreeInit(db);
  }

  return db;
}

void sqlite3_close(sqlite3 *db) {
  Pager *pPager = db->pPager;

  for( u32 i = 0; i < SQLITE_MAX_PAGE_COUNT; i++ ) {
    if( pPager->apPage[i] == NULL ) {
      continue;
    }
    sqlite3PagerFlushPage(pPager, i, SQLITE_DEFAULT_PAGE_SIZE);
    free(pPager->apPage[i]);
    pPager->apPage[i] = NULL;
  }

  int result = close(pPager->fd);
  if( result == -1 ) {
    printf("Error closing db file.\n");
    exit(EXIT_FAILURE);
  }
  for( u32 i = 0; i < SQLITE_MAX_PAGE_COUNT; i++ ) {
    void *page = pPager->apPage[i];
    if( page ) {
      free(page);
      pPager->apPage[i] = NULL;
    }
  }
  free(pPager);
  free(db);
}
