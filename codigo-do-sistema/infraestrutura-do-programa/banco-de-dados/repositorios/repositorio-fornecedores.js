import { buildSearchText } from '../../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import { createSqlExecutor } from '../executor-sql.js';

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
    isArchived: Boolean(row.is_archived),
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
    isDefault: Boolean(row.is_default),
    linkedSupplierCount,
    createdAt: row.created_at
  };
}

export function createSupplierRepository(db) {
  const sql = createSqlExecutor(db);

  return {
    async findById(id) {
      const row = await sql.get('SELECT * FROM suppliers WHERE id = ?', [id]);
      return mapSupplierRow(row);
    },

    async list({ searchTerm = '', specialty = '', includeArchived = false } = {}) {
      const conditions = [];
      const params = [];

      if (!includeArchived) {
        conditions.push('is_archived = ?');
        params.push(sql.bool(false));
      }

      if (searchTerm) {
        conditions.push('search_text LIKE ?');
        params.push(`%${searchTerm}%`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = (
        await sql.all(
          `
          SELECT * FROM suppliers
          ${whereClause}
          ORDER BY is_archived ASC, LOWER(company_name) ASC
          `,
          params
        )
      ).map(mapSupplierRow);

      if (!specialty) {
        return rows;
      }

      const targetNormalized = buildSearchText(specialty);
      return rows.filter((supplier) =>
        supplier.specialties.some((item) => buildSearchText(item) === targetNormalized)
      );
    },

    async create(supplier) {
      await sql.run(
        `
        INSERT INTO suppliers (
          id, company_name, contact_name, phone_primary, phone_secondary,
          address, specialties_json, notes, search_text, is_archived, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          supplier.id,
          supplier.companyName,
          supplier.contactName,
          supplier.phonePrimary,
          supplier.phoneSecondary,
          supplier.address,
          supplier.specialtiesJson,
          supplier.notes,
          supplier.searchText,
          sql.bool(false),
          supplier.createdAt,
          supplier.updatedAt
        ]
      );
      return this.findById(supplier.id);
    },

    async update(supplier) {
      await sql.run(
        `
        UPDATE suppliers
        SET company_name = ?, contact_name = ?, phone_primary = ?, phone_secondary = ?,
            address = ?, specialties_json = ?, notes = ?, search_text = ?, updated_at = ?
        WHERE id = ?
        `,
        [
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
        ]
      );
      return this.findById(supplier.id);
    },

    async setArchived(id, archived, updatedAt) {
      await sql.run(
        `
        UPDATE suppliers
        SET is_archived = ?, updated_at = ?
        WHERE id = ?
        `,
        [sql.bool(archived), updatedAt, id]
      );
      return this.findById(id);
    },

    async listSpecialties() {
      const allSuppliers = (await sql.all('SELECT * FROM suppliers')).map(mapSupplierRow);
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

      const specialtyRows = await sql.all(`
        SELECT * FROM supplier_specialties
        ORDER BY LOWER(name) ASC
      `);

      return specialtyRows.map((row) =>
        mapSpecialtyRow(row, usageCountByNormalized.get(row.name_normalized) || 0)
      );
    },

    async findSpecialtyById(id) {
      const row = await sql.get('SELECT * FROM supplier_specialties WHERE id = ?', [id]);
      return mapSpecialtyRow(row);
    },

    async findSpecialtyByNormalizedName(nameNormalized) {
      const row = await sql.get(
        'SELECT * FROM supplier_specialties WHERE name_normalized = ?',
        [nameNormalized]
      );
      return mapSpecialtyRow(row);
    },

    async createSpecialty({ id, name, nameNormalized, createdAt }) {
      await sql.run(
        `
        INSERT INTO supplier_specialties (id, name, name_normalized, is_default, created_at)
        VALUES (?, ?, ?, ?, ?)
        `,
        [id, name, nameNormalized, sql.bool(false), createdAt]
      );
      return this.findSpecialtyById(id);
    },

    async renameSpecialty(id, { name, nameNormalized }) {
      await sql.run(
        `
        UPDATE supplier_specialties
        SET name = ?, name_normalized = ?
        WHERE id = ?
        `,
        [name, nameNormalized, id]
      );
      return this.findSpecialtyById(id);
    },

    async deleteSpecialty(id) {
      await sql.run('DELETE FROM supplier_specialties WHERE id = ?', [id]);
    },

    async propagateSpecialtyRename(oldNameNormalized, newName, updatedAt) {
      const allSuppliers = (await sql.all('SELECT * FROM suppliers')).map(mapSupplierRow);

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

          await sql.run(
            `
            UPDATE suppliers
            SET company_name = ?, contact_name = ?, phone_primary = ?, phone_secondary = ?,
                address = ?, specialties_json = ?, notes = ?, search_text = ?, updated_at = ?
            WHERE id = ?
            `,
            [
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
            ]
          );
        }
      }
    },

    async unlinkSpecialtyFromSuppliers(targetNameNormalized, updatedAt) {
      const allSuppliers = (await sql.all('SELECT * FROM suppliers')).map(mapSupplierRow);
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

          await sql.run(
            `
            UPDATE suppliers
            SET company_name = ?, contact_name = ?, phone_primary = ?, phone_secondary = ?,
                address = ?, specialties_json = ?, notes = ?, search_text = ?, updated_at = ?
            WHERE id = ?
            `,
            [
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
            ]
          );
        }
      }

      return unlinkedCount;
    }
  };
}