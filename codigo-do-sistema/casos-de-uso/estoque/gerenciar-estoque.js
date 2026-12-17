import { NotFoundError } from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import {
  validateInventoryPartInput,
  validateManualMovementInput
} from '../../regras-da-oficina/validadores/validador-fornecedor-estoque.js';
import { runTransaction } from '../../infraestrutura-do-programa/banco-de-dados/executor-sql.js';

export function createInventoryUseCases({ db, inventoryRepo, supplierRepo }) {
  async function assertSupplierExists(supplierId) {
    if (!supplierId) {
      return;
    }
    const supplier = await supplierRepo.findById(supplierId);
    if (!supplier) {
      throw new NotFoundError('Fornecedor habitual selecionado não foi encontrado.');
    }
  }

  return {
    async listParts({ q = '', lowStockOnly = false, includeArchived = false } = {}) {
      const searchTerm = buildSearchText(q);
      return inventoryRepo.list({ searchTerm, lowStockOnly, includeArchived });
    },

    async getPartDetails(partId) {
      const part = await inventoryRepo.findById(partId);
      if (!part) {
        throw new NotFoundError('Peça não encontrada no estoque.');
      }

      const movements = await inventoryRepo.listMovements(partId);
      return { part, movements };
    },

    async createPart(input) {
      const validated = validateInventoryPartInput(input, { isUpdate: false });
      await assertSupplierExists(validated.preferredSupplierId);

      return runTransaction(db, async () => {
        const now = new Date().toISOString();
        const partId = generateId();

        const created = await inventoryRepo.create({
          id: partId,
          ...validated,
          createdAt: now,
          updatedAt: now
        });

        if (validated.quantityOnHand > 0) {
          await inventoryRepo.recordMovement({
            id: generateId(),
            inventoryPartId: partId,
            serviceOrderId: null,
            movementType: 'MANUAL_ADJUST',
            quantityDelta: validated.quantityOnHand,
            reason: 'Saldo inicial cadastrado',
            createdAt: now
          });
        }

        return created;
      });
    },

    async updatePart(partId, input) {
      const existing = await inventoryRepo.findById(partId);
      if (!existing) {
        throw new NotFoundError('Peça não encontrada no estoque.');
      }

      const mergedInput = {
        name: input.name !== undefined ? input.name : existing.name,
        partCode: input.partCode !== undefined ? input.partCode : existing.partCode,
        category: input.category !== undefined ? input.category : existing.category,
        minQuantity: input.minQuantity !== undefined ? input.minQuantity : existing.minQuantity,
        costPriceCents:
          input.costPriceCents !== undefined ? input.costPriceCents : existing.costPriceCents,
        preferredSupplierId:
          input.preferredSupplierId !== undefined
            ? input.preferredSupplierId
            : existing.preferredSupplierId
      };

      const validated = validateInventoryPartInput(mergedInput, { isUpdate: true });
      await assertSupplierExists(validated.preferredSupplierId);

      return inventoryRepo.update({
        id: partId,
        ...validated,
        updatedAt: new Date().toISOString()
      });
    },

    async archivePart(partId, archived) {
      const existing = await inventoryRepo.findById(partId);
      if (!existing) {
        throw new NotFoundError('Peça não encontrada no estoque.');
      }

      return inventoryRepo.setArchived(partId, Boolean(archived), new Date().toISOString());
    },

    async recordManualMovement(partId, input) {
      const validated = validateManualMovementInput(input);

      return runTransaction(db, async () => {
        const part = await inventoryRepo.findById(partId);
        if (!part) {
          throw new NotFoundError('Peça não encontrada no estoque.');
        }

        const now = new Date().toISOString();
        const nextQuantity = Math.max(0, part.quantityOnHand + validated.quantityDelta);
        const nextCostPriceCents =
          validated.newCostPriceCents !== null ? validated.newCostPriceCents : part.costPriceCents;

        const updatedPart = await inventoryRepo.updateBalance(partId, {
          quantityOnHand: nextQuantity,
          costPriceCents: nextCostPriceCents,
          updatedAt: now
        });

        const movement = await inventoryRepo.recordMovement({
          id: generateId(),
          inventoryPartId: partId,
          serviceOrderId: null,
          movementType: validated.movementType,
          quantityDelta: validated.quantityDelta,
          reason: validated.reason,
          createdAt: now
        });

        return { part: updatedPart, movement };
      });
    }
  };
}