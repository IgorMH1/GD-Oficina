import { ValidationError } from '../erros/erros-do-sistema.js';

const OLD_BRAZILIAN_PLATE_PATTERN = /^[A-Z]{3}[0-9]{4}$/;
const MERCOSUL_PLATE_PATTERN = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;

/**
 * Normalizes Brazilian legacy (ABC-1234) and Mercosul (ABC1D23) plates.
 * Empty input is permitted for vehicles awaiting plate confirmation.
 * @param {string | null | undefined} rawPlate
 * @returns {{ normalized: string | null, display: string }}
 */
export function normalizePlate(rawPlate) {
  if (!rawPlate || !rawPlate.trim()) {
    return { normalized: null, display: '' };
  }

  const cleaned = rawPlate.toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (OLD_BRAZILIAN_PLATE_PATTERN.test(cleaned)) {
    return {
      normalized: cleaned,
      display: `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`
    };
  }

  if (MERCOSUL_PLATE_PATTERN.test(cleaned)) {
    return {
      normalized: cleaned,
      display: cleaned
    };
  }

  throw new ValidationError(
    'INVALID_PLATE',
    'Placa inválida. Use o formato ABC-1234 ou ABC1D23.',
    { input: rawPlate }
  );
}