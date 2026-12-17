import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';

export function createGlobalSearchUseCase({ searchRepo }) {
  return {
    async execute(rawQuery) {
      const trimmed = typeof rawQuery === 'string' ? rawQuery.trim() : '';
      if (!trimmed) {
        return { vehicles: [], customers: [], orders: [] };
      }

      const normalizedText = buildSearchText(trimmed);
      const alphanumericPlate = trimmed.toUpperCase().replace(/[^A-Z0-9]/g, '');

      if (!normalizedText && !alphanumericPlate) {
        return { vehicles: [], customers: [], orders: [] };
      }

      return searchRepo.searchAll({ normalizedText, alphanumericPlate });
    }
  };
}