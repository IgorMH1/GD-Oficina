import { NotFoundError } from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import {
  validateInventoryPartInput,
  validateManualMovementInput
} from '../../regras-da-oficina/validadores/validador-fornecedor-estoque.js';
import { runInTransaction } from '../../infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';

export function createInventoryUseCases({ db, inventoryRepo, supplierRepo }) {
  function assertSupplierExists(supplierId) {
    if (!supplierId) {
      return;
    }
    const supplier = supplierRepo.findById(supplierId);
    if (!supplier) {
      throw new NotFoundError('Fornecedor habitual selecionado não foi encontrado.');
    }
  }

  return {
    listParts({ q = '', lowStockOnly = false, includeArchived = false } = {}) {
      const searchTerm = buildSearchText(q);
      return inventoryRepo.list({ searchTerm, lowStockOnly, includeArchived });
    },

    getPartDetails(partId) {
      const part = inventoryRepo.findById(partId);
      if (!part) {
        throw new NotFoundError('Peça não encontrada no estoque.');
      }

      const movements = inventoryRepo.listMovements(partId);
      return { part, movements };
    },

    createPart(input) {
      const validated = validateInventoryPartInput(input, { isUpdate: false });
      assertSupplierExists(validated.preferredSupplierId);

      return runInTransaction(db, () => {
        const now = new Date().toISOString();
        const partId = generateId();

        const created = inventoryRepo.create({
          id: partId,
          ...validated,
          createdAt: now,
          updatedAt: now
        });

        if (validated.quantityOnHand > 0) {
          inventoryRepo.recordMovement({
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

    updatePart(partId, input) {
      const existing = inventoryRepo.findById(partId);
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
      assertSupplierExists(validated.preferredSupplierId);

      return inventoryRepo.update({
        id: partId,
        ...validated,
        updatedAt: new Date().toISOString()
      });
    },

    archivePart(partId, archived) {
      const existing = inventoryRepo.findById(partId);
      if (!existing) {
        throw new NotFoundError('Peça não encontrada no estoque.');
      }

      return inventoryRepo.setArchived(partId, Boolean(archived), new Date().toISOString());
    },

    recordManualMovement(partId, input) {
      const validated = validateManualMovementInput(input);

      return runInTransaction(db, () => {
        const part = inventoryRepo.findById(partId);
        if (!part) {
          throw new NotFoundError('Peça não encontrada no estoque.');
        }

        const now = new Date().toISOString();
        const nextQuantity = Math.max(0, part.quantityOnHand + validated.quantityDelta);
        const nextCostPriceCents =
          validated.newCostPriceCents !== null ? validated.newCostPriceCents : part.costPriceCents;

        const updatedPart = inventoryRepo.updateBalance(partId, {
          quantityOnHand: nextQuantity,
          costPriceCents: nextCostPriceCents,
          updatedAt: now
        });

        const movement = inventoryRepo.recordMovement({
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