/*
** prepare.c
**
** The "compiler": turn the SQL text typed in the shell into a Vdbe
** ready to run. Only two statements are understood:
**
**     insert <id> <username> <email>
**     select
*/
#include "sqliteInt.h"

/*
** prepareInsert
**    Parse the arguments of an insert statement into p->row_to_insert.
**
** zSql is tokenized in place with strtok(), so it is modified.
**
** Returns PREPARE_SYNTAX_ERROR if an argument is missing or the id is not
** a valid u32, PREPARE_NEGATIVE_ID if the id is < 0, and
** PREPARE_STRING_TOO_LONG if a column does not fit in Row.
*/
static PrepareResult prepareInsert(char *zSql, Vdbe *p)
{
  strtok(zSql, " ");
  char* string_id = strtok(NULL, " ");
  char* username = strtok(NULL, " ");
  char* email = strtok(NULL, " ");

  if (string_id == NULL || username == NULL || email == NULL) {
    return PREPARE_SYNTAX_ERROR;
  }

  char *end;
  errno = 0;
  long id = strtol(string_id, &end, 10);
  if (*end != '\0' || errno == ERANGE) {
    return PREPARE_SYNTAX_ERROR;
  }
  if (id < 0) {
    return PREPARE_NEGATIVE_ID;
  }
  if (id > UINT32_MAX) {
    return PREPARE_SYNTAX_ERROR;
  }
  if (strlen(username) > COLUMN_USERNAME_SIZE) {
    return PREPARE_STRING_TOO_LONG;
  }
  if (strlen(email) > COLUMN_EMAIL_SIZE) {
    return PREPARE_STRING_TOO_LONG;
  }


  p->row_to_insert.id = (u32)id;
  strcpy(p->row_to_insert.username, username);
  strcpy(p->row_to_insert.email, email);
  p->type = STATEMENT_INSERT;
  return PREPARE_SUCCESS;
}

/*
** sqlite3_prepare
**    Compile the SQL text zSql into the statement p.
**
** Dispatches on the first keyword. Returns PREPARE_SUCCESS on success,
** PREPARE_UNRECOGNIZED_STATEMENT for an unknown keyword, or the error
** reported by the statement-specific parser.
*/
PrepareResult sqlite3_prepare(char *zSql, Vdbe *p) {
  if (strncmp(zSql, "insert ", 7) == 0 ||
      strcmp(zSql, "insert") == 0) {
    return prepareInsert(zSql, p);
  }
  if (strcmp(zSql, "select") == 0) {
    p->type = STATEMENT_SELECT;
    return PREPARE_SUCCESS;
  }

  return PREPARE_UNRECOGNIZED_STATEMENT;
}
