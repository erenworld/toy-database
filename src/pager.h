/*
** Pulls in the types this header uses (u32, Row, Vdbe, sqlite3...) when it
** is parsed on its own, e.g. by clangd. Kept above the include guard so
** sqliteInt.h can include this file back and see its declarations.
*/
#include "sqliteInt.h"

#ifndef SQLITE_PAGER_H
#define SQLITE_PAGER_H

/*
** The type used to represent a page number. Page 0 is the first page
** of the file, located at byte offset 0.
*/
typedef u32 Pgno;

/*
** A Pager owns the database file and an in-memory cache of its pages.
** Higher layers never touch the file directly: they ask the pager for a
** page with sqlite3PagerGet() and the pager writes it back with
** sqlite3PagerFlushPage().
*/
typedef struct Pager Pager;
struct Pager {
  int fd;                              /* File descriptor of the database file */
  u32 szFile;                          /* Size of the file in bytes when opened */
  void *apPage[SQLITE_MAX_PAGE_COUNT]; /* Page cache. NULL = not loaded yet */
};

/*
** Open (or create) the database file zFilename, record its size and
** initialize every slot of the page cache to NULL.
** Exits the process if the file cannot be opened.
*/
Pager *sqlite3PagerOpen(const char *zFilename);

/*
** Return a pointer to the in-memory copy of page pgno.
**
** On a cache miss a zeroed SQLITE_DEFAULT_PAGE_SIZE buffer is allocated
** and, if the page exists in the file, filled from disk. The returned
** buffer stays owned by the pager.
** Exits the process if pgno >= SQLITE_MAX_PAGE_COUNT.
*/
void *sqlite3PagerGet(Pager *pPager, Pgno pgno);

/*
** Write the first nByte bytes of cached page pgno back to the file at
** offset pgno * SQLITE_DEFAULT_PAGE_SIZE. nByte may be smaller than a
** full page for the last, partially filled page.
** Exits the process if the page is not cached or the write fails.
*/
void sqlite3PagerFlushPage(Pager *pPager, Pgno pgno, u32 nByte);

#endif /* SQLITE_PAGER_H */
