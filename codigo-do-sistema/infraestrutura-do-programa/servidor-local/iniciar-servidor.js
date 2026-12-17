import path from 'node:path';
import pino from 'pino';
import { resolveAppPaths } from '../configuracao/caminhos-das-pastas.js';
import { openDatabase } from '../banco-de-dados/conexao-sqlite.js';
import { runMigrations } from '../banco-de-dados/aplicador-de-tabelas.js';
import { createServer } from './servidor-api.js';

const HOST = process.env.OFICINA_HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
const PORT = Number(process.env.PORT || process.env.OFICINA_PORT || 3456);

async function bootstrap() {
  const paths = resolveAppPaths();
  const logFilePath = path.join(paths.logsDir, 'app.log');

  const logger = pino(
    { level: process.env.LOG_LEVEL || 'info' },
    pino.destination({ dest: logFilePath, mkdir: true, sync: true })
  );

  const db = openDatabase(paths.dbPath);
  const migrationResult = runMigrations(db, {
    emergencyBackupsDir: paths.emergencyBackupsDir
  });

  logger.info(
    { dbPath: paths.dbPath, appliedVersions: migrationResult.appliedVersions },
    'Database initialized'
  );

  const app = createServer({
    db,
    paths,
    staticDir: path.resolve('dist/telas-prontas'),
    loggerInstance: logger
  });

  // Backup automático diário silencioso com rotação de 7 dias
  const autoBackupResult = app.backupService.ensureDailyAutoBackup();
  logger.info(autoBackupResult, 'Daily automatic backup check finished');

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down server');
    await app.close();
    db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await app.listen({ host: HOST, port: PORT });
  logger.info({ host: HOST, port: PORT }, 'Local workshop server listening');
}

bootstrap().catch((error) => {
  process.stderr.write(`Fatal startup error: ${error.message}\n`);
  process.exit(1);
});