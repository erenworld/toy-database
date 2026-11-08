/*
** pager.c
**
** The pager: reads and writes fixed-size pages of the database file and
** keeps them in an in-memory cache (Pager.apPage). It knows nothing about
** rows; callers address the file by page number only.
*/
#include "sqliteInt.h"

/*
** sqlite3PagerFlushPage
**    Write the first nByte bytes of cached page pgno to the file at offset
**    pgno * SQLITE_DEFAULT_PAGE_SIZE.
**
** The page stays in the cache. Exits the process if the page is not
** cached or if the seek or write fails.
*/
void sqlite3PagerFlushPage(Pager *pPager, Pgno pgno, u32 nByte)
{
  if (pPager->apPage[pgno] == NULL) {
    printf("Tried to flush null page\n");
    exit(EXIT_FAILURE);
  }

  off_t offset = lseek(pPager->fd, pgno * SQLITE_DEFAULT_PAGE_SIZE, SEEK_SET);
  if (offset == -1) {
    printf("Error seeking: %d\n", errno);
    exit(EXIT_FAILURE);
  }

  ssize_t bytes_written = write(
    pPager->fd,
    pPager->apPage[pgno],
    nByte
  );

  if (bytes_written == -1 || (u32)bytes_written != nByte) {
    printf("Error writing: %d\n", errno);
    exit(EXIT_FAILURE);
  }
}

/*
** sqlite3PagerGet
**    Return the in-memory copy of page pgno, loading it on a cache miss.
**
** On a miss, a zeroed page is allocated. If the page exists in the file
** (including a partial last page), its contents are read from disk;
** otherwise it stays zeroed, ready to receive new rows.
**
** Exits the process if pgno >= SQLITE_MAX_PAGE_COUNT or the read fails.
*/
void *sqlite3PagerGet(Pager *pPager, Pgno pgno)
{
  if (pgno >= SQLITE_MAX_PAGE_COUNT) {
    printf("Tried to fetch page number out of bounds. %u >= %d\n", pgno, SQLITE_MAX_PAGE_COUNT);
    exit(EXIT_FAILURE);
  }

  if (pPager->apPage[pgno] == NULL) {
    // Cache miss. Allocate memory and load from file.
    void *page = calloc(1, SQLITE_DEFAULT_PAGE_SIZE);
    u32 num_pages = pPager->szFile / SQLITE_DEFAULT_PAGE_SIZE;

    // We might save a partial page at the end of the file
    if (pPager->szFile % SQLITE_DEFAULT_PAGE_SIZE) {
      num_pages += 1;
    }

    if (pgno < num_pages) {
      lseek(pPager->fd, pgno * SQLITE_DEFAULT_PAGE_SIZE, SEEK_SET);
      ssize_t bytes_read = read(pPager->fd, page, SQLITE_DEFAULT_PAGE_SIZE);
      if (bytes_read == -1) {
        printf("Error reading file: %d\n", errno);
        exit(EXIT_FAILURE);
      }
    }

    pPager->apPage[pgno] = page;
  }

  return pPager->apPage[pgno];
}

/*
** sqlite3PagerOpen
**    Open (or create) the database file zFilename and return a new Pager.
**
** Records the file size and sets every cache slot to NULL; no page is
** read yet. Exits the process if the file cannot be opened.
*/
Pager *sqlite3PagerOpen(const char *zFilename)
{
  int fd = open(zFilename, O_RDWR | O_CREAT, S_IWUSR | S_IRUSR);
  if (fd == -1) {
    printf("Unable to open the file\n");
    exit(EXIT_FAILURE);
  }

  off_t file_length = lseek(fd, 0, SEEK_END);

  Pager *pPager = malloc(sizeof(Pager));
  pPager->fd = fd;
  pPager->szFile = file_length;

  for (u32 i = 0; i < SQLITE_MAX_PAGE_COUNT; i++) {
    pPager->apPage[i] = NULL;
  }

  return pPager;
}
