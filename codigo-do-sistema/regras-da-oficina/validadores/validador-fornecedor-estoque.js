import { ValidationError } from '../erros/erros-do-sistema.js';
import { buildSearchText } from '../utilitarios/normalizador-de-busca.js';

export const DEFAULT_INVENTORY_CATEGORIES = [
  'Óleos e Filtros',
  'Freios',
  'Suspensão',
  'Motor',
  'Elétrica',
  'Correias e Mangueiras',
  'Lâmpadas e Acessórios',
  'Geral'
];

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseNonNegativeInteger(value, { fieldLabel, defaultValue = 0 }) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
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

export function classifyStockAlert(quantityOnHand, minQuantity) {
  if (quantityOnHand <= 0) {
    return 'OUT_OF_STOCK';
  }
  if (quantityOnHand <= minQuantity) {
    return 'LOW';
  }
  return 'OK';
}

export function validateSpecialtyInput(input) {
  const name = cleanText(input?.name).replace(/\s+/g, ' ');
  if (!name) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Informe o nome do tipo de peça ou especialidade.'
    );
  }

  const nameNormalized = buildSearchText(name);
  if (!nameNormalized) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Informe um nome válido para a especialidade.'
    );
  }

  return { name, nameNormalized };
}

export function validateSupplierInput(input) {
  const companyName = cleanText(input?.companyName);
  if (!companyName) {
    throw new ValidationError('VALIDATION_ERROR', 'Informe o nome da loja ou fornecedor.');
  }

  const contactName = cleanText(input?.contactName);
  const phonePrimary = cleanText(input?.phonePrimary);
  const phoneSecondary = cleanText(input?.phoneSecondary);
  const address = cleanText(input?.address);
  const notes = cleanText(input?.notes);

  const rawSpecialties = Array.isArray(input?.specialties) ? input.specialties : [];
  const seenNormalized = new Set();
  const specialties = [];

  for (const rawItem of rawSpecialties) {
    const cleaned = cleanText(rawItem).replace(/\s+/g, ' ');
    const normalized = buildSearchText(cleaned);
    if (cleaned && normalized && !seenNormalized.has(normalized)) {
      seenNormalized.add(normalized);
      specialties.push(cleaned);
    }
  }

  return {
    companyName,
    contactName,
    phonePrimary,
    phoneSecondary,
    address,
    specialties,
    specialtiesJson: JSON.stringify(specialties),
    notes,
    searchText: buildSearchText(
      companyName,
      contactName,
      phonePrimary,
      phoneSecondary,
      address,
      notes,
      ...specialties
    )
  };
}

export function validateInventoryPartInput(input, { isUpdate = false } = {}) {
  const name = cleanText(input?.name);
  if (!name) {
    throw new ValidationError('VALIDATION_ERROR', 'Informe o nome ou descrição da peça.');
  }

  const partCode = cleanText(input?.partCode);
  const category = cleanText(input?.category).replace(/\s+/g, ' ');

  const minQuantity = parseNonNegativeInteger(input?.minQuantity, {
    fieldLabel: 'Estoque mínimo',
    defaultValue: 1
  });

  const costPriceCents = parseNonNegativeInteger(input?.costPriceCents, {
    fieldLabel: 'Preço de custo',
    defaultValue: 0
  });

  const preferredSupplierId = cleanText(input?.preferredSupplierId) || null;

  // Legacy fields remain accepted on API payloads for backwards compatibility with older clients/records
  const vehicleApplication = cleanText(input?.vehicleApplication);
  const shelfLocation = cleanText(input?.shelfLocation);
  const salePriceCents = parseNonNegativeInteger(input?.salePriceCents, {
    fieldLabel: 'Preço de venda',
    defaultValue: 0
  });

  const base = {
    name,
    partCode,
    category,
    vehicleApplication,
    shelfLocation,
    minQuantity,
    costPriceCents,
    salePriceCents,
    preferredSupplierId,
    searchText: buildSearchText(name, partCode, category)
  };

  if (!isUpdate) {
    return {
      ...base,
      quantityOnHand: parseNonNegativeInteger(input?.quantityOnHand, {
        fieldLabel: 'Quantidade atual',
        defaultValue: 0
      })
    };
  }

  return base;
}

export function validateManualMovementInput(input) {
  const movementType = cleanText(input?.movementType);
  if (movementType !== 'IN_PURCHASE' && movementType !== 'MANUAL_ADJUST') {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Tipo de movimentação inválido. Use entrada de compra ou ajuste manual.'
    );
  }

  const quantityDelta = Number(input?.quantityDelta);
  if (!Number.isInteger(quantityDelta) || quantityDelta === 0) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Informe uma quantidade inteira diferente de zero.'
    );
  }

  if (movementType === 'IN_PURCHASE' && quantityDelta < 0) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Na entrada de compra, a quantidade deve ser positiva.'
    );
  }

  let newCostPriceCents = null;
  if (
    input?.newCostPriceCents !== undefined &&
    input?.newCostPriceCents !== null &&
    input?.newCostPriceCents !== ''
  ) {
    newCostPriceCents = parseNonNegativeInteger(input.newCostPriceCents, {
      fieldLabel: 'Novo preço de custo'
    });
  }

  const reason =
    cleanText(input?.reason) ||
    (movementType === 'IN_PURCHASE' ? 'Compra' : 'Ajuste de contagem');

  return {
    movementType,
    quantityDelta,
    newCostPriceCents,
    reason
  };
}