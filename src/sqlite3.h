#ifndef SQLITE3_H
#define SQLITE3_H

/*
** Each open database is represented by a pointer to an instance of
** this opaque structure. Created by sqlite3_open(), destroyed by
** sqlite3_close(). The definition lives in sqliteInt.h.
*/
typedef struct sqlite3 sqlite3;

/*
** Result codes returned by sqlite3_prepare(). Anything other than
** PREPARE_SUCCESS means the statement was rejected before execution.
*/
typedef enum {
  PREPARE_SUCCESS,                /* Statement compiled into the Vdbe */
  PREPARE_NEGATIVE_ID,            /* insert with id < 0 */
  PREPARE_UNRECOGNIZED_STATEMENT, /* Neither insert nor select */
  PREPARE_SYNTAX_ERROR,           /* Missing or malformed arguments */
  PREPARE_STRING_TOO_LONG         /* username or email exceeds column size */
} PrepareResult;

/*
** Result codes returned by sqlite3VdbeExec().
*/
typedef enum {
  EXECUTE_SUCCESS,    /* Statement ran to completion */
  EXECUTE_TABLE_FULL  /* insert failed: TABLE_MAX_ROWS reached */
} ExecuteResult;

/*
** Open the database file zFilename (created if it does not exist) and
** return a new connection handle. Exits the process on failure.
*/
sqlite3 *sqlite3_open(const char *zFilename);

/*
** Flush every cached page to disk, close the file and free the
** connection. The handle must not be used afterwards.
*/
void sqlite3_close(sqlite3 *db);

#endif /* SQLITE3_H */
