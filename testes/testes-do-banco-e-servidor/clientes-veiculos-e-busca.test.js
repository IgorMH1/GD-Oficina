import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  openDatabase,
  runInTransaction
} from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';
import { runMigrations } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/aplicador-de-tabelas.js';
import { createServer } from '../../codigo-do-sistema/infraestrutura-do-programa/servidor-local/servidor-api.js';
import { generateId } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/gerador-de-id.js';

describe('Clientes, Veículos e Busca Global — Etapa 1 (Integração)', () => {
  let tempDir;
  let db;
  let app;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-etapa1-'));
    db = openDatabase(path.join(tempDir, 'workshop.db'));
    runMigrations(db);
    app = createServer({ db });
  });

  afterEach(async () => {
    await app.close();
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates customer, links multiple vehicles and rejects duplicate plate with 409', async () => {
    // Arrange
    const customerRes = await app.inject({
      method: 'POST',
      url: '/api/v1/customers',
      payload: { fullName: 'João Pereira', nickname: 'Joãozinho', phone: '11999990000' }
    });
    expect(customerRes.statusCode).toBe(201);
    const customerId = customerRes.json().customer.id;

    // Act — create two vehicles (one legacy plate, one pending plate)
    const firstCar = await app.inject({
      method: 'POST',
      url: '/api/v1/vehicles',
      payload: { customerId, plate: 'abc1234', brand: 'Fiat', model: 'Palio', year: 2014 }
    });
    const secondCar = await app.inject({
      method: 'POST',
      url: '/api/v1/vehicles',
      payload: { customerId, model: 'VW Gol G5' }
    });
    const duplicateCar = await app.inject({
      method: 'POST',
      url: '/api/v1/vehicles',
      payload: { customerId, plate: 'ABC-1234', model: 'Outro Carro' }
    });

    // Assert
    expect(firstCar.statusCode).toBe(201);
    expect(firstCar.json().vehicle.plateDisplay).toBe('ABC-1234');
    expect(secondCar.statusCode).toBe(201);
    expect(duplicateCar.statusCode).toBe(409);
    expect(duplicateCar.json().error.code).toBe('DUPLICATE_PLATE');
    expect(duplicateCar.json().error.details.existingVehicleId).toBe(firstCar.json().vehicle.id);
  });

  it('transfers vehicle owner while keeping past service orders linked to the original owner', async () => {
    // Arrange
    const ownerA = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/customers',
        payload: { fullName: 'Seu Roberto' }
      })
    ).json().customer;

    const ownerB = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/customers',
        payload: { fullName: 'Marcos Silva' }
      })
    ).json().customer;

    const vehicle = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/vehicles',
        payload: { customerId: ownerA.id, plate: 'FGH4J12', model: 'Uno Mille' }
      })
    ).json().vehicle;

    // Seed a historical service order belonging to ownerA
    const now = new Date().toISOString();
    const orderId = generateId();
    db.prepare(
      `INSERT INTO service_orders
       (id, order_number, customer_id, vehicle_id, entry_mileage_km, status, problem_description, total_cents, opened_at, updated_at)
       VALUES (?, 1, ?, ?, 118400, 'DELIVERED', 'Troca de correia dentada', 68000, ?, ?)`
    ).run(orderId, ownerA.id, vehicle.id, now, now);

    // Act — transfer vehicle to ownerB and verify physical delete is blocked
    const transferRes = await app.inject({
      method: 'POST',
      url: `/api/v1/vehicles/${vehicle.id}/transfer`,
      payload: { newCustomerId: ownerB.id, note: 'Vendido ao vizinho' }
    });
    const deleteAttempt = await app.inject({
      method: 'DELETE',
      url: `/api/v1/vehicles/${vehicle.id}`
    });
    const historyRes = await app.inject({
      method: 'GET',
      url: `/api/v1/vehicles/${vehicle.id}/history`
    });

    // Assert
    expect(transferRes.statusCode).toBe(200);
    expect(transferRes.json().vehicle.customerId).toBe(ownerB.id);
    expect(transferRes.json().vehicle.notes).toContain('Transferido de Seu Roberto para Marcos Silva');

    expect(deleteAttempt.statusCode).toBe(409);
    expect(deleteAttempt.json().error.code).toBe('ARCHIVE_ONLY_ALLOWED');

    const history = historyRes.json();
    expect(history.owner.id).toBe(ownerB.id);
    expect(history.orders).toHaveLength(1);
    expect(history.orders[0].customerId).toBe(ownerA.id);
    expect(history.orders[0].customerNameAtTime).toBe('Seu Roberto');
  });

  it('completes global plate and customer search under 100 ms with 5,000 vehicles and 10,000 orders', async () => {
    // Arrange — seed synthetic benchmark dataset inside a single fast transaction
    const now = new Date().toISOString();
    const insertCustomer = db.prepare(
      'INSERT INTO customers (id, full_name, nickname, phone, search_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insertVehicle = db.prepare(
      `INSERT INTO vehicles (id, customer_id, plate_normalized, plate_display, brand, model, search_text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertOrder = db.prepare(
      `INSERT INTO service_orders (id, order_number, customer_id, vehicle_id, status, problem_description, total_cents, opened_at, updated_at)
       VALUES (?, ?, ?, ?, 'DELIVERED', 'Revisão periódica', 35000, ?, ?)`
    );

    runInTransaction(db, () => {
      let targetCustomerId = null;
      let targetVehicleId = null;

      for (let i = 0; i < 5000; i += 1) {
        const customerId = `cust-${i}`;
        const vehicleId = `veh-${i}`;
        const plateNum = String(i).padStart(4, '0');
        const plateNorm = i === 4242 ? 'XYZ9K88' : `AAA${plateNum}`;
        const plateDisp = i === 4242 ? 'XYZ9K88' : `AAA-${plateNum}`;

        insertCustomer.run(
          customerId,
          `Cliente Teste ${i}`,
          '',
          `119999${plateNum}`,
          `cliente teste ${i} 119999${plateNum}`,
          now,
          now
        );
        insertVehicle.run(
          vehicleId,
          customerId,
          plateNorm,
          plateDisp,
          'Fiat',
          `Modelo ${i}`,
          `${plateNorm.toLowerCase()} fiat modelo ${i}`,
          now,
          now
        );

        if (i === 4242) {
          targetCustomerId = customerId;
          targetVehicleId = vehicleId;
        }
      }

      for (let j = 1; j <= 10000; j += 1) {
        const idx = j % 5000;
        insertOrder.run(
          `ord-${j}`,
          j,
          idx === 4242 ? targetCustomerId : `cust-${idx}`,
          idx === 4242 ? targetVehicleId : `veh-${idx}`,
          now,
          now
        );
      }
    });

    // Act — measure global search latency ignoring hyphen and case
    const startMs = performance.now();
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/search?q=xyz-9k88'
    });
    const elapsedMs = performance.now() - startMs;

    // Assert
    expect(response.statusCode).toBe(200);
    expect(response.json().vehicles).toHaveLength(1);
    expect(response.json().vehicles[0].plateDisplay).toBe('XYZ9K88');
    expect(elapsedMs).toBeLessThan(100);
  });
});