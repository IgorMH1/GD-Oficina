import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { registerErrorHandler } from './tratador-de-erros.js';
import { createCustomerRepository } from '../banco-de-dados/repositorios/repositorio-clientes.js';
import { createVehicleRepository } from '../banco-de-dados/repositorios/repositorio-veiculos.js';
import { createSearchRepository } from '../banco-de-dados/repositorios/repositorio-busca.js';
import { createSupplierRepository } from '../banco-de-dados/repositorios/repositorio-fornecedores.js';
import { createInventoryRepository } from '../banco-de-dados/repositorios/repositorio-estoque.js';
import { createServiceOrderRepository } from '../banco-de-dados/repositorios/repositorio-ordens-de-servico.js';
import { createDashboardAndSettingsRepository } from '../banco-de-dados/repositorios/repositorio-painel-e-configuracoes.js';
import { createBackupService } from '../backup/servico-de-backup.js';
import { createCustomerUseCases } from '../../casos-de-uso/clientes/gerenciar-clientes.js';
import { createVehicleUseCases } from '../../casos-de-uso/veiculos/gerenciar-veiculos.js';
import { createGlobalSearchUseCase } from '../../casos-de-uso/busca/buscar-global.js';
import { createSupplierUseCases } from '../../casos-de-uso/fornecedores/gerenciar-fornecedores.js';
import { createInventoryUseCases } from '../../casos-de-uso/estoque/gerenciar-estoque.js';
import { createServiceOrderUseCases } from '../../casos-de-uso/ordens-de-servico/gerenciar-ordens-de-servico.js';
import { createDashboardUseCase } from '../../casos-de-uso/painel/obter-painel-inicial.js';
import { createSettingsAndBackupUseCases } from '../../casos-de-uso/backup-e-oficina/gerenciar-oficina-e-backup.js';
import { registerCustomerRoutes } from './rotas/rotas-clientes.js';
import { registerVehicleRoutes } from './rotas/rotas-veiculos.js';
import { registerSearchRoutes } from './rotas/rotas-busca.js';
import { registerSupplierRoutes } from './rotas/rotas-fornecedores.js';
import { registerInventoryRoutes } from './rotas/rotas-estoque.js';
import { registerServiceOrderRoutes } from './rotas/rotas-ordens-de-servico.js';
import { registerDashboardAndBackupRoutes } from './rotas/rotas-painel-e-backup.js';

const APP_VERSION = '1.2.0';

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createServer({ db, paths, staticDir, loggerInstance } = {}) {
  const app = Fastify(loggerInstance ? { loggerInstance } : { logger: false });

  registerErrorHandler(app);

  const authPassword = process.env.OFICINA_PASSWORD || '';
  const authUser = process.env.OFICINA_USER || 'oficina';

  if (authPassword) {
    app.addHook('onRequest', async (request, reply) => {
      if (request.url === '/api/v1/health') {
        return;
      }

      const header = request.headers.authorization || '';
      if (header.startsWith('Basic ')) {
        const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
        const sepIndex = decoded.indexOf(':');
        if (sepIndex !== -1) {
          const user = decoded.slice(0, sepIndex);
          const pass = decoded.slice(sepIndex + 1);
          if (safeCompare(user, authUser) && safeCompare(pass, authPassword)) {
            return;
          }
        }
      }

      reply.header('WWW-Authenticate', 'Basic realm="GD-Oficina"');
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Acesso restrito. Informe usuário e senha da oficina.'
        }
      });
    });
  }

  const backupService = createBackupService({
    getActiveDb: () => db,
    paths
  });

  const customerRepo = createCustomerRepository(db);
  const vehicleRepo = createVehicleRepository(db);
  const searchRepo = createSearchRepository(db);
  const supplierRepo = createSupplierRepository(db);
  const inventoryRepo = createInventoryRepository(db);
  const serviceOrderRepo = createServiceOrderRepository(db);
  const dashboardSettingsRepo = createDashboardAndSettingsRepository(db);

  const customerUseCases = createCustomerUseCases({ customerRepo, vehicleRepo });
  const vehicleUseCases = createVehicleUseCases({ db, customerRepo, vehicleRepo });
  const globalSearchUseCase = createGlobalSearchUseCase({ searchRepo });
  const supplierUseCases = createSupplierUseCases({ db, supplierRepo });
  const inventoryUseCases = createInventoryUseCases({
    db,
    inventoryRepo,
    supplierRepo
  });
  const serviceOrderUseCases = createServiceOrderUseCases({
    db,
    serviceOrderRepo,
    customerRepo,
    vehicleRepo,
    inventoryRepo
  });
  const dashboardUseCase = createDashboardUseCase({ dashboardSettingsRepo });
  const settingsAndBackupUseCases = createSettingsAndBackupUseCases({
    dashboardSettingsRepo,
    backupService
  });

  app.get('/api/v1/health', async () => {
    const integrity = db.isPostgres
      ? await db.get('SELECT 1 AS ok')
      : db.prepare('SELECT 1 AS ok').get();
    return {
      status: 'ok',
      version: APP_VERSION,
      dbReady: Number(integrity?.ok) === 1
    };
  });

  registerCustomerRoutes(app, customerUseCases);
  registerVehicleRoutes(app, vehicleUseCases);
  registerSearchRoutes(app, globalSearchUseCase);
  registerSupplierRoutes(app, supplierUseCases);
  registerInventoryRoutes(app, inventoryUseCases);
  registerServiceOrderRoutes(app, serviceOrderUseCases);
  registerDashboardAndBackupRoutes(app, {
    dashboardUseCase,
    settingsAndBackupUseCases
  });

  const resolvedStaticDir = staticDir ? path.resolve(staticDir) : null;
  if (resolvedStaticDir && fs.existsSync(resolvedStaticDir)) {
    app.register(fastifyStatic, {
      root: resolvedStaticDir,
      prefix: '/'
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/')) {
        return reply.status(404).send({
          error: {
            code: 'NOT_FOUND',
            message: 'O recurso solicitado não foi encontrado.',
            details: { path: request.url }
          }
        });
      }
      return reply.sendFile('index.html');
    });
  }

  app.decorate('backupService', backupService);
  app.decorate('getActiveDb', () => db);

  return app;
}