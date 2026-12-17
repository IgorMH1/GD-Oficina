export class ApiRequestError extends Error {
  constructor(code, message, status, details = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  let body = options.body;

  if (body !== undefined && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  const response = await fetch(url, {
    ...options,
    headers,
    body
  });

  if (response.status === 204) {
    return null;
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errorInfo = payload?.error || {};
    throw new ApiRequestError(
      errorInfo.code || 'INTERNAL_ERROR',
      errorInfo.message || 'Não foi possível concluir a operação.',
      response.status,
      errorInfo.details || {}
    );
  }

  return payload;
}

export function formatCurrencyFromCents(cents) {
  const value = Number(cents || 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function formatCentsForInput(cents) {
  if (cents === undefined || cents === null) {
    return '';
  }
  return (Number(cents) / 100).toFixed(2).replace('.', ',');
}

export function parseReaisToCents(rawValue) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return 0;
  }
  const normalized = String(rawValue)
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return -1;
  }
  return Math.round(parsed * 100);
}

export function formatDatePtBr(isoString) {
  if (!isoString) {
    return '-';
  }
  const datePart = isoString.slice(0, 10);
  const [year, month, day] = datePart.split('-');
  return `${day}/${month}/${year}`;
}   