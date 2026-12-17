import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { openDatabase } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';
import { runMigrations } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/aplicador-de-tabelas.js';
import { createServer } from '../../codigo-do-sistema/infraestrutura-do-programa/servidor-local/servidor-api.js';
import { generateId } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/gerador-de-id.js';

describe('Banco SQLite e Servidor Local — Migrações V1/V2 e Health', () => {
  let tempDir;
  let db;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-etapa0-'));
    db = openDatabase(path.join(tempDir, 'workshop.db'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('applies mandatory PRAGMAs and runs V1 and V2 migrations idempotently', () => {
    const firstRun = runMigrations(db, {
      emergencyBackupsDir: path.join(tempDir, 'emergency-backups')
    });
    const secondRun = runMigrations(db);

    const foreignKeysState = db.prepare('PRAGMA foreign_keys').get();
    const journalModeState = db.prepare('PRAGMA journal_mode').get();

    expect(firstRun.appliedVersions).toEqual([1, 2]);
    expect(secondRun.appliedVersions).toEqual([]);
    expect(foreignKeysState.foreign_keys).toBe(1);
    expect(journalModeState.journal_mode).toBe('wal');

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((row) => row.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'workshop_settings',
        'customers',
        'vehicles',
        'suppliers',
        'supplier_specialties',
        'inventory_parts',
        'service_orders',
        'service_order_labor_items',
        'service_order_part_items',
        'inventory_movements'
      ])
    );
  });

  it('blocks duplicate plates while allowing multiple pending plates (NULL)', () => {
    runMigrations(db);
    const now = new Date().toISOString();
    const customerId = generateId();

    db.prepare(
      'INSERT INTO customers (id, full_name, search_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    ).run(customerId, 'Seu Roberto', 'seu roberto', now, now);

    const insertVehicle = db.prepare(
      `INSERT INTO vehicles (id, customer_id, plate_normalized, plate_display, model, search_text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    insertVehicle.run(generateId(), customerId, null, '', 'Fiat Uno', 'fiat uno', now, now);
    insertVehicle.run(generateId(), customerId, null, '', 'VW Gol', 'vw gol', now, now);
    insertVehicle.run(generateId(), customerId, 'ABC1234', 'ABC-1234', 'Palio', 'abc1234 palio', now, now);

    expect(() => {
      insertVehicle.run(generateId(), customerId, 'ABC1234', 'ABC-1234', 'Celta', 'abc1234 celta', now, now);
    }).toThrow(/UNIQUE constraint failed/);
  });

  it('responds ok and dbReady true on GET /api/v1/health', async () => {
    runMigrations(db);
    const app = createServer({ db });

    const response = await app.inject({ method: 'GET', url: '/api/v1/health' });
    await app.close();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      status: 'ok',
      version: '1.2.0',
      dbReady: true
    });
  });
});