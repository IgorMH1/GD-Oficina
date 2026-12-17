import { createSqlExecutor } from '../executor-sql.js';

function mapVehicleRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    customerId: row.customer_id,
    plateNormalized: row.plate_normalized,
    plateDisplay: row.plate_display,
    brand: row.brand,
    model: row.model,
    year: row.year,
    color: row.color,
    engineInfo: row.engine_info,
    lastMileageKm: row.last_mileage_km,
    notes: row.notes,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.owner_name !== undefined ? { ownerName: row.owner_name } : {})
  };
}

export function createVehicleRepository(db) {
  const sql = createSqlExecutor(db);
  const partsAggExpr = sql.isPostgres
    ? "STRING_AGG(p.part_name_snapshot, ', ')"
    : "GROUP_CONCAT(p.part_name_snapshot, ', ')";

  return {
    async findById(id) {
      const row = await sql.get(
        `
        SELECT v.*, c.full_name AS owner_name
        FROM vehicles v
        INNER JOIN customers c ON c.id = v.customer_id
        WHERE v.id = ?
        `,
        [id]
      );
      return mapVehicleRow(row);
    },

    async findByPlateNormalized(plateNormalized) {
      if (!plateNormalized) {
        return null;
      }
      const row = await sql.get(
        `
        SELECT v.*, c.full_name AS owner_name
        FROM vehicles v
        INNER JOIN customers c ON c.id = v.customer_id
        WHERE v.plate_normalized = ?
        `,
        [plateNormalized]
      );
      return mapVehicleRow(row);
    },

    async list({ customerId = null, includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (customerId) {
        conditions.push('v.customer_id = ?');
        params.push(customerId);
      }

      if (!includeArchived) {
        conditions.push('v.is_archived = ?');
        params.push(sql.bool(false));
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await sql.all(
        `
        SELECT v.*, c.full_name AS owner_name
        FROM vehicles v
        INNER JOIN customers c ON c.id = v.customer_id
        ${whereClause}
        ORDER BY v.is_archived ASC, v.updated_at DESC
        `,
        params
      );

      return rows.map(mapVehicleRow);
    },

    async create(vehicle) {
      await sql.run(
        `
        INSERT INTO vehicles (
          id, customer_id, plate_normalized, plate_display, brand, model, year,
          color, engine_info, last_mileage_km, notes, search_text, is_archived,
          created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          vehicle.id,
          vehicle.customerId,
          vehicle.plateNormalized,
          vehicle.plateDisplay,
          vehicle.brand,
          vehicle.model,
          vehicle.year,
          vehicle.color,
          vehicle.engineInfo,
          vehicle.lastMileageKm,
          vehicle.notes,
          vehicle.searchText,
          sql.bool(false),
          vehicle.createdAt,
          vehicle.updatedAt
        ]
      );
      return this.findById(vehicle.id);
    },

    async update(vehicle) {
      await sql.run(
        `
        UPDATE vehicles
        SET plate_normalized = ?, plate_display = ?, brand = ?, model = ?, year = ?,
            color = ?, engine_info = ?, last_mileage_km = ?, notes = ?, search_text = ?, updated_at = ?
        WHERE id = ?
        `,
        [
          vehicle.plateNormalized,
          vehicle.plateDisplay,
          vehicle.brand,
          vehicle.model,
          vehicle.year,
          vehicle.color,
          vehicle.engineInfo,
          vehicle.lastMileageKm,
          vehicle.notes,
          vehicle.searchText,
          vehicle.updatedAt,
          vehicle.id
        ]
      );
      return this.findById(vehicle.id);
    },

    async transferOwner(id, newCustomerId, updatedNotes, updatedAt) {
      await sql.run(
        `
        UPDATE vehicles
        SET customer_id = ?, notes = ?, updated_at = ?
        WHERE id = ?
        `,
        [newCustomerId, updatedNotes, updatedAt, id]
      );
      return this.findById(id);
    },

    async setArchived(id, archived, updatedAt) {
      await sql.run(
        `
        UPDATE vehicles
        SET is_archived = ?, updated_at = ?
        WHERE id = ?
        `,
        [sql.bool(archived), updatedAt, id]
      );
      return this.findById(id);
    },

    async hasLinkedServiceOrders(id) {
      const row = await sql.get(
        'SELECT COUNT(*) AS total FROM service_orders WHERE vehicle_id = ?',
        [id]
      );
      return Number(row.total) > 0;
    },

    async deletePermanently(id) {
      await sql.run('DELETE FROM vehicles WHERE id = ?', [id]);
    },

    async findHistoryOrders(vehicleId) {
      const rows = await sql.all(
        `
        SELECT
          so.id,
          so.order_number,
          so.customer_id,
          c.full_name AS order_customer_name,
          so.opened_at,
          so.closed_at,
          so.entry_mileage_km,
          so.status,
          so.problem_description,
          so.total_cents,
          COALESCE(
            (SELECT ${partsAggExpr}
             FROM service_order_part_items p
             WHERE p.service_order_id = so.id),
            ''
          ) AS part_names_summary
        FROM service_orders so
        INNER JOIN customers c ON c.id = so.customer_id
        WHERE so.vehicle_id = ?
        ORDER BY so.opened_at DESC, so.order_number DESC
        `,
        [vehicleId]
      );

      return rows.map((row) => ({
        id: row.id,
        orderNumber: Number(row.order_number),
        customerId: row.customer_id,
        customerNameAtTime: row.order_customer_name,
        openedAt: row.opened_at,
        closedAt: row.closed_at,
        entryMileageKm: row.entry_mileage_km,
        status: row.status,
        problemDescription: row.problem_description,
        totalCents: Number(row.total_cents),
        partNamesSummary: row.part_names_summary
      }));
    }
  };
}