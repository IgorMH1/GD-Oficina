import { buildSearchText } from '../../../regras-da-oficina/utilitarios/normalizador-de-busca.js';

function parseSpecialties(jsonText) {
  try {
    const parsed = JSON.parse(jsonText || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapSupplierRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    companyName: row.company_name,
    contactName: row.contact_name,
    phonePrimary: row.phone_primary,
    phoneSecondary: row.phone_secondary,
    address: row.address,
    specialties: parseSpecialties(row.specialties_json),
    notes: row.notes,
    isArchived: row.is_archived === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapSpecialtyRow(row, linkedSupplierCount = 0) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    nameNormalized: row.name_normalized,
    isDefault: row.is_default === 1,
    linkedSupplierCount,
    createdAt: row.created_at
  };
}

export function createSupplierRepository(db) {
  const selectByIdStmt = db.prepare('SELECT * FROM suppliers WHERE id = ?');

  const insertStmt = db.prepare(`
    INSERT INTO suppliers (
      id, company_name, contact_name, phone_primary, phone_secondary,
      address, specialties_json, notes, search_text, is_archived, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);

  const updateStmt = db.prepare(`
    UPDATE suppliers
    SET company_name = ?, contact_name = ?, phone_primary = ?, phone_secondary = ?,
        address = ?, specialties_json = ?, notes = ?, search_text = ?, updated_at = ?
    WHERE id = ?
  `);

  const setArchivedStmt = db.prepare(`
    UPDATE suppliers
    SET is_archived = ?, updated_at = ?
    WHERE id = ?
  `);

  const listAllSuppliersStmt = db.prepare('SELECT * FROM suppliers');

  const listSpecialtiesStmt = db.prepare(`
    SELECT * FROM supplier_specialties
    ORDER BY name COLLATE NOCASE ASC
  `);

  const findSpecialtyByIdStmt = db.prepare('SELECT * FROM supplier_specialties WHERE id = ?');

  const findSpecialtyByNormalizedStmt = db.prepare(
    'SELECT * FROM supplier_specialties WHERE name_normalized = ?'
  );

  const insertSpecialtyStmt = db.prepare(`
    INSERT INTO supplier_specialties (id, name, name_normalized, is_default, created_at)
    VALUES (?, ?, ?, 0, ?)
  `);

  const updateSpecialtyStmt = db.prepare(`
    UPDATE supplier_specialties
    SET name = ?, name_normalized = ?
    WHERE id = ?
  `);

  const deleteSpecialtyStmt = db.prepare('DELETE FROM supplier_specialties WHERE id = ?');

  return {
    findById(id) {
      return mapSupplierRow(selectByIdStmt.get(id));
    },

    list({ searchTerm = '', specialty = '', includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (!includeArchived) {
        conditions.push('is_archived = 0');
      }

      if (searchTerm) {
        conditions.push('search_text LIKE ?');
        params.push(`%${searchTerm}%`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db
        .prepare(`
          SELECT * FROM suppliers
          ${whereClause}
          ORDER BY is_archived ASC, company_name COLLATE NOCASE ASC
        `)
        .all(...params)
        .map(mapSupplierRow);

      if (!specialty) {
        return rows;
      }

      const targetNormalized = buildSearchText(specialty);
      return rows.filter((supplier) =>
        supplier.specialties.some((item) => buildSearchText(item) === targetNormalized)
      );
    },

    create(supplier) {
      insertStmt.run(
        supplier.id,
        supplier.companyName,
        supplier.contactName,
        supplier.phonePrimary,
        supplier.phoneSecondary,
        supplier.address,
        supplier.specialtiesJson,
        supplier.notes,
        supplier.searchText,
        supplier.createdAt,
        supplier.updatedAt
      );
      return this.findById(supplier.id);
    },

    update(supplier) {
      updateStmt.run(
        supplier.companyName,
        supplier.contactName,
        supplier.phonePrimary,
        supplier.phoneSecondary,
        supplier.address,
        supplier.specialtiesJson,
        supplier.notes,
        supplier.searchText,
        supplier.updatedAt,
        supplier.id
      );
      return this.findById(supplier.id);
    },

    setArchived(id, archived, updatedAt) {
      setArchivedStmt.run(archived ? 1 : 0, updatedAt, id);
      return this.findById(id);
    },

    listSpecialties() {
      const allSuppliers = listAllSuppliersStmt.all().map(mapSupplierRow);
      const usageCountByNormalized = new Map();

      for (const supplier of allSuppliers) {
        const uniquePerSupplier = new Set(supplier.specialties.map((tag) => buildSearchText(tag)));
        for (const normalizedTag of uniquePerSupplier) {
          usageCountByNormalized.set(
            normalizedTag,
            (usageCountByNormalized.get(normalizedTag) || 0) + 1
          );
        }
      }

      return listSpecialtiesStmt
        .all()
        .map((row) => mapSpecialtyRow(row, usageCountByNormalized.get(row.name_normalized) || 0));
    },

    findSpecialtyById(id) {
      return mapSpecialtyRow(findSpecialtyByIdStmt.get(id));
    },

    findSpecialtyByNormalizedName(nameNormalized) {
      return mapSpecialtyRow(findSpecialtyByNormalizedStmt.get(nameNormalized));
    },

    createSpecialty({ id, name, nameNormalized, createdAt }) {
      insertSpecialtyStmt.run(id, name, nameNormalized, createdAt);
      return this.findSpecialtyById(id);
    },

    renameSpecialty(id, { name, nameNormalized }) {
      updateSpecialtyStmt.run(name, nameNormalized, id);
      return this.findSpecialtyById(id);
    },

    deleteSpecialty(id) {
      deleteSpecialtyStmt.run(id);
    },

    propagateSpecialtyRename(oldNameNormalized, newName, updatedAt) {
      const allSuppliers = listAllSuppliersStmt.all().map(mapSupplierRow);

      for (const supplier of allSuppliers) {
        let changed = false;
        const nextSpecialties = [];
        const seen = new Set();

        for (const tag of supplier.specialties) {
          const isMatch = buildSearchText(tag) === oldNameNormalized;
          const nextTag = isMatch ? newName : tag;
          const nextNorm = buildSearchText(nextTag);

          if (isMatch) {
            changed = true;
          }
          if (!seen.has(nextNorm)) {
            seen.add(nextNorm);
            nextSpecialties.push(nextTag);
          }
        }

        if (changed) {
          const searchText = buildSearchText(
            supplier.companyName,
            supplier.contactName,
            supplier.phonePrimary,
            supplier.phoneSecondary,
            supplier.address,
            supplier.notes,
            ...nextSpecialties
          );

          updateStmt.run(
            supplier.companyName,
            supplier.contactName,
            supplier.phonePrimary,
            supplier.phoneSecondary,
            supplier.address,
            JSON.stringify(nextSpecialties),
            supplier.notes,
            searchText,
            updatedAt,
            supplier.id
          );
        }
      }
    },

    unlinkSpecialtyFromSuppliers(targetNameNormalized, updatedAt) {
      const allSuppliers = listAllSuppliersStmt.all().map(mapSupplierRow);
      let unlinkedCount = 0;

      for (const supplier of allSuppliers) {
        const nextSpecialties = supplier.specialties.filter(
          (tag) => buildSearchText(tag) !== targetNameNormalized
        );

        if (nextSpecialties.length !== supplier.specialties.length) {
          unlinkedCount += 1;
          const searchText = buildSearchText(
            supplier.companyName,
            supplier.contactName,
            supplier.phonePrimary,
            supplier.phoneSecondary,
            supplier.address,
            supplier.notes,
            ...nextSpecialties
          );

          updateStmt.run(
            supplier.companyName,
            supplier.contactName,
            supplier.phonePrimary,
            supplier.phoneSecondary,
            supplier.address,
            JSON.stringify(nextSpecialties),
            supplier.notes,
            searchText,
            updatedAt,
            supplier.id
          );
        }
      }

      return unlinkedCount;
    }
  };
}