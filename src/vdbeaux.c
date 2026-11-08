/*
** vdbeaux.c
**
** Helpers for the VDBE: conversion between the in-memory Row and its
** compact on-disk form (ROW_SIZE bytes, see the *_OFFSET constants in
** sqliteInt.h).
*/
#include "sqliteInt.h"

/*
** sqlite3VdbeSerialPut
**    Copy the fields of pSrc into the ROW_SIZE bytes at pDest.
*/
void sqlite3VdbeSerialPut(Row *pSrc, void *pDest) {
  memcpy(pDest + ID_OFFSET, &(pSrc->id), ID_SIZE);
  memcpy(pDest + USERNAME_OFFSET, &(pSrc->username), USERNAME_SIZE);
  memcpy(pDest + EMAIL_OFFSET, &(pSrc->email), EMAIL_SIZE);
}

/*
** sqlite3VdbeSerialGet
**    Copy the ROW_SIZE bytes at pSrc into the fields of pDest.
**    Inverse of sqlite3VdbeSerialPut().
*/
void sqlite3VdbeSerialGet(void *pSrc, Row *pDest) {
  memcpy(&(pDest->id), pSrc + ID_OFFSET, ID_SIZE);
  memcpy(&(pDest->username), pSrc + USERNAME_OFFSET, USERNAME_SIZE);
  memcpy(&(pDest->email), pSrc + EMAIL_OFFSET, EMAIL_SIZE);
}
