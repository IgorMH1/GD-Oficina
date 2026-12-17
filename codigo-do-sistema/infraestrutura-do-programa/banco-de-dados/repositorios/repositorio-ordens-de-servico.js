import { createSqlExecutor } from '../executor-sql.js';

function mapOrderRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    orderNumber: Number(row.order_number),
    customerId: row.customer_id,
    vehicleId: row.vehicle_id,
    entryMileageKm: row.entry_mileage_km,
    status: row.status,
    problemDescription: row.problem_description,
    internalNotes: row.internal_notes,
    dueDate: row.due_date,
    discountCents: Number(row.discount_cents),
    totalCents: Number(row.total_cents),
    stockDeductedAt: row.stock_deducted_at,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    updatedAt: row.updated_at,
    customer: {
      id: row.customer_id,
      fullName: row.customer_full_name,
      nickname: row.customer_nickname || '',
      phone: row.customer_phone || ''
    },
    vehicle: {
      id: row.vehicle_id,
      plateNormalized: row.vehicle_plate_normalized,
      plateDisplay: row.vehicle_plate_display || '',
      brand: row.vehicle_brand || '',
      model: row.vehicle_model || '',
      year: row.vehicle_year,
      lastMileageKm: row.vehicle_last_mileage_km
    }
  };
}

function mapLaborRow(row) {
  return {
    id: row.id,
    serviceOrderId: row.service_order_id,
    description: row.description,
    priceCents: Number(row.price_cents),
    createdAt: row.created_at
  };
}

function mapPartItemRow(row) {
  return {
    id: row.id,
    serviceOrderId: row.service_order_id,
    inventoryPartId: row.inventory_part_id,
    partSource: row.part_source,
    partNameSnapshot: row.part_name_snapshot,
    quantity: Number(row.quantity),
    unitCostCents: Number(row.unit_cost_cents),
    unitPriceCents: Number(row.unit_price_cents),
    supplierNameOptional: row.supplier_name_optional || '',
    stockDeducted: Boolean(row.stock_deducted),
    createdAt: row.created_at
  };
}

export function createServiceOrderRepository(db) {
  const sql = createSqlExecutor(db);

  const baseOrderSelect = `
    SELECT
      so.*,
      c.full_name AS customer_full_name,
      c.nickname AS customer_nickname,
      c.phone AS customer_phone,
      v.plate_normalized AS vehicle_plate_normalized,
      v.plate_display AS vehicle_plate_display,
      v.brand AS vehicle_brand,
      v.model AS vehicle_model,
      v.year AS vehicle_year,
      v.last_mileage_km AS vehicle_last_mileage_km
    FROM service_orders so
    INNER JOIN customers c ON c.id = so.customer_id
    INNER JOIN vehicles v ON v.id = so.vehicle_id
  `;

  return {
    async findById(id) {
      const row = await sql.get(`${baseOrderSelect} WHERE so.id = ?`, [id]);
      return mapOrderRow(row);
    },

    async getNextOrderNumber() {
      const row = await sql.get(
        'SELECT COALESCE(MAX(order_number), 0) + 1 AS next_number FROM service_orders'
      );
      return Number(row.next_number);
    },

    async getStatusGroupCounts() {
      const rows = await sql.all(
        `
        SELECT status, COUNT(*) AS total
        FROM service_orders
        GROUP BY status
        `
      );
      const counts = { open: 0, quotes: 0, delivered: 0, cancelled: 0 };

      for (const row of rows) {
        const amount = Number(row.total);
        if (row.status === 'QUOTE') {
          counts.quotes += amount;
        } else if (row.status === 'DELIVERED') {
          counts.delivered += amount;
        } else if (row.status === 'CANCELLED') {
          counts.cancelled += amount;
        } else {
          counts.open += amount;
        }
      }

      return counts;
    },

    async list({ statusGroup = 'open', searchTerm = '' } = {}) {
      const conditions = [];
      const params = [];

      if (statusGroup === 'open') {
        conditions.push("so.status IN ('WAITING_PART', 'IN_PROGRESS', 'READY')");
      } else if (statusGroup === 'quotes') {
        conditions.push("so.status = 'QUOTE'");
      } else if (statusGroup === 'delivered') {
        conditions.push("so.status = 'DELIVERED'");
      } else if (statusGroup === 'cancelled') {
        conditions.push("so.status = 'CANCELLED'");
      }

      if (searchTerm) {
        const likeTerm = `%${searchTerm}%`;
        const plateTerm = `%${searchTerm.replace(/[^a-z0-9]/g, '').toUpperCase()}%`;
        const numericOrder = /^[0-9]+$/.test(searchTerm) ? Number(searchTerm) : -1;

        conditions.push(`(
          so.order_number = ?
          OR (v.plate_normalized IS NOT NULL AND v.plate_normalized LIKE ?)
          OR v.search_text LIKE ?
          OR c.search_text LIKE ?
          OR LOWER(so.problem_description) LIKE ?
        )`);
        params.push(numericOrder, plateTerm, likeTerm, likeTerm, likeTerm);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await sql.all(
        `
        ${baseOrderSelect}
        ${whereClause}
        ORDER BY
          CASE so.status
            WHEN 'IN_PROGRESS' THEN 0
            WHEN 'WAITING_PART' THEN 1
            WHEN 'READY' THEN 2
            WHEN 'QUOTE' THEN 3
            WHEN 'DELIVERED' THEN 4
            ELSE 5
          END ASC,
          so.opened_at DESC,
          so.order_number DESC
        `,
        params
      );

      return rows.map(mapOrderRow);
    },

    async create(order) {
      await sql.run(
        `
        INSERT INTO service_orders (
          id, order_number, customer_id, vehicle_id, entry_mileage_km, status,
          problem_description, internal_notes, due_date, discount_cents, total_cents,
          stock_deducted_at, opened_at, closed_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, NULL, ?)
        `,
        [
          order.id,
          order.orderNumber,
          order.customerId,
          order.vehicleId,
          order.entryMileageKm,
          order.status,
          order.problemDescription,
          order.internalNotes,
          order.dueDate,
          order.stockDeductedAt,
          order.openedAt,
          order.updatedAt
        ]
      );
      return this.findById(order.id);
    },

    async updateFields(orderId, fields) {
      await sql.run(
        `
        UPDATE service_orders
        SET entry_mileage_km = ?, problem_description = ?, internal_notes = ?,
            due_date = ?, discount_cents = ?, total_cents = ?, updated_at = ?
        WHERE id = ?
        `,
        [
          fields.entryMileageKm,
          fields.problemDescription,
          fields.internalNotes,
          fields.dueDate,
          fields.discountCents,
          fields.totalCents,
          fields.updatedAt,
          orderId
        ]
      );
      return this.findById(orderId);
    },

    async updateTotal(orderId, totalCents, updatedAt) {
      await sql.run(
        `
        UPDATE service_orders
        SET total_cents = ?, updated_at = ?
        WHERE id = ?
        `,
        [totalCents, updatedAt, orderId]
      );
      return this.findById(orderId);
    },

    async updateStatus(orderId, { status, stockDeductedAt, closedAt, internalNotes, updatedAt }) {
      await sql.run(
        `
        UPDATE service_orders
        SET status = ?, stock_deducted_at = ?, closed_at = ?, internal_notes = ?, updated_at = ?
        WHERE id = ?
        `,
        [status, stockDeductedAt, closedAt, internalNotes, updatedAt, orderId]
      );
      return this.findById(orderId);
    },

    async syncVehicleMileage(vehicleId, mileageKm, updatedAt) {
      if (mileageKm === null || mileageKm === undefined) {
        return;
      }
      await sql.run(
        `
        UPDATE vehicles
        SET last_mileage_km = ?, updated_at = ?
        WHERE id = ?
        `,
        [mileageKm, updatedAt, vehicleId]
      );
    },

    async listLaborItems(orderId) {
      const rows = await sql.all(
        `
        SELECT * FROM service_order_labor_items
        WHERE service_order_id = ?
        ORDER BY created_at ASC, id ASC
        `,
        [orderId]
      );
      return rows.map(mapLaborRow);
    },

    async addLaborItem(item) {
      await sql.run(
        `
        INSERT INTO service_order_labor_items (id, service_order_id, description, price_cents, created_at)
        VALUES (?, ?, ?, ?, ?)
        `,
        [item.id, item.serviceOrderId, item.description, item.priceCents, item.createdAt]
      );
      return item;
    },

    async findLaborItem(orderId, itemId) {
      const row = await sql.get(
        'SELECT * FROM service_order_labor_items WHERE id = ? AND service_order_id = ?',
        [itemId, orderId]
      );
      return row ? mapLaborRow(row) : null;
    },

    async deleteLaborItem(orderId, itemId) {
      await sql.run(
        'DELETE FROM service_order_labor_items WHERE id = ? AND service_order_id = ?',
        [itemId, orderId]
      );
    },

    async listPartItems(orderId) {
      const rows = await sql.all(
        `
        SELECT * FROM service_order_part_items
        WHERE service_order_id = ?
        ORDER BY created_at ASC, id ASC
        `,
        [orderId]
      );
      return rows.map(mapPartItemRow);
    },

    async addPartItem(item) {
      await sql.run(
        `
        INSERT INTO service_order_part_items (
          id, service_order_id, inventory_part_id, part_source, part_name_snapshot,
          quantity, unit_cost_cents, unit_price_cents, supplier_name_optional,
          stock_deducted, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          item.id,
          item.serviceOrderId,
          item.inventoryPartId,
          item.partSource,
          item.partNameSnapshot,
          item.quantity,
          item.unitCostCents,
          item.unitPriceCents,
          item.supplierNameOptional,
          sql.bool(item.stockDeducted),
          item.createdAt
        ]
      );
      return item;
    },

    async findPartItem(orderId, itemId) {
      const row = await sql.get(
        'SELECT * FROM service_order_part_items WHERE id = ? AND service_order_id = ?',
        [itemId, orderId]
      );
      return row ? mapPartItemRow(row) : null;
    },

    async setPartItemDeducted(itemId, deducted) {
      await sql.run(
        'UPDATE service_order_part_items SET stock_deducted = ? WHERE id = ?',
        [sql.bool(deducted), itemId]
      );
    },

    async deletePartItem(orderId, itemId) {
      await sql.run(
        'DELETE FROM service_order_part_items WHERE id = ? AND service_order_id = ?',
        [itemId, orderId]
      );
    },

    async getWorkshopSettings() {
      const row = await sql.get(
        'SELECT workshop_name, phone, address, last_manual_backup_at FROM workshop_settings WHERE id = 1'
      );
      if (!row) {
        return {
          workshopName: 'Oficina Mecânica',
          phone: '',
          address: '',
          lastManualBackupAt: null
        };
      }
      return {
        workshopName: row.workshop_name,
        phone: row.phone,
        address: row.address,
        lastManualBackupAt: row.last_manual_backup_at
      };
    }
  };
}