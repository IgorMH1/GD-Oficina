import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { resolveAppPaths } from '../../codigo-do-sistema/infraestrutura-do-programa/configuracao/caminhos-das-pastas.js';
import { openDatabase } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';
import { runMigrations } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/aplicador-de-tabelas.js';
import { createServer } from '../../codigo-do-sistema/infraestrutura-do-programa/servidor-local/servidor-api.js';

describe('Painel Inicial, Dados da Oficina e Backup Automático (Integração)', () => {
  let tempDir;
  let paths;
  let app;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-etapa4-'));
    paths = resolveAppPaths(tempDir);
    const db = openDatabase(paths.dbPath);
    runMigrations(db, { emergencyBackupsDir: paths.emergencyBackupsDir });
    app = createServer({ db, paths });
  });

  afterEach(async () => {
    const activeDb = app.getActiveDb();
    await app.close();
    activeDb.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('aggregates active orders, overdue badge, low stock alerts and autoBackupActive on GET /dashboard', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/v1/service-orders',
      payload: {
        newCustomerAndVehicle: { fullName: 'Seu João', plate: 'ABC1234', model: 'Palio' },
        dueDate: '2020-01-10',
        initialStatus: 'IN_PROGRESS'
      }
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/inventory-parts',
      payload: { name: 'Óleo 5W30', category: 'Óleos e Filtros', quantityOnHand: 0, minQuantity: 3 }
    });

    const response = await app.inject({ method: 'GET', url: '/api/v1/dashboard' });
    const body = response.json();

    expect(response.statusCode).toBe(200);
    expect(body.activeOrdersByStatus.IN_PROGRESS).toHaveLength(1);
    expect(body.activeOrdersByStatus.IN_PROGRESS[0].isOverdue).toBe(true);
    expect(body.overdueCount).toBe(1);
    expect(body.lowStockCount).toBe(1);
    expect(body.autoBackupActive).toBe(true);
    expect(body.backupAlert).toBeUndefined();
  });

  it('updates workshop settings and keeps manual backup export/restore routes disabled', async () => {
    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/api/v1/settings',
      payload: {
        workshopName: 'Oficina do Vô Kenji',
        phone: '(11) 95555-1234',
        address: 'Rua da Oficina, 45'
      }
    });
    expect(patchRes.statusCode).toBe(200);

    const settingsRes = await app.inject({ method: 'GET', url: '/api/v1/settings' });
    expect(settingsRes.statusCode).toBe(200);
    expect(settingsRes.json().settings.workshopName).toBe('Oficina do Vô Kenji');
    expect(settingsRes.json().autoBackup.active).toBe(true);

    const exportRes = await app.inject({ method: 'POST', url: '/api/v1/backups/export' });
    const restoreRes = await app.inject({ method: 'POST', url: '/api/v1/backups/restore' });

    expect(exportRes.statusCode).toBe(404);
    expect(restoreRes.statusCode).toBe(404);
  });

  it('creates valid daily automatic SQLite backups via VACUUM INTO and retains only the latest 7 days', () => {
    for (let day = 1; day <= 9; day += 1) {
      const date = new Date(`2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`);
      app.backupService.ensureDailyAutoBackup(date);
    }

    const backups = app.backupService.listAutoBackups();
    expect(backups).toHaveLength(7);
    expect(backups[0].fileName).toBe('auto-2026-12-09.db');
    expect(backups[6].fileName).toBe('auto-2026-12-03.db');

    // Verify generated automatic backup is a healthy SQLite file
    const latestBackupPath = path.join(paths.autoBackupsDir, backups[0].fileName);
    const verifyDb = openDatabase(latestBackupPath);
    const integrity = verifyDb.prepare('PRAGMA integrity_check').get();
    verifyDb.close();

    expect(Object.values(integrity)[0]).toBe('ok');
  });
});