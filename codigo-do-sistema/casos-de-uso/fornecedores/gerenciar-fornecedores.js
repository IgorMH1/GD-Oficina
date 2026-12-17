import { ConflictError, NotFoundError } from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import {
  validateSpecialtyInput,
  validateSupplierInput
} from '../../regras-da-oficina/validadores/validador-fornecedor-estoque.js';
import { runTransaction } from '../../infraestrutura-do-programa/banco-de-dados/executor-sql.js';

export function createSupplierUseCases({ db, supplierRepo }) {
  return {
    async listSuppliers({ q = '', specialty = '', includeArchived = false } = {}) {
      const searchTerm = buildSearchText(q);
      return supplierRepo.list({ searchTerm, specialty, includeArchived });
    },

    async getSupplier(supplierId) {
      const supplier = await supplierRepo.findById(supplierId);
      if (!supplier) {
        throw new NotFoundError('Fornecedor não encontrado.');
      }
      return supplier;
    },

    async createSupplier(input) {
      const validated = validateSupplierInput(input);
      const now = new Date().toISOString();

      return supplierRepo.create({
        id: generateId(),
        ...validated,
        createdAt: now,
        updatedAt: now
      });
    },

    async updateSupplier(supplierId, input) {
      const existing = await supplierRepo.findById(supplierId);
      if (!existing) {
        throw new NotFoundError('Fornecedor não encontrado.');
      }

      const mergedInput = {
        companyName: input.companyName !== undefined ? input.companyName : existing.companyName,
        contactName: input.contactName !== undefined ? input.contactName : existing.contactName,
        phonePrimary: input.phonePrimary !== undefined ? input.phonePrimary : existing.phonePrimary,
        phoneSecondary:
          input.phoneSecondary !== undefined ? input.phoneSecondary : existing.phoneSecondary,
        address: input.address !== undefined ? input.address : existing.address,
        specialties: input.specialties !== undefined ? input.specialties : existing.specialties,
        notes: input.notes !== undefined ? input.notes : existing.notes
      };

      const validated = validateSupplierInput(mergedInput);
      return supplierRepo.update({
        id: supplierId,
        ...validated,
        updatedAt: new Date().toISOString()
      });
    },

    async archiveSupplier(supplierId, archived) {
      const existing = await supplierRepo.findById(supplierId);
      if (!existing) {
        throw new NotFoundError('Fornecedor não encontrado.');
      }

      return supplierRepo.setArchived(supplierId, Boolean(archived), new Date().toISOString());
    },

    async listSpecialties() {
      return supplierRepo.listSpecialties();
    },

    async createSpecialty(input) {
      const { name, nameNormalized } = validateSpecialtyInput(input);

      const duplicate = await supplierRepo.findSpecialtyByNormalizedName(nameNormalized);
      if (duplicate) {
        throw new ConflictError(
          'DUPLICATE_SPECIALTY',
          `O tipo "${duplicate.name}" já está cadastrado.`
        );
      }

      return supplierRepo.createSpecialty({
        id: generateId(),
        name,
        nameNormalized,
        createdAt: new Date().toISOString()
      });
    },

    async renameSpecialty(specialtyId, input) {
      const { name, nameNormalized } = validateSpecialtyInput(input);

      return runTransaction(db, async () => {
        const existing = await supplierRepo.findSpecialtyById(specialtyId);
        if (!existing) {
          throw new NotFoundError('Especialidade não encontrada.');
        }

        const duplicate = await supplierRepo.findSpecialtyByNormalizedName(nameNormalized);
        if (duplicate && duplicate.id !== specialtyId) {
          throw new ConflictError(
            'DUPLICATE_SPECIALTY',
            `Já existe uma especialidade chamada "${duplicate.name}".`
          );
        }

        const updated = await supplierRepo.renameSpecialty(specialtyId, { name, nameNormalized });
        await supplierRepo.propagateSpecialtyRename(
          existing.nameNormalized,
          name,
          new Date().toISOString()
        );
        return updated;
      });
    },

    async deleteSpecialty(specialtyId) {
      return runTransaction(db, async () => {
        const existing = await supplierRepo.findSpecialtyById(specialtyId);
        if (!existing) {
          throw new NotFoundError('Especialidade não encontrada.');
        }

        const now = new Date().toISOString();
        const unlinkedSuppliersCount = await supplierRepo.unlinkSpecialtyFromSuppliers(
          existing.nameNormalized,
          now
        );

        await supplierRepo.deleteSpecialty(specialtyId);

        return {
          removed: true,
          id: existing.id,
          name: existing.name,
          unlinkedSuppliersCount
        };
      });
    }
  };
}