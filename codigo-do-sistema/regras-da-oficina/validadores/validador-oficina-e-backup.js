import { ValidationError } from '../erros/erros-do-sistema.js';

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateWorkshopSettingsInput(input) {
  const workshopName = cleanText(input?.workshopName);
  if (!workshopName) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Informe o nome da oficina para aparecer nos orçamentos e recibos.'
    );
  }

  return {
    workshopName,
    phone: cleanText(input?.phone),
    address: cleanText(input?.address)
  };
}