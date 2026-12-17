import { classifyStockAlert } from '../../../regras-da-oficina/validadores/validador-fornecedor-estoque.js';
import { createSqlExecutor } from '../executor-sql.js';

function mapPartRow(row) {
  if (!row) {
    return null;
  }

  const quantityOnHand = Number(row.quantity_on_hand);
  const minQuantity = Number(row.min_quantity);

  return {
    id: row.id,
    name: row.name,
    partCode: row.part_code,
    category: row.category || '',
    quantityOnHand,
    minQuantity,
    stockAlert: classifyStockAlert(quantityOnHand, minQuantity),
    costPriceCents: Number(row.cost_price_cents),
    salePriceCents: Number(row.sale_price_cents || 0),
    preferredSupplierId: row.preferred_supplier_id,
    preferredSupplier: row.preferred_supplier_id
      ? {
          id: row.preferred_supplier_id,
          companyName: row.supplier_company_name || '',
          contactName: row.supplier_contact_name || '',
          phonePrimary: row.supplier_phone_primary || '',
          notes: row.supplier_notes || ''
        }
      : null,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapMovementRow(row) {
  return {
    id: row.id,
    inventoryPartId: row.inventory_part_id,
    serviceOrderId: row.service_order_id,
    movementType: row.movement_type,
    quantityDelta: Number(row.quantity_delta),
    reason: row.reason,
    createdAt: row.created_at
  };
}

export function createInventoryRepository(db) {
  const sql = createSqlExecutor(db);

  const baseSelect = `
    SELECT
      p.*,
      s.company_name AS supplier_company_name,
      s.contact_name AS supplier_contact_name,
      s.phone_primary AS supplier_phone_primary,
      s.notes AS supplier_notes
    FROM inventory_parts p
    LEFT JOIN suppliers s ON s.id = p.preferred_supplier_id
  `;

  return {
    async findById(id) {
      const row = await sql.get(`${baseSelect} WHERE p.id = ?`, [id]);
      return mapPartRow(row);
    },

    async list({ searchTerm = '', lowStockOnly = false, includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (!includeArchived) {
        conditions.push('p.is_archived = ?');
        params.push(sql.bool(false));
      }

      if (lowStockOnly) {
        conditions.push('p.quantity_on_hand <= p.min_quantity');
      }

      if (searchTerm) {
        conditions.push('p.search_text LIKE ?');
        params.push(`%${searchTerm}\%`); }  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await sql.all(
        `
        ${baseSelect}${whereClause}
        ORDER BY
          CASE WHEN length(trim(p.category)) = 0 THEN 1 ELSE 0 END ASC,
          LOWER(p.category) ASC,
          CASE
            WHEN p.quantity_on_hand = 0 THEN 0
            WHEN p.quantity_on_hand <= p.min_quantity THEN 1
            ELSE 2
          END ASC,
          LOWER(p.name) ASC
        `,
        params
      );

      return rows.map(mapPartRow);
    },

    async create(part) {
      await sql.run(
        `
        INSERT INTO inventory_parts (
          id, name, part_code, category, vehicle_application, shelf_location,
          quantity_on_hand, min_quantity, cost_price_cents, sale_price_cents,
          preferred_supplier_id, search_text, is_archived, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          part.id,
          part.name,
          part.partCode,
          part.category,
          part.vehicleApplication || '',
          part.shelfLocation || '',
          part.quantityOnHand,
          part.minQuantity,
          part.costPriceCents,
          part.salePriceCents || 0,
          part.preferredSupplierId,
          part.searchText,
          sql.bool(false),
          part.createdAt,
          part.updatedAt
        ]
      );
      return this.findById(part.id);
    },

    async update(part) {
      await sql.run(
        `
        UPDATE inventory_parts
        SET name = ?, part_code = ?, category = ?,
            min_quantity = ?, cost_price_cents = ?,
            preferred_supplier_id = ?, search_text = ?, updated_at = ?
        WHERE id = ?
        `,
        [
          part.name,
          part.partCode,
          part.category,
          part.minQuantity,
          part.costPriceCents,
          part.preferredSupplierId,
          part.searchText,
          part.updatedAt,
          part.id
        ]
      );
      return this.findById(part.id);
    },

    async updateBalance(partId, { quantityOnHand, costPriceCents, updatedAt }) {
      await sql.run(
        `
        UPDATE inventory_parts
        SET quantity_on_hand = ?, cost_price_cents = ?, updated_at = ?
        WHERE id = ?
        `,
        [quantityOnHand, costPriceCents, updatedAt, partId]
      );
      return this.findById(partId);
    },

    async setArchived(id, archived, updatedAt) {
      await sql.run(
        `
        UPDATE inventory_parts
        SET is_archived = ?, updated_at = ?
        WHERE id = ?
        `,
        [sql.bool(archived), updatedAt, id]
      );
      return this.findById(id);
    },

    async recordMovement(movement) {
      await sql.run(
        `
        INSERT INTO inventory_movements (
          id, inventory_part_id, service_order_id, movement_type, quantity_delta, reason, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [
          movement.id,
          movement.inventoryPartId,
          movement.serviceOrderId || null,
          movement.movementType,
          movement.quantityDelta,
          movement.reason,
          movement.createdAt
        ]
      );
      return movement;
    },

    async listMovements(partId, limit = 30) {
      const rows = await sql.all(
        `
        SELECT * FROM inventory_movements
        WHERE inventory_part_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
        `,
        [partId, limit]
      );
      return rows.map(mapMovementRow);
    }
  };
}