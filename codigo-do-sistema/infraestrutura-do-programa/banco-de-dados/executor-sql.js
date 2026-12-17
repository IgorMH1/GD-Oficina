export function createSqlExecutor(db) {
  const isPostgres = Boolean(db?.isPostgres);

  return {
    isPostgres,
    bool(value) {
      const normalized = Boolean(value);
      return isPostgres ? normalized : normalized ? 1 : 0;
    },
    async get(sql, params = []) {
      if (isPostgres) {
        return db.get(sql, params);
      }
      return db.prepare(sql).get(...params);
    },
    async all(sql, params = []) {
      if (isPostgres) {
        return db.all(sql, params);
      }
      return db.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      if (isPostgres) {
        return db.run(sql, params);
      }
      return db.prepare(sql).run(...params);
    }
  };
}

export async function runTransaction(db, fn) {
  if (db?.isPostgres) {
    return fn();
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const result = await fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignora erro de rollback caso a transação já tenha sido encerrada
    }
    throw error;
  }
}