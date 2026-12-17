import { ConflictError, ValidationError } from '../erros/erros-do-sistema.js';

export const ORDER_STATUSES = [
  'QUOTE',
  'WAITING_PART',
  'IN_PROGRESS',
  'READY',
  'DELIVERED',
  'CANCELLED'
];

const STOCK_DEDUCTING_STATUSES = new Set(['IN_PROGRESS', 'READY', 'DELIVERED']);

const ALLOWED_TRANSITIONS = {
  QUOTE: new Set(['WAITING_PART', 'IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED']),
  WAITING_PART: new Set(['IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED']),
  IN_PROGRESS: new Set(['WAITING_PART', 'READY', 'DELIVERED', 'CANCELLED']),
  READY: new Set(['IN_PROGRESS', 'DELIVERED', 'CANCELLED']),
  DELIVERED: new Set(),
  CANCELLED: new Set()
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseOptionalNonNegativeInt(value, fieldLabel) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      `${fieldLabel} inválido. Informe um número inteiro igual ou maior que zero.`
    );
  }

  return parsed;
}

function parseOptionalDueDate(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }

  const cleaned = String(value).trim();
  if (!ISO_DATE_PATTERN.test(cleaned)) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Data de previsão inválida. Use o formato AAAA-MM-DD.'
    );
  }

  return cleaned;
}

export function isStockDeductingStatus(status) {
  return STOCK_DEDUCTING_STATUSES.has(status);
}

export function assertOrderIsEditable(status) {
  if (status === 'DELIVERED') {
    throw new ConflictError(
      'ORDER_LOCKED_DELIVERED',
      "Este serviço já foi entregue. Clique em 'Reabrir para corrigir' para alterar."
    );
  }

  if (status === 'CANCELLED') {
    throw new ConflictError(
      'ORDER_LOCKED_CANCELLED',
      'Este serviço foi cancelado e não pode mais ser editado.'
    );
  }
}

export function assertValidStatusTransition(currentStatus, targetStatus) {
  if (!ORDER_STATUSES.includes(targetStatus)) {
    throw new ValidationError('VALIDATION_ERROR', 'Situação de serviço inválida.');
  }

  if (currentStatus === 'DELIVERED') {
    throw new ConflictError(
      'ORDER_LOCKED_DELIVERED',
      "Este serviço já foi entregue. Clique em 'Reabrir para corrigir' para alterar."
    );
  }

  if (currentStatus === 'CANCELLED') {
    throw new ConflictError(
      'ORDER_LOCKED_CANCELLED',
      'Este serviço já foi cancelado e não pode mudar de situação.'
    );
  }

  if (currentStatus === targetStatus) {
    return;
  }

  const allowed = ALLOWED_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.has(targetStatus)) {
    throw new ConflictError(
      'INVALID_STATUS_TRANSITION',
      'Não é possível mudar o serviço para essa situação.'
    );
  }
}

export function validateCreateOrderInput(input) {
  const initialStatus = cleanText(input?.initialStatus) || 'IN_PROGRESS';
  if (initialStatus !== 'QUOTE' && initialStatus !== 'IN_PROGRESS') {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'A situação inicial deve ser Orçamento (QUOTE) ou Fazendo (IN_PROGRESS).'
    );
  }

  return {
    entryMileageKm: parseOptionalNonNegativeInt(input?.entryMileageKm, 'Quilometragem de entrada'),
    problemDescription: cleanText(input?.problemDescription),
    internalNotes: cleanText(input?.internalNotes),
    dueDate: parseOptionalDueDate(input?.dueDate),
    initialStatus
  };
}

export function validateOrderPatchInput(input, existingOrder) {
  const entryMileageKm =
    input.entryMileageKm !== undefined
      ? parseOptionalNonNegativeInt(input.entryMileageKm, 'Quilometragem de entrada')
      : existingOrder.entryMileageKm;

  const dueDate =
    input.dueDate !== undefined ? parseOptionalDueDate(input.dueDate) : existingOrder.dueDate;

  let discountCents = existingOrder.discountCents;
  if (input.discountCents !== undefined) {
    const parsedDiscount = Number(input.discountCents);
    if (!Number.isInteger(parsedDiscount) || parsedDiscount < 0) {
      throw new ValidationError(
        'VALIDATION_ERROR',
        'O desconto deve ser um valor válido em centavos.'
      );
    }
    discountCents = parsedDiscount;
  }

  return {
    entryMileageKm,
    dueDate,
    problemDescription:
      input.problemDescription !== undefined
        ? cleanText(input.problemDescription)
        : existingOrder.problemDescription,
    internalNotes:
      input.internalNotes !== undefined
        ? cleanText(input.internalNotes)
        : existingOrder.internalNotes,
    discountCents
  };
}

export function validateLaborItemInput(input) {
  const description = cleanText(input?.description);
  if (!description) {
    throw new ValidationError('VALIDATION_ERROR', 'Informe a descrição do serviço (mão de obra).');
  }

  const priceCents = Number(input?.priceCents ?? 0);
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new ValidationError('VALIDATION_ERROR', 'Valor de mão de obra inválido.');
  }

  return { description, priceCents };
}

export function validatePartItemInput(input) {
  const partSource = cleanText(input?.partSource);
  if (partSource !== 'STOCK' && partSource !== 'ON_DEMAND') {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Origem da peça inválida. Escolha do estoque ou peça comprada fora.'
    );
  }

  const quantity = Number(input?.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'A quantidade da peça deve ser um número inteiro maior que zero.'
    );
  }

  const unitPriceCents =
    input?.unitPriceCents !== undefined && input?.unitPriceCents !== null
      ? Number(input.unitPriceCents)
      : null;

  if (unitPriceCents !== null && (!Number.isInteger(unitPriceCents) || unitPriceCents < 0)) {
    throw new ValidationError('VALIDATION_ERROR', 'Valor unitário da peça inválido.');
  }

  const unitCostCents =
    input?.unitCostCents !== undefined && input?.unitCostCents !== null
      ? Number(input.unitCostCents)
      : 0;

  if (!Number.isInteger(unitCostCents) || unitCostCents < 0) {
    throw new ValidationError('VALIDATION_ERROR', 'Valor de custo da peça inválido.');
  }

  if (partSource === 'STOCK') {
    const inventoryPartId = cleanText(input?.inventoryPartId);
    if (!inventoryPartId) {
      throw new ValidationError('VALIDATION_ERROR', 'Selecione uma peça cadastrada no estoque.');
    }

    return {
      partSource,
      inventoryPartId,
      partName: cleanText(input?.partName),
      quantity,
      unitCostCents,
      unitPriceCents,
      supplierNameOptional: ''
    };
  }

  const partName = cleanText(input?.partName);
  if (!partName) {
    throw new ValidationError('VALIDATION_ERROR', 'Informe o nome da peça comprada fora.');
  }

  return {
    partSource,
    inventoryPartId: null,
    partName,
    quantity,
    unitCostCents,
    unitPriceCents: unitPriceCents ?? 0,
    supplierNameOptional: cleanText(input?.supplierNameOptional)
  };
}