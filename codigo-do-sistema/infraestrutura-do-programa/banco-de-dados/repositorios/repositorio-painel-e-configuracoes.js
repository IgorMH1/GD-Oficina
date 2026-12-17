import { classifyStockAlert } from '../../../regras-da-oficina/validadores/validador-fornecedor-estoque.js';

export function createDashboardAndSettingsRepository(db) {
  const selectSettingsStmt = db.prepare(`
    SELECT workshop_name, phone, address, updated_at
    FROM workshop_settings
    WHERE id = 1
  `);

  const updateSettingsStmt = db.prepare(`
    UPDATE workshop_settings
    SET workshop_name = ?, phone = ?, address = ?, updated_at = ?
    WHERE id = 1
  `);

  const selectActiveOrdersStmt = db.prepare(`
    SELECT
      so.id,
      so.order_number,
      so.status,
      so.due_date,
      so.opened_at,
      so.total_cents,
      so.problem_description,
      c.id AS customer_id,
      c.full_name AS customer_name,
      v.id AS vehicle_id,
      v.plate_display,
      v.brand,
      v.model
    FROM service_orders so
    INNER JOIN customers c ON c.id = so.customer_id
    INNER JOIN vehicles v ON v.id = so.vehicle_id
    WHERE so.status IN ('IN_PROGRESS', 'WAITING_PART', 'READY', 'QUOTE')
    ORDER BY
      CASE WHEN so.due_date IS NULL THEN 1 ELSE 0 END ASC,
      so.due_date ASC,
      so.opened_at DESC
  `);

  const selectLowStockPartsStmt = db.prepare(`
    SELECT
      p.id,
      p.name,
      p.quantity_on_hand,
      p.min_quantity,
      s.company_name AS supplier_name,
      s.phone_primary AS supplier_phone
    FROM inventory_parts p
    LEFT JOIN suppliers s ON s.id = p.preferred_supplier_id
    WHERE p.is_archived = 0
      AND p.quantity_on_hand <= p.min_quantity
    ORDER BY
      CASE WHEN p.quantity_on_hand = 0 THEN 0 ELSE 1 END ASC,
      p.name COLLATE NOCASE ASC
  `);

  const countRecordsStmt = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM customers) AS customers_count,
      (SELECT COUNT(*) FROM vehicles) AS vehicles_count,
      (SELECT COUNT(*) FROM service_orders) AS orders_count,
      (SELECT COUNT(*) FROM inventory_parts) AS parts_count,
      (SELECT COUNT(*) FROM suppliers) AS suppliers_count
  `);

  return {
    getSettings() {
      const row = selectSettingsStmt.get();
      if (!row) {
        return {
          workshopName: 'Oficina Mecânica',
          phone: '',
          address: '',
          updatedAt: null
        };
      }

      return {
        workshopName: row.workshop_name,
        phone: row.phone,
        address: row.address,
        updatedAt: row.updated_at
      };
    },

    updateSettings({ workshopName, phone, address, updatedAt }) {
      updateSettingsStmt.run(workshopName, phone, address, updatedAt);
      return this.getSettings();
    },

    listActiveOrders(todayIso) {
      return selectActiveOrdersStmt.all().map((row) => ({
        id: row.id,
        orderNumber: Number(row.order_number),
        status: row.status,
        dueDate: row.due_date,
        isOverdue: Boolean(row.due_date && row.due_date < todayIso),
        openedAt: row.opened_at,
        totalCents: Number(row.total_cents),
        problemDescription: row.problem_description,
        customerId: row.customer_id,
        customerName: row.customer_name,
        vehicleId: row.vehicle_id,
        plateDisplay: row.plate_display || '',
        brand: row.brand || '',
        model: row.model || ''
      }));
    },

    listLowStockParts() {
      return selectLowStockPartsStmt.all().map((row) => {
        const quantityOnHand = Number(row.quantity_on_hand);
        const minQuantity = Number(row.min_quantity);
        return {
          id: row.id,
          name: row.name,
          quantityOnHand,
          minQuantity,
          stockAlert: classifyStockAlert(quantityOnHand, minQuantity),
          supplierName: row.supplier_name || '',
          supplierPhone: row.supplier_phone || ''
        };
      });
    },

    getDatabaseStats() {
      const row = countRecordsStmt.get();
      const stats = {
        customers: Number(row.customers_count),
        vehicles: Number(row.vehicles_count),
        serviceOrders: Number(row.orders_count),
        inventoryParts: Number(row.parts_count),
        suppliers: Number(row.suppliers_count)
      };

      return {
        ...stats,
        hasWorkshopData:
          stats.customers +
            stats.vehicles +
            stats.serviceOrders +
            stats.inventoryParts +
            stats.suppliers >
          0
      };
    }
  };
}