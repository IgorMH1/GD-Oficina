CREATE TABLE IF NOT EXISTS schema_migrations (
  version     INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  applied_at  TEXT NOT NULL
);

CREATE TABLE workshop_settings (
  id                     INTEGER PRIMARY KEY CHECK (id = 1),
  workshop_name          TEXT NOT NULL DEFAULT 'Oficina Mecânica',
  phone                  TEXT NOT NULL DEFAULT '',
  address                TEXT NOT NULL DEFAULT '',
  last_manual_backup_at  TEXT,
  updated_at             TEXT NOT NULL
);

CREATE TABLE customers (
  id           TEXT PRIMARY KEY,
  full_name    TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
  nickname     TEXT NOT NULL DEFAULT '',
  phone        TEXT NOT NULL DEFAULT '',
  notes        TEXT NOT NULL DEFAULT '',
  search_text  TEXT NOT NULL,
  is_archived  INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE vehicles (
  id                TEXT PRIMARY KEY,
  customer_id       TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  plate_normalized  TEXT,
  plate_display     TEXT NOT NULL DEFAULT '',
  brand             TEXT NOT NULL DEFAULT '',
  model             TEXT NOT NULL DEFAULT '',
  year              INTEGER CHECK (year IS NULL OR (year >= 1900 AND year <= 2100)),
  color             TEXT NOT NULL DEFAULT '',
  engine_info       TEXT NOT NULL DEFAULT '',
  last_mileage_km   INTEGER CHECK (last_mileage_km IS NULL OR last_mileage_km >= 0),
  notes             TEXT NOT NULL DEFAULT '',
  search_text       TEXT NOT NULL,
  is_archived       INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL,
  CHECK (plate_normalized IS NOT NULL OR length(trim(model)) > 0)
);

CREATE TABLE suppliers (
  id               TEXT PRIMARY KEY,
  company_name     TEXT NOT NULL CHECK (length(trim(company_name)) > 0),
  contact_name     TEXT NOT NULL DEFAULT '',
  phone_primary    TEXT NOT NULL DEFAULT '',
  phone_secondary  TEXT NOT NULL DEFAULT '',
  address          TEXT NOT NULL DEFAULT '',
  specialties_json TEXT NOT NULL DEFAULT '[]',
  notes            TEXT NOT NULL DEFAULT '',
  search_text      TEXT NOT NULL,
  is_archived      INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL
);

CREATE TABLE inventory_parts (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL CHECK (length(trim(name)) > 0),
  part_code             TEXT NOT NULL DEFAULT '',
  vehicle_application   TEXT NOT NULL DEFAULT '',
  shelf_location        TEXT NOT NULL DEFAULT '',
  quantity_on_hand      INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  min_quantity          INTEGER NOT NULL DEFAULT 1 CHECK (min_quantity >= 0),
  cost_price_cents      INTEGER NOT NULL DEFAULT 0 CHECK (cost_price_cents >= 0),
  sale_price_cents      INTEGER NOT NULL DEFAULT 0 CHECK (sale_price_cents >= 0),
  preferred_supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  search_text           TEXT NOT NULL,
  is_archived           INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  created_at            TEXT NOT NULL,
  updated_at            TEXT NOT NULL
);

CREATE TABLE service_orders (
  id                   TEXT PRIMARY KEY,
  order_number         INTEGER NOT NULL UNIQUE,
  customer_id          TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  vehicle_id           TEXT NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
  entry_mileage_km     INTEGER CHECK (entry_mileage_km IS NULL OR entry_mileage_km >= 0),
  status               TEXT NOT NULL CHECK (
                         status IN ('QUOTE','WAITING_PART','IN_PROGRESS','READY','DELIVERED','CANCELLED')
                       ),
  problem_description  TEXT NOT NULL DEFAULT '',
  internal_notes       TEXT NOT NULL DEFAULT '',
  due_date             TEXT,
  discount_cents       INTEGER NOT NULL DEFAULT 0 CHECK (discount_cents >= 0),
  total_cents          INTEGER NOT NULL DEFAULT 0 CHECK (total_cents >= 0),
  stock_deducted_at    TEXT,
  opened_at            TEXT NOT NULL,
  closed_at            TEXT,
  updated_at           TEXT NOT NULL
);

CREATE TABLE service_order_labor_items (
  id                TEXT PRIMARY KEY,
  service_order_id  TEXT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  description       TEXT NOT NULL CHECK (length(trim(description)) > 0),
  price_cents       INTEGER NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
  created_at        TEXT NOT NULL
);

CREATE TABLE service_order_part_items (
  id                      TEXT PRIMARY KEY,
  service_order_id        TEXT NOT NULL REFERENCES service_orders(id) ON DELETE CASCADE,
  inventory_part_id       TEXT REFERENCES inventory_parts(id) ON DELETE RESTRICT,
  part_source             TEXT NOT NULL CHECK (part_source IN ('STOCK', 'ON_DEMAND')),
  part_name_snapshot      TEXT NOT NULL CHECK (length(trim(part_name_snapshot)) > 0),
  quantity                INTEGER NOT NULL CHECK (quantity > 0),
  unit_cost_cents         INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost_cents >= 0),
  unit_price_cents        INTEGER NOT NULL DEFAULT 0 CHECK (unit_price_cents >= 0),
  supplier_name_optional  TEXT NOT NULL DEFAULT '',
  stock_deducted          INTEGER NOT NULL DEFAULT 0 CHECK (stock_deducted IN (0, 1)),
  created_at              TEXT NOT NULL,
  CHECK (
    (part_source = 'STOCK' AND inventory_part_id IS NOT NULL) OR
    (part_source = 'ON_DEMAND' AND inventory_part_id IS NULL)
  )
);

CREATE TABLE inventory_movements (
  id                 TEXT PRIMARY KEY,
  inventory_part_id  TEXT NOT NULL REFERENCES inventory_parts(id) ON DELETE RESTRICT,
  service_order_id   TEXT REFERENCES service_orders(id) ON DELETE SET NULL,
  movement_type      TEXT NOT NULL CHECK (
                       movement_type IN ('IN_PURCHASE','OUT_OS','IN_OS_RETURN','MANUAL_ADJUST')
                     ),
  quantity_delta     INTEGER NOT NULL,
  reason             TEXT NOT NULL DEFAULT '',
  created_at         TEXT NOT NULL
);

CREATE UNIQUE INDEX idx_vehicles_plate_unique
  ON vehicles(plate_normalized)
  WHERE plate_normalized IS NOT NULL;

CREATE INDEX idx_customers_search     ON customers(is_archived, search_text);
CREATE INDEX idx_vehicles_customer    ON vehicles(customer_id, is_archived);
CREATE INDEX idx_vehicles_search      ON vehicles(is_archived, search_text);
CREATE INDEX idx_orders_active        ON service_orders(status, due_date);
CREATE INDEX idx_orders_vehicle_hist  ON service_orders(vehicle_id, opened_at DESC);
CREATE INDEX idx_orders_customer      ON service_orders(customer_id, opened_at DESC);
CREATE INDEX idx_labor_order          ON service_order_labor_items(service_order_id);
CREATE INDEX idx_parts_order          ON service_order_part_items(service_order_id);
CREATE INDEX idx_inventory_low_stock  ON inventory_parts(is_archived, quantity_on_hand, min_quantity);
CREATE INDEX idx_inventory_search     ON inventory_parts(is_archived, search_text);
CREATE INDEX idx_movements_part       ON inventory_movements(inventory_part_id, created_at DESC);
CREATE INDEX idx_suppliers_search     ON suppliers(is_archived, search_text);

INSERT OR IGNORE INTO workshop_settings (id, workshop_name, phone, address, updated_at)
VALUES (1, 'Oficina Mecânica', '', '', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));