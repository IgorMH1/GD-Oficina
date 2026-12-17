import * as sqlite from 'node:sqlite';

// Node 26.11+ renamed DatabaseSync to Database while keeping DatabaseSync as alias
const SqliteDatabase = sqlite.Database ?? sqlite.DatabaseSync;

export function openDatabase(dbPath) {
  const db = new SqliteDatabase(dbPath, {
    enableForeignKeyConstraints: true,
    timeout: 5000
  });

  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA busy_timeout = 5000;
  `);

  return db;
}

export function runInTransaction(db, callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) {
      db.exec('ROLLBACK');
    }
    throw error;
  }
}