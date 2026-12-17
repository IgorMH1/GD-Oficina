import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MAX_AUTO_BACKUP_FILES = 7;
const AUTO_BACKUP_FILE_PATTERN = /^auto-\d{4}-\d{2}-\d{2}\.db$/;

function escapeSqlPath(filePath) {
  return filePath.replace(/'/g, "''");
}

function formatDateStamp(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function removeFileIfExists(filePath) {
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function runHotBackupVacuum(db, destinationPath) {
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  removeFileIfExists(destinationPath);
  db.exec(`VACUUM INTO '${escapeSqlPath(destinationPath)}'`);
}

export function createBackupService({ getActiveDb, paths }) {
  function resolveDbPath() {
    if (paths?.dbPath) {
      return paths.dbPath;
    }
    const db = getActiveDb();
    return typeof db.location === 'function' ? db.location() : null;
  }

  function resolveAutoBackupsDir() {
    const dbPath = resolveDbPath();
    const fallbackRoot = dbPath ? path.dirname(path.dirname(dbPath)) : os.tmpdir();
    return {
      dbPath,
      autoBackupsDir: paths?.autoBackupsDir || path.join(fallbackRoot, 'auto-backups')
    };
  }

  function pruneOldAutoBackups(autoBackupsDir, maxFiles = MAX_AUTO_BACKUP_FILES) {
    if (!fs.existsSync(autoBackupsDir)) {
      return [];
    }

    const backupFiles = fs
      .readdirSync(autoBackupsDir)
      .filter((name) => AUTO_BACKUP_FILE_PATTERN.test(name))
      .sort()
      .reverse();

    const removed = [];
    for (const oldFile of backupFiles.slice(maxFiles)) {
      fs.unlinkSync(path.join(autoBackupsDir, oldFile));
      removed.push(oldFile);
    }

    return removed;
  }

  return {
    listAutoBackups() {
      const { autoBackupsDir } = resolveAutoBackupsDir();
      if (!fs.existsSync(autoBackupsDir)) {
        return [];
      }

      return fs
        .readdirSync(autoBackupsDir)
        .filter((name) => AUTO_BACKUP_FILE_PATTERN.test(name))
        .sort()
        .reverse()
        .map((fileName) => {
          const fullPath = path.join(autoBackupsDir, fileName);
          const stat = fs.statSync(fullPath);
          return {
            fileName,
            sizeBytes: stat.size,
            createdAt: stat.mtime.toISOString()
          };
        });
    },

    ensureDailyAutoBackup(referenceDate = new Date()) {
      const db = getActiveDb();
      const { dbPath, autoBackupsDir } = resolveAutoBackupsDir();

      if (!dbPath) {
        return { created: false, filePath: null, removedFiles: [] };
      }

      fs.mkdirSync(autoBackupsDir, { recursive: true });
      const fileName = `auto-${formatDateStamp(referenceDate)}.db`;
      const targetPath = path.join(autoBackupsDir, fileName);

      if (fs.existsSync(targetPath)) {
        const removedFiles = pruneOldAutoBackups(autoBackupsDir);
        return { created: false, filePath: targetPath, removedFiles };
      }

      runHotBackupVacuum(db, targetPath);
      const removedFiles = pruneOldAutoBackups(autoBackupsDir);
      return { created: true, filePath: targetPath, removedFiles };
    }
  };
}