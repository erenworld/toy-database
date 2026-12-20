#include "sqliteInt.h"

#ifndef SQLITE_PAGER_H
#define SQLITE_PAGER_H

typedef u32 Pgno;

typedef struct Pager Pager;
struct Pager {
  int fd;                              
  u32 szFile;                          
  void *apPage[SQLITE_MAX_PAGE_COUNT]; 
  Pgno dbSize;
};

Pager *sqlite3PagerOpen(const char *zFilename);

void *sqlite3PagerGet(Pager *pPager, Pgno pgno);

void sqlite3PagerFlushPage(Pager *pPager, Pgno pgno, u32 nByte);

Pgno sqlite3PagerPagecount(Pager *pPager);

#endif 
