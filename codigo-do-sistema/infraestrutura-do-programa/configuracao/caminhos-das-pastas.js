import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function resolveAppPaths(customBaseDir = null) {
  let baseDir = customBaseDir || process.env.OFICINA_DATA_DIR;

  if (!baseDir) {
    if (process.platform === 'win32' && process.env.APPDATA) {
      baseDir = path.join(process.env.APPDATA, 'OficinaMecanica');
    } else {
      baseDir = path.join(os.homedir(), '.oficina-mecanica');
    }
  }

  const dataDir = path.join(baseDir, 'data');
  const autoBackupsDir = path.join(baseDir, 'auto-backups');
  const emergencyBackupsDir = path.join(baseDir, 'emergency-backups');
  const logsDir = path.join(baseDir, 'logs');

  for (const dir of [baseDir, dataDir, autoBackupsDir, emergencyBackupsDir, logsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  return {
    baseDir,
    dataDir,
    dbPath: path.join(dataDir, 'workshop.db'),
    autoBackupsDir,
    emergencyBackupsDir,
    logsDir
  };
}