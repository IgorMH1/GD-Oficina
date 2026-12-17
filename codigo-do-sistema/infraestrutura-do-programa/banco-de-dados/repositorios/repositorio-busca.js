import { createSqlExecutor } from '../executor-sql.js';

const MAX_RESULTS_PER_GROUP = 15;

export function createSearchRepository(db) {
  const sql = createSqlExecutor(db);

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
    async searchAll({ normalizedText, alphanumericPlate }) {
      const likeText = `%${normalizedText}%`;
      const likePlate = alphanumericPlate ? `%${alphanumericPlate}%` : likeText;
      const notArchived = sql.bool(false);

      const vehicleMap = new Map();
      if (alphanumericPlate && alphanumericPlate.length >= 3) {
        const prefixRows = await sql.all(
          `
          SELECT v.id, v.customer_id, v.plate_display, v.brand, v.model, v.year, v.last_mileage_km,
                 c.full_name AS owner_name, c.phone AS owner_phone
          FROM vehicles v
          INNER JOIN customers c ON c.id = v.customer_id
          WHERE v.is_archived = ?
            AND v.plate_normalized LIKE ?
          ORDER BY v.plate_normalized ASC
          LIMIT ?
          `,
          [notArchived, `${alphanumericPlate}%`, MAX_RESULTS_PER_GROUP]
        );
        for (const row of prefixRows) {
          vehicleMap.set(row.id, mapVehicleSummary(row));
        }
      }

      if (vehicleMap.size < MAX_RESULTS_PER_GROUP) {
        const broadRows = await sql.all(
          `
          SELECT v.id, v.customer_id, v.plate_display, v.brand, v.model, v.year, v.last_mileage_km,
                 c.full_name AS owner_name, c.phone AS owner_phone
          FROM vehicles v
          INNER JOIN customers c ON c.id = v.customer_id
          WHERE v.is_archived = ?
            AND (
              v.search_text LIKE ?
              OR (v.plate_normalized IS NOT NULL AND v.plate_normalized LIKE ?)
              OR c.search_text LIKE ?
            )
          ORDER BY v.updated_at DESC
          LIMIT ?
          `,
          [notArchived, likeText, likePlate, likeText, MAX_RESULTS_PER_GROUP]
        );
        for (const row of broadRows) {
          if (!vehicleMap.has(row.id) && vehicleMap.size < MAX_RESULTS_PER_GROUP) {
            vehicleMap.set(row.id, mapVehicleSummary(row));
          }
        }
      }

      const customerRows = await sql.all(
        `
        SELECT c.id, c.full_name, c.nickname, c.phone,
               (SELECT COUNT(*) FROM vehicles v WHERE v.customer_id = c.id AND v.is_archived = ?) AS vehicle_count
        FROM customers c
        WHERE c.is_archived = ?
          AND c.search_text LIKE ?
        ORDER BY LOWER(c.full_name) ASC
        LIMIT ?
        `,
        [notArchived, notArchived, likeText, MAX_RESULTS_PER_GROUP]
      );

      const customers = customerRows.map((row) => ({
        id: row.id,
        fullName: row.full_name,
        nickname: row.nickname,
        phone: row.phone,
        vehicleCount: Number(row.vehicle_count)
      }));

      const numericOrderQuery = /^[0-9]+$/.test(normalizedText) ? Number(normalizedText) : null;
      const orderRows =
        numericOrderQuery !== null
          ? await sql.all(
              `
              SELECT so.id, so.order_number, so.status, so.opened_at, so.total_cents, so.problem_description,
                     v.id AS vehicle_id, v.plate_display, v.model, c.full_name AS customer_name
              FROM service_orders so
              INNER JOIN vehicles v ON v.id = so.vehicle_id
              INNER JOIN customers c ON c.id = so.customer_id
              WHERE so.order_number = ?
              LIMIT ?
              `,
              [numericOrderQuery, MAX_RESULTS_PER_GROUP]
            )
          : await sql.all(
              `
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
              `,
              [likePlate, likeText, likeText, MAX_RESULTS_PER_GROUP]
            );

      return {
        vehicles: Array.from(vehicleMap.values()),
        customers,
        orders: orderRows.map(mapOrderSummary)
      };
    }
  };
}