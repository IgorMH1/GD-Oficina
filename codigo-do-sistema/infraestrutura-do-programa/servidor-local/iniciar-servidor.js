import path from 'node:path';
import pino from 'pino';
import { resolveAppPaths } from '../configuracao/caminhos-das-pastas.js';
import { openDatabase } from '../banco-de-dados/conexao-sqlite.js';
import { createPostgresDatabase } from '../banco-de-dados/conexao-postgres.js';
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

  const usePostgres = Boolean(process.env.DATABASE_URL);
  let db;

  if (usePostgres) {
    db = createPostgresDatabase(process.env.DATABASE_URL);
    await db.get('SELECT 1 AS ok');
    logger.info({ engine: 'postgres' }, 'Connected to Supabase PostgreSQL');
  } else {
    db = openDatabase(paths.dbPath);
    const migrationResult = runMigrations(db, {
      emergencyBackupsDir: paths.emergencyBackupsDir
    });

    logger.info(
      { engine: 'sqlite', dbPath: paths.dbPath, appliedVersions: migrationResult.appliedVersions },
      'Database initialized'
    );
  }

  const app = createServer({
    db,
    paths,
    staticDir: path.resolve('dist/telas-prontas'),
    loggerInstance: logger
  });

  if (!usePostgres) {
    const autoBackupResult = app.backupService.ensureDailyAutoBackup();
    logger.info(autoBackupResult, 'Daily automatic backup check finished');
  }

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Shutting down server');
    await app.close();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  await app.listen({ host: HOST, port: PORT });
  logger.info({ host: HOST, port: PORT, engine: usePostgres ? 'postgres' : 'sqlite' }, 'Server listening');
}

bootstrap().catch((error) => {
  process.stderr.write(`Fatal startup error: ${error.message}\n`);
  process.exit(1);
});