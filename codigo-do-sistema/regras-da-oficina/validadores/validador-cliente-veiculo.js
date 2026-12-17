import { ValidationError } from '../erros/erros-do-sistema.js';
import { normalizePlate } from '../utilitarios/formatador-de-placa.js';
import { buildSearchText } from '../utilitarios/normalizador-de-busca.js';

function cleanOptionalText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function parseOptionalInteger(value, { fieldLabel, min, max }) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || (max !== undefined && parsed > max)) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      `${fieldLabel} inválido. Informe um número inteiro válido.`
    );
  }

  return parsed;
}

export function validateCustomerInput(input) {
  const fullName = cleanOptionalText(input?.fullName);
  if (!fullName) {
    throw new ValidationError('VALIDATION_ERROR', 'Informe o nome do cliente para salvar.');
  }

  const nickname = cleanOptionalText(input?.nickname);
  const phone = cleanOptionalText(input?.phone);
  const notes = cleanOptionalText(input?.notes);

  return {
    fullName,
    nickname,
    phone,
    notes,
    searchText: buildSearchText(fullName, nickname, phone)
  };
}

export function validateVehicleInput(input) {
  const { normalized: plateNormalized, display: plateDisplay } = normalizePlate(input?.plate);
  const brand = cleanOptionalText(input?.brand);
  const model = cleanOptionalText(input?.model);

  if (!plateNormalized && !model) {
    throw new ValidationError(
      'VALIDATION_ERROR',
      'Informe pelo menos a placa ou o modelo do carro.'
    );
  }

  const year = parseOptionalInteger(input?.year, {
    fieldLabel: 'Ano do veículo',
    min: 1900,
    max: 2100
  });

  const lastMileageKm = parseOptionalInteger(input?.lastMileageKm, {
    fieldLabel: 'Quilometragem (KM)',
    min: 0
  });

  const color = cleanOptionalText(input?.color);
  const engineInfo = cleanOptionalText(input?.engineInfo);
  const notes = cleanOptionalText(input?.notes);

  return {
    plateNormalized,
    plateDisplay,
    brand,
    model,
    year,
    color,
    engineInfo,
    lastMileageKm,
    notes,
    searchText: buildSearchText(plateNormalized, plateDisplay, brand, model, year, color)
  };
}

export function appendTransferNote(existingNotes, { previousOwnerName, newOwnerName, note, dateIso }) {
  const formattedDate = dateIso.slice(0, 10).split('-').reverse().join('/');
  const extraDetail = cleanOptionalText(note) ? ` (${cleanOptionalText(note)})` : '';
  const entry = `[${formattedDate}] Transferido de ${previousOwnerName} para ${newOwnerName}${extraDetail}.`;

  if (!existingNotes || !existingNotes.trim()) {
    return entry;
  }
  return `${existingNotes.trim()}\n${entry}`;
}