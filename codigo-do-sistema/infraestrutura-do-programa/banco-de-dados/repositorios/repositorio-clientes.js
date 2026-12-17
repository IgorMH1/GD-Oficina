import { createSqlExecutor } from '../executor-sql.js';

function mapCustomerRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    fullName: row.full_name,
    nickname: row.nickname,
    phone: row.phone,
    notes: row.notes,
    isArchived: Boolean(row.is_archived),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.vehicle_count !== undefined ? { vehicleCount: Number(row.vehicle_count) } : {})
  };
}

export function createCustomerRepository(db) {
  const sql = createSqlExecutor(db);

  return {
    async findById(id) {
      const row = await sql.get(
        `
        SELECT c.*,
               (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = ?) AS vehicle_count
        FROM customers c
        WHERE c.id = ?
        `,
        [sql.bool(false), id]
      );
      return mapCustomerRow(row);
    },

    async list({ searchTerm = '', includeArchived = false } = {}) {
      const conditions = [];
      const params = [sql.bool(false)];

      if (!includeArchived) {
        conditions.push('c.is_archived = ?');
        params.push(sql.bool(false));
      }

      if (searchTerm) {
        conditions.push(`(
          c.search_text LIKE ?
          OR EXISTS (
            SELECT 1 FROM vehicles v
            WHERE v.customer_id = c.id
              AND (v.search_text LIKE ? OR v.plate_normalized LIKE ?)
          )
        )`);
        const likeTerm = `%${searchTerm}%`;
        const plateTerm = `%${searchTerm.replace(/[^a-z0-9]/g, '').toUpperCase()}%`;
        params.push(likeTerm, likeTerm, plateTerm);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = await sql.all(
        `
        SELECT c.*,
               (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = ?) AS vehicle_count
        FROM customers c
        ${whereClause}
        ORDER BY c.is_archived ASC, LOWER(c.full_name) ASC
        `,
        params
      );

      return rows.map(mapCustomerRow);
    },

    async create(customer) {
      await sql.run(
        `
        INSERT INTO customers (id, full_name, nickname, phone, notes, search_text, is_archived, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          customer.id,
          customer.fullName,
          customer.nickname,
          customer.phone,
          customer.notes,
          customer.searchText,
          sql.bool(false),
          customer.createdAt,
          customer.updatedAt
        ]
      );
      return this.findById(customer.id);
    },

    async update(customer) {
      await sql.run(
        `
        UPDATE customers
        SET full_name = ?, nickname = ?, phone = ?, notes = ?, search_text = ?, updated_at = ?
        WHERE id = ?
        `,
        [
          customer.fullName,
          customer.nickname,
          customer.phone,
          customer.notes,
          customer.searchText,
          customer.updatedAt,
          customer.id
        ]
      );
      return this.findById(customer.id);
    },

    async setArchived(id, archived, updatedAt) {
      await sql.run(
        `
        UPDATE customers
        SET is_archived = ?, updated_at = ?
        WHERE id = ?
        `,
        [sql.bool(archived), updatedAt, id]
      );
      return this.findById(id);
    },

    async hasLinkedServiceOrders(id) {
      const row = await sql.get(
        `
        SELECT COUNT(*) AS total
        FROM service_orders
        WHERE customer_id = ?
           OR vehicle_id IN (SELECT id FROM vehicles WHERE customer_id = ?)
        `,
        [id, id]
      );
      return Number(row.total) > 0;
    },

    async hasLinkedVehicles(id) {
      const row = await sql.get(
        'SELECT COUNT(*) AS total FROM vehicles WHERE customer_id = ?',
        [id]
      );
      return Number(row.total) > 0;
    },

    async deletePermanently(id) {
      await sql.run('DELETE FROM customers WHERE id = ?', [id]);
    }
  };
}