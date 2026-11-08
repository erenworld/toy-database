#ifndef SQLITEINT_H
#define SQLITEINT_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <unistd.h>
#include <fcntl.h>

#include "sqlite3.h"

/*
** Unsigned 32-bit integer, as in SQLite.
*/
typedef uint32_t u32;

/*
** Size in bytes of one database page. Pages are the unit of I/O
** between the pager and the file.
*/
#define SQLITE_DEFAULT_PAGE_SIZE 4096

/*
** Maximum number of pages in a database. Also the size of the
** pager's page cache (Pager.apPage).
*/
#define SQLITE_MAX_PAGE_COUNT 100

#include "pager.h"

/*
** Kind of statement compiled into a Vdbe by sqlite3_prepare().
*/
typedef enum { STATEMENT_INSERT, STATEMENT_SELECT } StatementType;

/*
** Maximum length, in characters, of the email and username columns
** (without the terminating NUL).
*/
#define COLUMN_EMAIL_SIZE 255
#define COLUMN_USERNAME_SIZE 32

/*
** One row of the hard-coded table (id, username, email) in its
** in-memory form. Serialized to ROW_SIZE bytes on disk by
** sqlite3VdbeSerialPut().
*/
typedef struct {
  u32 id;                                  /* Primary key, must be >= 0 */
  char username[COLUMN_USERNAME_SIZE + 1]; /* NUL-terminated */
  char email[COLUMN_EMAIL_SIZE + 1];       /* NUL-terminated */
} Row;

/*
** Size in bytes of field Attribute of Struct, without needing an
** instance of Struct.
*/
#define size_of_attribute(Struct, Attribute) sizeof(((Struct *)0)->Attribute)

/*
** Compact on-disk layout of a Row: id | username | email, packed
** back to back with no padding.
*/
static const u32 ID_SIZE = size_of_attribute(Row, id);
static const u32 USERNAME_SIZE = size_of_attribute(Row, username);
static const u32 EMAIL_SIZE = size_of_attribute(Row, email);
static const u32 ID_OFFSET = 0;
static const u32 USERNAME_OFFSET = ID_OFFSET + ID_SIZE;
static const u32 EMAIL_OFFSET = USERNAME_OFFSET + USERNAME_SIZE;
/* Size in bytes of one serialized row. */
static const u32 ROW_SIZE = ID_SIZE + USERNAME_SIZE + EMAIL_SIZE;

/* Number of whole rows that fit in one page. Rows never span pages. */
static const u32 ROWS_PER_PAGE = SQLITE_DEFAULT_PAGE_SIZE / ROW_SIZE;
/* Maximum number of rows in the table. */
static const u32 TABLE_MAX_ROWS = ROWS_PER_PAGE * SQLITE_MAX_PAGE_COUNT;

/*
** An open database connection. Returned by sqlite3_open().
*/
struct sqlite3 {
  Pager *pPager;  /* Pager owning the database file */
  u32 nRow;       /* Number of rows currently in the table */
};

/*
** A prepared statement ("Virtual DataBase Engine"). Filled by
** sqlite3_prepare() and run by sqlite3VdbeExec().
*/
typedef struct Vdbe Vdbe;
struct Vdbe {
  StatementType type;  /* insert or select */
  Row row_to_insert;   /* Row to append. Only used by STATEMENT_INSERT */
};

#include "btree.h"
#include "vdbe.h"

/*
** prepare.c
*/

/*
** Compile the SQL text zSql into the statement p.
**
** Return PREPARE_SUCCESS, or the reason the statement was rejected.
*/
PrepareResult sqlite3_prepare(char *zSql, Vdbe *p);

#endif /* SQLITEINT_H */
