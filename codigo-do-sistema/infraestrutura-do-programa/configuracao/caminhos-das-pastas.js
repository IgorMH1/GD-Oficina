import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function resolveAppPaths(overrideBaseDir) {
  const defaultRoot = process.env.APPDATA
    ? path.join(process.env.APPDATA, 'OficinaMecanica')
    : path.join(os.homedir(), '.oficina-mecanica');

  const rootDir = path.resolve(overrideBaseDir || process.env.OFICINA_DATA_DIR || defaultRoot);
  const dataDir = path.join(rootDir, 'data');
  const autoBackupsDir = path.join(rootDir, 'auto-backups');
  const emergencyBackupsDir = path.join(rootDir, 'emergency-backups');
  const logsDir = path.join(rootDir, 'logs');

  for (const dir of [rootDir, dataDir, autoBackupsDir, emergencyBackupsDir, logsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return {
    rootDir,
    dataDir,
    dbPath: path.join(dataDir, 'workshop.db'),
    autoBackupsDir,
    emergencyBackupsDir,
    logsDir
  };
}