-- V2__estoque-categorias-e-especialidades.sql
-- Evolução retrocompatível V1.2: categoria no estoque e especialidades personalizadas de fornecedores

ALTER TABLE inventory_parts
  ADD COLUMN category TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_inventory_category
  ON inventory_parts(is_archived, category, name);

CREATE TABLE IF NOT EXISTS supplier_specialties (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_normalized  TEXT NOT NULL UNIQUE,
  is_default       INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  created_at       TEXT NOT NULL
);

INSERT OR IGNORE INTO supplier_specialties (id, name, name_normalized, is_default, created_at)
VALUES
  ('spec-default-motor', 'Motor', 'motor', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-freios', 'Freios', 'freios', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-suspensao', 'Suspensão', 'suspensao', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-oleos-filtros', 'Óleos e Filtros', 'oleos e filtros', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-eletrica', 'Elétrica', 'eletrica', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-retifica', 'Retífica', 'retifica', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-pecas-originais', 'Peças Originais', 'pecas originais', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('spec-default-geral', 'Geral', 'geral', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));