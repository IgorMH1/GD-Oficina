import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { openDatabase } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';
import { runMigrations } from '../../codigo-do-sistema/infraestrutura-do-programa/banco-de-dados/aplicador-de-tabelas.js';
import { createServer } from '../../codigo-do-sistema/infraestrutura-do-programa/servidor-local/servidor-api.js';

describe('Fornecedores e Estoque — Especialidades e Categorias (Integração)', () => {
  let tempDir;
  let dbPath;
  let db;
  let app;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oficina-v12-'));
    dbPath = path.join(tempDir, 'workshop.db');
    db = openDatabase(dbPath);
    runMigrations(db);
    app = createServer({ db });
  });

  afterEach(async () => {
    await app.close();
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('removes custom and default specialties permanently, unlinks suppliers safely and never re-seeds on restart', async () => {
    // Create custom specialty and verify duplicate prevention
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplier-specialties',
      payload: { name: '  Injeção Eletrônica  ' }
    });
    expect(createRes.statusCode).toBe(201);
    const createdSpecialty = createRes.json().specialty;
    expect(createdSpecialty.name).toBe('Injeção Eletrônica');

    const duplicateRes = await app.inject({
      method: 'POST',
      url: '/api/v1/supplier-specialties',
      payload: { name: 'injecao eletronica' }
    });
    expect(duplicateRes.statusCode).toBe(409);
    expect(duplicateRes.json().error.code).toBe('DUPLICATE_SPECIALTY');

    // Create supplier linked to both custom and default specialties
    const supplierRes = await app.inject({
      method: 'POST',
      url: '/api/v1/suppliers',
      payload: {
        companyName: 'Casa da Injeção e Retífica',
        phonePrimary: '(11) 98888-2222',
        specialties: ['Injeção Eletrônica', 'Retífica', 'Elétrica']
      }
    });
    expect(supplierRes.statusCode).toBe(201);
    const supplierId = supplierRes.json().supplier.id;

    // Verify linkedSupplierCount is exposed before deletion
    const listBeforeRes = await app.inject({ method: 'GET', url: '/api/v1/supplier-specialties' });
    const retificaBefore = listBeforeRes
      .json()
      .specialties.find((item) => item.name === 'Retífica');
    expect(retificaBefore.linkedSupplierCount).toBe(1);

    // Rename custom specialty and verify propagation
    const renameRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/supplier-specialties/${createdSpecialty.id}`,
      payload: { name: 'Injeção e Módulos' }
    });
    expect(renameRes.statusCode).toBe(200);

    // Delete renamed custom specialty AND default specialty 'Retífica'
    const deleteCustomRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/supplier-specialties/${createdSpecialty.id}`
    });
    expect(deleteCustomRes.statusCode).toBe(200);
    expect(deleteCustomRes.json().removed).toBe(true);
    expect(deleteCustomRes.json().unlinkedSuppliersCount).toBe(1);

    const deleteDefaultRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/supplier-specialties/${retificaBefore.id}`
    });
    expect(deleteDefaultRes.statusCode).toBe(200);
    expect(deleteDefaultRes.json().removed).toBe(true);
    expect(deleteDefaultRes.json().unlinkedSuppliersCount).toBe(1);

    // Linked supplier remains intact with only the surviving specialty ('Elétrica')
    const supplierAfterDelete = (
      await app.inject({ method: 'GET', url: `/api/v1/suppliers/${supplierId}` })
    ).json().supplier;
    expect(supplierAfterDelete.companyName).toBe('Casa da Injeção e Retífica');
    expect(supplierAfterDelete.specialties).toEqual(['Elétrica']);

    // Simulate full app restart (close DB, reopen, run migrations) -> removed default specialty MUST NOT return
    await app.close();
    db.close();

    db = openDatabase(dbPath);
    runMigrations(db);
    app = createServer({ db });

    const listAfterRestart = (
      await app.inject({ method: 'GET', url: '/api/v1/supplier-specialties' })
    ).json().specialties;
    const namesAfterRestart = listAfterRestart.map((item) => item.name);

    expect(namesAfterRestart).not.toContain('Retífica');
    expect(namesAfterRestart).not.toContain('Injeção e Módulos');
    expect(namesAfterRestart).toContain('Elétrica');
  });

  it('orders parts by category with uncategorized items last and preserves legacy columns on update', async () => {
    const supplierId = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/suppliers',
        payload: {
          companyName: 'Autopeças São Jorge',
          contactName: 'Carlos',
          phonePrimary: '(11) 99999-0000',
          specialties: ['Freios']
        }
      })
    ).json().supplier.id;

    const legacyPart = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/inventory-parts',
        payload: {
          name: 'Pastilha Dianteira Uno',
          category: 'Freios',
          vehicleApplication: 'Uno / Palio',
          shelfLocation: 'B2',
          salePriceCents: 7500,
          costPriceCents: 4200,
          quantityOnHand: 0,
          minQuantity: 2,
          preferredSupplierId: supplierId
        }
      })
    ).json().part;

    await app.inject({
      method: 'POST',
      url: '/api/v1/inventory-parts',
      payload: { name: 'Abraçadeira Avulsa', category: '', quantityOnHand: 10, minQuantity: 2 }
    });

    await app.inject({
      method: 'POST',
      url: '/api/v1/inventory-parts',
      payload: { name: 'Correia Dentada', category: 'Motor', quantityOnHand: 3, minQuantity: 1 }
    });

    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/inventory-parts/${legacyPart.id}`,
      payload: {
        name: 'Pastilha Dianteira Uno Fire',
        category: 'Freios',
        costPriceCents: 4500,
        minQuantity: 2,
        preferredSupplierId: supplierId
      }
    });
    expect(patchRes.statusCode).toBe(200);

    const rawRow = db
      .prepare('SELECT vehicle_application, shelf_location, sale_price_cents FROM inventory_parts WHERE id = ?')
      .get(legacyPart.id);
    expect(rawRow.vehicle_application).toBe('Uno / Palio');
    expect(rawRow.shelf_location).toBe('B2');
    expect(Number(rawRow.sale_price_cents)).toBe(7500);

    const listRes = await app.inject({ method: 'GET', url: '/api/v1/inventory-parts' });
    const categoriesOrder = listRes.json().parts.map((part) => part.category);
    expect(categoriesOrder).toEqual(['Freios', 'Motor', '']);
  });

  it('filters lowStockOnly, records purchase entry updating cost, and clamps manual exit at zero', async () => {
    const createdPart = (
      await app.inject({
        method: 'POST',
        url: '/api/v1/inventory-parts',
        payload: {
          name: 'Filtro de Óleo PH5548',
          category: 'Óleos e Filtros',
          quantityOnHand: 1,
          minQuantity: 2,
          costPriceCents: 1800
        }
      })
    ).json().part;

    const beforeReplenish = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory-parts?lowStockOnly=true'
    });
    expect(beforeReplenish.json().parts).toHaveLength(1);

    const purchaseRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory-parts/${createdPart.id}/movements`,
      payload: {
        movementType: 'IN_PURCHASE',
        quantityDelta: 4,
        newCostPriceCents: 2100,
        reason: 'Reposição semanal'
      }
    });

    const afterReplenish = await app.inject({
      method: 'GET',
      url: '/api/v1/inventory-parts?lowStockOnly=true'
    });

    const exitRes = await app.inject({
      method: 'POST',
      url: `/api/v1/inventory-parts/${createdPart.id}/movements`,
      payload: {
        movementType: 'MANUAL_ADJUST',
        quantityDelta: -10,
        reason: 'Ajuste de contagem'
      }
    });

    const detailsRes = await app.inject({
      method: 'GET',
      url: `/api/v1/inventory-parts/${createdPart.id}`
    });

    expect(purchaseRes.statusCode).toBe(201);
    expect(purchaseRes.json().part.quantityOnHand).toBe(5);
    expect(purchaseRes.json().part.costPriceCents).toBe(2100);
    expect(purchaseRes.json().part.stockAlert).toBe('OK');
    expect(afterReplenish.json().parts).toHaveLength(0);

    expect(exitRes.statusCode).toBe(201);
    expect(exitRes.json().part.quantityOnHand).toBe(0);
    expect(exitRes.json().part.stockAlert).toBe('OUT_OF_STOCK');

    expect(detailsRes.json().movements).toHaveLength(3);
  });
});