import { ValidationError } from '../erros/erros-do-sistema.js';

export function calculateOrderTotalCents({ laborItems, partItems, discountCents = 0 }) {
  if (!Number.isInteger(discountCents) || discountCents < 0) {
    throw new ValidationError('VALIDATION_ERROR', 'O desconto deve ser um valor válido em centavos.');
  }

  const laborTotalCents = laborItems.reduce((sum, item) => {
    if (!Number.isInteger(item.priceCents) || item.priceCents < 0) {
      throw new ValidationError('VALIDATION_ERROR', 'Valor de mão de obra inválido.');
    }
    return sum + item.priceCents;
  }, 0);

  const partsTotalCents = partItems.reduce((sum, item) => {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new ValidationError('VALIDATION_ERROR', 'Quantidade de peça deve ser maior que zero.');
    }
    if (!Number.isInteger(item.unitPriceCents) || item.unitPriceCents < 0) {
      throw new ValidationError('VALIDATION_ERROR', 'Preço unitário de peça inválido.');
    }
    return sum + item.quantity * item.unitPriceCents;
  }, 0);

  const totalCents = Math.max(0, laborTotalCents + partsTotalCents - discountCents);

  return {
    laborTotalCents,
    partsTotalCents,
    discountCents,
    totalCents
  };
}