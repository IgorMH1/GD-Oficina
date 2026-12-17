const MAX_RESULTS_PER_GROUP = 15;

export function createSearchRepository(db) {
  const searchVehiclesByPlatePrefixStmt = db.prepare(`
    SELECT v.id, v.customer_id, v.plate_display, v.brand, v.model, v.year, v.last_mileage_km,
           c.full_name AS owner_name, c.phone AS owner_phone
    FROM vehicles v
    INNER JOIN customers c ON c.id = v.customer_id
    WHERE v.is_archived = 0
      AND v.plate_normalized LIKE ?
    ORDER BY v.plate_normalized ASC
    LIMIT ?
  `);

  const searchVehiclesBroadStmt = db.prepare(`
    SELECT v.id, v.customer_id, v.plate_display, v.brand, v.model, v.year, v.last_mileage_km,
           c.full_name AS owner_name, c.phone AS owner_phone
    FROM vehicles v
    INNER JOIN customers c ON c.id = v.customer_id
    WHERE v.is_archived = 0
      AND (
        v.search_text LIKE ?
        OR (v.plate_normalized IS NOT NULL AND v.plate_normalized LIKE ?)
        OR c.search_text LIKE ?
      )
    ORDER BY v.updated_at DESC
    LIMIT ?
  `);

  const searchCustomersStmt = db.prepare(`
    SELECT c.id, c.full_name, c.nickname, c.phone,
           (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = 0) AS vehicle_count
    FROM customers c
    WHERE c.is_archived = 0
      AND c.search_text LIKE ?
    ORDER BY c.full_name COLLATE NOCASE ASC
    LIMIT ?
  `);

  const searchOrdersByNumberStmt = db.prepare(`
    SELECT so.id, so.order_number, so.status, so.opened_at, so.total_cents, so.problem_description,
           v.id AS vehicle_id, v.plate_display, v.model, c.full_name AS customer_name
    FROM service_orders so
    INNER JOIN vehicles v ON v.id = so.vehicle_id
    INNER JOIN customers c ON c.id = so.customer_id
    WHERE so.order_number = ?
    LIMIT ?
  `);

  const searchOrdersByVehicleOrCustomerStmt = db.prepare(`
    SELECT so.id, so.order_number, so.status, so.opened_at, so.total_cents, so.problem_description,
           v.id AS vehicle_id, v.plate_display, v.model, c.full_name AS customer_name
    FROM service_orders so
    INNER JOIN vehicles v ON v.id = so.vehicle_id
    INNER JOIN customers c ON c.id = so.customer_id
    WHERE (v.plate_normalized IS NOT NULL AND v.plate_normalized LIKE ?)
       OR v.search_text LIKE ?
       OR c.search_text LIKE ?
    ORDER BY so.opened_at DESC
    LIMIT ?
  `);

  function mapVehicleSummary(row) {
    return {
      id: row.id,
      customerId: row.customer_id,
      plateDisplay: row.plate_display,
      brand: row.brand,
      model: row.model,
      year: row.year,
      lastMileageKm: row.last_mileage_km,
      ownerName: row.owner_name,
      ownerPhone: row.owner_phone
    };
  }

  function mapOrderSummary(row) {
    return {
      id: row.id,
      orderNumber: Number(row.order_number),
      status: row.status,
      openedAt: row.opened_at,
      totalCents: Number(row.total_cents),
      problemDescription: row.problem_description,
      vehicleId: row.vehicle_id,
      plateDisplay: row.plate_display,
      model: row.model,
      customerName: row.customer_name
    };
  }

  return {
    searchAll({ normalizedText, alphanumericPlate }) {
      const likeText = `%${normalizedText}%`;
      const likePlate = alphanumericPlate ? `%${alphanumericPlate}%` : likeText;

      // Fast indexed prefix lookup for plates first, supplemented by broader text lookup
      const vehicleMap = new Map();
      if (alphanumericPlate && alphanumericPlate.length >= 3) {
        for (const row of searchVehiclesByPlatePrefixStmt.all(`${alphanumericPlate}%`, MAX_RESULTS_PER_GROUP)) {
          vehicleMap.set(row.id, mapVehicleSummary(row));
        }
      }

      if (vehicleMap.size < MAX_RESULTS_PER_GROUP) {
        const broadRows = searchVehiclesBroadStmt.all(likeText, likePlate, likeText, MAX_RESULTS_PER_GROUP);
        for (const row of broadRows) {
          if (!vehicleMap.has(row.id) && vehicleMap.size < MAX_RESULTS_PER_GROUP) {
            vehicleMap.set(row.id, mapVehicleSummary(row));
          }
        }
      }

      const customers = searchCustomersStmt.all(likeText, MAX_RESULTS_PER_GROUP).map((row) => ({
        id: row.id,
        fullName: row.full_name,
        nickname: row.nickname,
        phone: row.phone,
        vehicleCount: Number(row.vehicle_count)
      }));

      const numericOrderQuery = /^[0-9]+$/.test(normalizedText) ? Number(normalizedText) : null;
      const orderRows =
        numericOrderQuery !== null
          ? searchOrdersByNumberStmt.all(numericOrderQuery, MAX_RESULTS_PER_GROUP)
          : searchOrdersByVehicleOrCustomerStmt.all(likePlate, likeText, likeText, MAX_RESULTS_PER_GROUP);

      return {
        vehicles: Array.from(vehicleMap.values()),
        customers,
        orders: orderRows.map(mapOrderSummary)
      };
    }
  };
}