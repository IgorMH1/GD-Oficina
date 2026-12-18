export function maskPhoneBr(rawValue) {
  let digits = String(rawValue ?? '').replace(/\D/g, '');

  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }

  digits = digits.slice(0, 11);

  if (digits.length === 0) {
    return '';
  }
  if (digits.length <= 2) {
    return `(${digits}`;
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatPhoneDisplay(rawValue) {
  const text = String(rawValue ?? '').trim();
  if (!text) {
    return '';
  }
  const digits = text.replace(/\D/g, '');
  if (digits.length < 10) {
    return text;
  }
  return maskPhoneBr(text);
}

export function maskVehiclePlate(rawValue) {
  const clean = String(rawValue ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 7);

  if (clean.length <= 3) {
    return clean;
  }

  if (clean.length >= 5 && /[A-Z]/.test(clean[4])) {
    return clean;
  }

  return `${clean.slice(0, 3)}-${clean.slice(3)}`;
}

export function maskVehicleYear(rawValue) {
  return String(rawValue ?? '')
    .replace(/\D/g, '')
    .slice(0, 4);
}

export function maskMileageKm(rawValue) {
  const digits = String(rawValue ?? '')
    .replace(/\D/g, '')
    .slice(0, 7);

  if (!digits) {
    return '';
  }

  return Number(digits).toLocaleString('pt-BR');
}

export function parseMileageKm(rawValue) {
  const digits = String(rawValue ?? '').replace(/\D/g, '');
  if (!digits) {
    return null;
  }
  return Number(digits);
}

export function formatCentsToCurrencyInput(cents) {
  if (cents === undefined || cents === null || Number(cents) <= 0) {
    return '';
  }

  const formatted = (Number(cents) / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });

  return `R$ ${formatted}`;
}

export function maskCurrencyBr(rawValue) {
  const digits = String(rawValue ?? '')
    .replace(/\D/g, '')
    .slice(0, 11);

  if (!digits) {
    return '';
  }

  const cents = Number(digits);
  if (cents === 0) {
    return '';
  }

  return formatCentsToCurrencyInput(cents);
}