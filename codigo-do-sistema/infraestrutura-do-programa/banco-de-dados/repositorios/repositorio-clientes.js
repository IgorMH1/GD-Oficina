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
    isArchived: row.is_archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.vehicle_count !== undefined ? { vehicleCount: Number(row.vehicle_count) } : {})
  };
}

export function createCustomerRepository(db) {
  const selectByIdStmt = db.prepare(`
    SELECT c.*,
           (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = 0) AS vehicle_count
    FROM customers c
    WHERE c.id = ?
  `);

  const insertStmt = db.prepare(`
    INSERT INTO customers (id, full_name, nickname, phone, notes, search_text, is_archived, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  const updateStmt = db.prepare(`
    UPDATE customers
    SET full_name = ?, nickname = ?, phone = ?, notes = ?, search_text = ?, updated_at = ?
    WHERE id = ?
  `);

  const setArchivedStmt = db.prepare(`
    UPDATE customers
    SET is_archived = ?, updated_at = ?
    WHERE id = ?
  `);

  const countOrdersStmt = db.prepare(`
    SELECT COUNT(*) AS total
    FROM service_orders
    WHERE customer_id = ?
       OR vehicle_id IN (SELECT id FROM vehicles WHERE customer_id = ?)
  `);

  const countVehiclesStmt = db.prepare(`
    SELECT COUNT(*) AS total FROM vehicles WHERE customer_id = ?
  `);

  const deleteStmt = db.prepare('DELETE FROM customers WHERE id = ?');

  return {
    findById(id) {
      return mapCustomerRow(selectByIdStmt.get(id));
    },

    list({ searchTerm = '', includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (!includeArchived) {
        conditions.push('c.is_archived = 0');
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
      const rows = db
        .prepare(`
          SELECT c.*,
                 (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = 0) AS vehicle_count
          FROM customers c
          ${whereClause}
          ORDER BY c.is_archived ASC, c.full_name COLLATE NOCASE ASC
        `)
        .all(...params);

      return rows.map(mapCustomerRow);
    },

    create(customer) {
      insertStmt.run(
        customer.id,
        customer.fullName,
        customer.nickname,
        customer.phone,
        customer.notes,
        customer.searchText,
        customer.createdAt,
        customer.updatedAt
      );
      return this.findById(customer.id);
    },

    update(customer) {
      updateStmt.run(
        customer.fullName,
        customer.nickname,
        customer.phone,
        customer.notes,
        customer.searchText,
        customer.updatedAt,
        customer.id
      );
      return this.findById(customer.id);
    },

    setArchived(id, archived, updatedAt) {
      setArchivedStmt.run(archived ? 1 : 0, updatedAt, id);
      return this.findById(id);
    },

    hasLinkedServiceOrders(id) {
      const row = countOrdersStmt.get(id, id);
      return Number(row.total) > 0;
    },

    hasLinkedVehicles(id) {
      const row = countVehiclesStmt.get(id);
      return Number(row.total) > 0;
    },

    deletePermanently(id) {
      deleteStmt.run(id);
    }
  };
}