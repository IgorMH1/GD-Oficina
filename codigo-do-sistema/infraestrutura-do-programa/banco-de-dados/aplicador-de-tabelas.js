import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInTransaction } from './conexao-sqlite.js';

const MIGRATION_FILE_PATTERN = /^V(\d+)__([a-zA-Z0-9_-]+)\.sql$/;
const DEFAULT_MIGRATIONS_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'estrutura-das-tabelas'
);

function listMigrationFiles(migrationsDir) {
  return fs
    .readdirSync(migrationsDir)
    .map((fileName) => {
      const match = MIGRATION_FILE_PATTERN.exec(fileName);
      if (!match) {
        return null;
      }
      return {
        version: Number(match[1]),
        name: fileName,
        fullPath: path.join(migrationsDir, fileName)
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.version - b.version);
}

function isInMemoryDatabase(db) {
  return typeof db.location === 'function' ? db.location() === null : false;
}

function createPreMigrationSnapshot(db, emergencyBackupsDir, targetVersion) {
  if (!emergencyBackupsDir || isInMemoryDatabase(db)) {
    return null;
  }

  fs.mkdirSync(emergencyBackupsDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const snapshotPath = path.join(
    emergencyBackupsDir,
    `pre-migration-v${targetVersion}-${timestamp}.db`
  );
  const escapedPath = snapshotPath.replace(/'/g, "''");

  // VACUUM INTO creates a consistent hot backup even while WAL mode is active
  db.exec(`VACUUM INTO '${escapedPath}'`);
  return snapshotPath;
}

export function runMigrations(db, options = {}) {
  const migrationsDir = options.migrationsDir || DEFAULT_MIGRATIONS_DIR;
  const emergencyBackupsDir = options.emergencyBackupsDir;

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     INTEGER PRIMARY KEY,
      name        TEXT NOT NULL,
      applied_at  TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all();
  const appliedSet = new Set(appliedRows.map((row) => row.version));
  const pendingMigrations = listMigrationFiles(migrationsDir).filter(
    (migration) => !appliedSet.has(migration.version)
  );

  if (pendingMigrations.length === 0) {
    return { appliedVersions: [], snapshotPath: null };
  }

  const snapshotPath =
    appliedSet.size > 0
      ? createPreMigrationSnapshot(db, emergencyBackupsDir, pendingMigrations[0].version)
      : null;

  const insertRecord = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
  );

  const appliedVersions = [];

  for (const migration of pendingMigrations) {
    const sqlContent = fs.readFileSync(migration.fullPath, 'utf8');
    runInTransaction(db, () => {
      db.exec(sqlContent);
      insertRecord.run(migration.version, migration.name, new Date().toISOString());
    });

    appliedVersions.push(migration.version);
  }

  return { appliedVersions, snapshotPath };
}