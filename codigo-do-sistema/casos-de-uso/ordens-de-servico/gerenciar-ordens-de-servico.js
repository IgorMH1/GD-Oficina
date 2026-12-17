import {
  ConflictError,
  NotFoundError,
  ValidationError
} from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import { calculateOrderTotalCents } from '../../regras-da-oficina/utilitarios/calculador-de-servico.js';
import {
  validateCustomerInput,
  validateVehicleInput
} from '../../regras-da-oficina/validadores/validador-cliente-veiculo.js';
import {
  assertOrderIsEditable,
  assertValidStatusTransition,
  isStockDeductingStatus,
  validateCreateOrderInput,
  validateLaborItemInput,
  validateOrderPatchInput,
  validatePartItemInput
} from '../../regras-da-oficina/validadores/validador-ordem-de-servico.js';
import { runTransaction } from '../../infraestrutura-do-programa/banco-de-dados/executor-sql.js';

function formatOrderTag(orderNumber) {
  return `OS #${String(orderNumber).padStart(4, '0')}`;
}

export function createServiceOrderUseCases({
  db,
  serviceOrderRepo,
  customerRepo,
  vehicleRepo,
  inventoryRepo
}) {
  async function recalculateAndPersistTotals(orderId, discountCents, now) {
    const laborItems = await serviceOrderRepo.listLaborItems(orderId);
    const partItems = await serviceOrderRepo.listPartItems(orderId);
    const totals = calculateOrderTotalCents({ laborItems, partItems, discountCents });
    const updatedOrder = await serviceOrderRepo.updateTotal(orderId, totals.totalCents, now);
    return { order: updatedOrder, totals };
  }

  async function assertSufficientStockForItems(itemsToDeduct, allowZeroStockOverride) {
    if (allowZeroStockOverride || itemsToDeduct.length === 0) {
      return;
    }

    const requestedByPartId = new Map();
    for (const item of itemsToDeduct) {
      const previous = requestedByPartId.get(item.inventoryPartId) || 0;
      requestedByPartId.set(item.inventoryPartId, previous + item.quantity);
    }

    const insufficientItems = [];
    for (const [inventoryPartId, requestedQuantity] of requestedByPartId.entries()) {
      const part = await inventoryRepo.findById(inventoryPartId);
      if (!part) {
        throw new NotFoundError('Peça vinculada não foi encontrada no estoque.');
      }

      if (part.quantityOnHand < requestedQuantity) {
        insufficientItems.push({
          inventoryPartId: part.id,
          name: part.name,
          quantityOnHand: part.quantityOnHand,
          requestedQuantity
        });
      }
    }

    if (insufficientItems.length > 0) {
      throw new ConflictError(
        'INSUFFICIENT_STOCK_CONFIRM_REQUIRED',
        'Algumas peças constam com saldo menor no estoque. Deseja lançar mesmo assim?',
        { items: insufficientItems }
      );
    }
  }

  async function deductSingleStockItem(order, partItem, now) {
    const part = await inventoryRepo.findById(partItem.inventoryPartId);
    if (!part) {
      throw new NotFoundError('Peça vinculada não foi encontrada no estoque.');
    }

    const hadInsufficientBalance = part.quantityOnHand < partItem.quantity;
    const nextQuantity = Math.max(0, part.quantityOnHand - partItem.quantity);

    await inventoryRepo.updateBalance(part.id, {
      quantityOnHand: nextQuantity,
      costPriceCents: part.costPriceCents,
      updatedAt: now
    });

    await serviceOrderRepo.setPartItemDeducted(partItem.id, true);

    const reason = hadInsufficientBalance
      ? `Uso na ${formatOrderTag(order.orderNumber)} (Ajuste pendente: saldo zerado no sistema)`
      : `Uso na ${formatOrderTag(order.orderNumber)}`;

    await inventoryRepo.recordMovement({
      id: generateId(),
      inventoryPartId: part.id,
      serviceOrderId: order.id,
      movementType: 'OUT_OS',
      quantityDelta: -partItem.quantity,
      reason,
      createdAt: now
    });

    return {
      partItemId: partItem.id,
      inventoryPartId: part.id,
      partName: part.name,
      quantity: partItem.quantity,
      remainingQuantity: nextQuantity
    };
  }

  async function returnSingleStockItem(order, partItem, reasonPrefix, now) {
    const part = await inventoryRepo.findById(partItem.inventoryPartId);
    if (!part) {
      return null;
    }

    const nextQuantity = part.quantityOnHand + partItem.quantity;
    await inventoryRepo.updateBalance(part.id, {
      quantityOnHand: nextQuantity,
      costPriceCents: part.costPriceCents,
      updatedAt: now
    });

    await serviceOrderRepo.setPartItemDeducted(partItem.id, false);

    await inventoryRepo.recordMovement({
      id: generateId(),
      inventoryPartId: part.id,
      serviceOrderId: order.id,
      movementType: 'IN_OS_RETURN',
      quantityDelta: partItem.quantity,
      reason: `${reasonPrefix} (${formatOrderTag(order.orderNumber)})`,
      createdAt: now
    });

    return {
      partItemId: partItem.id,
      inventoryPartId: part.id,
      partName: part.name,
      quantity: partItem.quantity,
      remainingQuantity: nextQuantity
    };
  }

  return {
    async listOrders({ statusGroup = 'open', q = '' } = {}) {
      const searchTerm = buildSearchText(q);
      const orders = await serviceOrderRepo.list({ statusGroup, searchTerm });
      const counts = await serviceOrderRepo.getStatusGroupCounts();
      return { orders, counts };
    },

    async getOrderDetails(orderId) {
      const order = await serviceOrderRepo.findById(orderId);
      if (!order) {
        throw new NotFoundError('Ordem de serviço não encontrada.');
      }

      const laborItems = await serviceOrderRepo.listLaborItems(orderId);
      const partItems = await serviceOrderRepo.listPartItems(orderId);
      const totals = calculateOrderTotalCents({
        laborItems,
        partItems,
        discountCents: order.discountCents
      });
      const workshopSettings = await serviceOrderRepo.getWorkshopSettings();

      return { order, laborItems, partItems, totals, workshopSettings };
    },

    async openOrder(input) {
      const validatedOrder = validateCreateOrderInput(input);

      return runTransaction(db, async () => {
        const now = new Date().toISOString();
        let targetVehicle = null;

        if (input?.vehicleId) {
          targetVehicle = await vehicleRepo.findById(input.vehicleId);
          if (!targetVehicle) {
            throw new NotFoundError('Veículo selecionado não foi encontrado.');
          }
        } else if (input?.newCustomerAndVehicle) {
          const inlineData = input.newCustomerAndVehicle;
          const validatedCustomer = validateCustomerInput({
            fullName: inlineData.fullName,
            phone: inlineData.phone
          });
          const validatedVehicle = validateVehicleInput({
            plate: inlineData.plate,
            brand: inlineData.brand,
            model: inlineData.model,
            year: inlineData.year,
            lastMileageKm: validatedOrder.entryMileageKm
          });

          if (validatedVehicle.plateNormalized) {
            const duplicate = await vehicleRepo.findByPlateNormalized(
              validatedVehicle.plateNormalized
            );
            if (duplicate) {
              throw new ConflictError(
                'DUPLICATE_PLATE',
                'Esta placa já está cadastrada. Selecione o carro existente na busca.',
                {
                  existingVehicleId: duplicate.id,
                  existingCustomerId: duplicate.customerId,
                  plateDisplay: duplicate.plateDisplay,
                  ownerName: duplicate.ownerName
                }
              );
            }
          }

          const createdCustomer = await customerRepo.create({
            id: generateId(),
            ...validatedCustomer,
            createdAt: now,
            updatedAt: now
          });

          targetVehicle = await vehicleRepo.create({
            id: generateId(),
            customerId: createdCustomer.id,
            ...validatedVehicle,
            createdAt: now,
            updatedAt: now
          });
        } else {
          throw new ValidationError(
            'VALIDATION_ERROR',
            'Selecione um veículo ou informe os dados do cliente e do carro.'
          );
        }

        if (validatedOrder.entryMileageKm !== null) {
          await serviceOrderRepo.syncVehicleMileage(
            targetVehicle.id,
            validatedOrder.entryMileageKm,
            now
          );
        }

        const orderNumber = await serviceOrderRepo.getNextOrderNumber();
        const createdOrder = await serviceOrderRepo.create({
          id: generateId(),
          orderNumber,
          customerId: targetVehicle.customerId,
          vehicleId: targetVehicle.id,
          entryMileageKm: validatedOrder.entryMileageKm,
          status: validatedOrder.initialStatus,
          problemDescription: validatedOrder.problemDescription,
          internalNotes: validatedOrder.internalNotes,
          dueDate: validatedOrder.dueDate,
          stockDeductedAt: null,
          openedAt: now,
          updatedAt: now
        });

        return createdOrder;
      });
    },

    async updateOrder(orderId, input) {
      return runTransaction(db, async () => {
        const existing = await serviceOrderRepo.findById(orderId);
        if (!existing) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertOrderIsEditable(existing.status);
        const validated = validateOrderPatchInput(input, existing);
        const now = new Date().toISOString();

        const laborItems = await serviceOrderRepo.listLaborItems(orderId);
        const partItems = await serviceOrderRepo.listPartItems(orderId);
        const totals = calculateOrderTotalCents({
          laborItems,
          partItems,
          discountCents: validated.discountCents
        });

        if (validated.entryMileageKm !== null) {
          await serviceOrderRepo.syncVehicleMileage(
            existing.vehicleId,
            validated.entryMileageKm,
            now
          );
        }

        const updatedOrder = await serviceOrderRepo.updateFields(orderId, {
          ...validated,
          totalCents: totals.totalCents,
          updatedAt: now
        });

        return { order: updatedOrder, totals };
      });
    },

    async transitionStatus(
      orderId,
      { targetStatus, allowZeroStockOverride = false, returnPartItemIds = [] }
    ) {
      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertValidStatusTransition(order.status, targetStatus);
        const now = new Date().toISOString();
        const partItems = await serviceOrderRepo.listPartItems(orderId);

        const deductedItems = [];
        const returnedItems = [];
        let stockDeductedAt = order.stockDeductedAt;
        let closedAt = order.closedAt;

        if (isStockDeductingStatus(targetStatus)) {
          const pendingStockItems = partItems.filter(
            (item) => item.partSource === 'STOCK' && !item.stockDeducted
          );

          await assertSufficientStockForItems(pendingStockItems, Boolean(allowZeroStockOverride));

          for (const item of pendingStockItems) {
            deductedItems.push(await deductSingleStockItem(order, item, now));
          }

          if (pendingStockItems.length > 0 && !stockDeductedAt) {
            stockDeductedAt = now;
          }
        }

        if (targetStatus === 'DELIVERED') {
          closedAt = now;
        }

        if (targetStatus === 'CANCELLED') {
          closedAt = now;
          const returnIdSet = new Set(Array.isArray(returnPartItemIds) ? returnPartItemIds : []);

          for (const item of partItems) {
            if (item.partSource === 'STOCK' && item.stockDeducted && returnIdSet.has(item.id)) {
              const returned = await returnSingleStockItem(
                order,
                item,
                'Devolução por cancelamento',
                now
              );
              if (returned) {
                returnedItems.push(returned);
              }
            }
          }
        }

        const updatedOrder = await serviceOrderRepo.updateStatus(orderId, {
          status: targetStatus,
          stockDeductedAt,
          closedAt,
          internalNotes: order.internalNotes,
          updatedAt: now
        });

        return { order: updatedOrder, deductedItems, returnedItems };
      });
    },

    async reopenOrder(orderId, { reason = '' } = {}) {
      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        if (order.status !== 'DELIVERED') {
          throw new ConflictError(
            'INVALID_STATUS_TRANSITION',
            'Somente serviços marcados como Entregue podem ser reabertos.'
          );
        }

        const now = new Date().toISOString();
        const dateLabel = now.slice(0, 10).split('-').reverse().join('/');
        const cleanReason = typeof reason === 'string' ? reason.trim() : '';
        const reopenLog = `[${dateLabel}] OS reaberta para correção${cleanReason ? `: ${cleanReason}` : ''}.`;
        const nextNotes = order.internalNotes
          ? `${order.internalNotes.trim()}\n${reopenLog}`
          : reopenLog;

        return serviceOrderRepo.updateStatus(orderId, {
          status: 'IN_PROGRESS',
          stockDeductedAt: order.stockDeductedAt,
          closedAt: null,
          internalNotes: nextNotes,
          updatedAt: now
        });
      });
    },

    async addLaborItem(orderId, input) {
      const validated = validateLaborItemInput(input);

      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertOrderIsEditable(order.status);
        const now = new Date().toISOString();

        const item = await serviceOrderRepo.addLaborItem({
          id: generateId(),
          serviceOrderId: orderId,
          description: validated.description,
          priceCents: validated.priceCents,
          createdAt: now
        });

        const { totals } = await recalculateAndPersistTotals(orderId, order.discountCents, now);
        return { item, totals };
      });
    },

    async removeLaborItem(orderId, itemId) {
      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertOrderIsEditable(order.status);
        const existingItem = await serviceOrderRepo.findLaborItem(orderId, itemId);
        if (!existingItem) {
          throw new NotFoundError('Item de mão de obra não encontrado.');
        }

        const now = new Date().toISOString();
        await serviceOrderRepo.deleteLaborItem(orderId, itemId);
        const { totals } = await recalculateAndPersistTotals(orderId, order.discountCents, now);
        return { totals };
      });
    },

    async addPartItem(orderId, input) {
      const validated = validatePartItemInput(input);
      const allowZeroStockOverride = Boolean(input?.allowZeroStockOverride);

      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertOrderIsEditable(order.status);
        const now = new Date().toISOString();

        let partNameSnapshot = validated.partName;
        let unitCostCents = validated.unitCostCents;
        let unitPriceCents = validated.unitPriceCents ?? 0;

        if (validated.partSource === 'STOCK') {
          const inventoryPart = await inventoryRepo.findById(validated.inventoryPartId);
          if (!inventoryPart) {
            throw new NotFoundError('Peça selecionada não foi encontrada no estoque.');
          }

          partNameSnapshot = inventoryPart.name;
          unitCostCents = inventoryPart.costPriceCents;
          unitPriceCents =
            validated.unitPriceCents !== null
              ? validated.unitPriceCents
              : inventoryPart.salePriceCents;
        }

        const shouldDeductImmediately =
          validated.partSource === 'STOCK' && isStockDeductingStatus(order.status);

        if (shouldDeductImmediately) {
          await assertSufficientStockForItems(
            [{ inventoryPartId: validated.inventoryPartId, quantity: validated.quantity }],
            allowZeroStockOverride
          );
        }

        const item = await serviceOrderRepo.addPartItem({
          id: generateId(),
          serviceOrderId: orderId,
          inventoryPartId: validated.inventoryPartId,
          partSource: validated.partSource,
          partNameSnapshot,
          quantity: validated.quantity,
          unitCostCents,
          unitPriceCents,
          supplierNameOptional: validated.supplierNameOptional,
          stockDeducted: false,
          createdAt: now
        });

        if (shouldDeductImmediately) {
          await deductSingleStockItem(order, item, now);
          item.stockDeducted = true;

          if (!order.stockDeductedAt) {
            await serviceOrderRepo.updateStatus(orderId, {
              status: order.status,
              stockDeductedAt: now,
              closedAt: order.closedAt,
              internalNotes: order.internalNotes,
              updatedAt: now
            });
          }
        }

        const { totals } = await recalculateAndPersistTotals(orderId, order.discountCents, now);
        return { item, totals };
      });
    },

    async removePartItem(orderId, itemId, { returnToStock = false } = {}) {
      return runTransaction(db, async () => {
        const order = await serviceOrderRepo.findById(orderId);
        if (!order) {
          throw new NotFoundError('Ordem de serviço não encontrada.');
        }

        assertOrderIsEditable(order.status);
        const existingItem = await serviceOrderRepo.findPartItem(orderId, itemId);
        if (!existingItem) {
          throw new NotFoundError('Peça não encontrada nesta ordem de serviço.');
        }

        const now = new Date().toISOString();

        if (existingItem.partSource === 'STOCK' && existingItem.stockDeducted && returnToStock) {
          await returnSingleStockItem(order, existingItem, 'Devolução por remoção de peça', now);
        }

        await serviceOrderRepo.deletePartItem(orderId, itemId);
        const { totals } = await recalculateAndPersistTotals(orderId, order.discountCents, now);
        return { totals };
      });
    }
  };
}