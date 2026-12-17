import { describe, it, expect } from 'vitest';
import { normalizePlate } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/formatador-de-placa.js';
import { buildSearchText } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/normalizador-de-busca.js';
import { calculateOrderTotalCents } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/calculador-de-servico.js';
import { generateId } from '../../codigo-do-sistema/regras-da-oficina/utilitarios/gerador-de-id.js';
import { ValidationError } from '../../codigo-do-sistema/regras-da-oficina/erros/erros-do-sistema.js';

describe('Regras da Oficina — Etapa 0', () => {
  describe('normalizePlate', () => {
    it('normalizes legacy Brazilian plates with or without hyphen', () => {
      const result = normalizePlate(' abc-1234 ');
      expect(result).toEqual({ normalized: 'ABC1234', display: 'ABC-1234' });
    });

    it('normalizes Mercosul plates to uppercase without separators', () => {
      const result = normalizePlate('fgh 4j12');
      expect(result).toEqual({ normalized: 'FGH4J12', display: 'FGH4J12' });
    });

    it('returns null normalized value when plate is blank', () => {
      const result = normalizePlate('   ');
      expect(result).toEqual({ normalized: null, display: '' });
    });

    it('throws ValidationError with INVALID_PLATE for malformed plates', () => {
      expect(() => normalizePlate('123-ABCD')).toThrow(ValidationError);
      try {
        normalizePlate('123-ABCD');
      } catch (error) {
        expect(error.code).toBe('INVALID_PLATE');
        expect(error.httpStatus).toBe(400);
      }
    });
  });

  describe('buildSearchText', () => {
    it('removes accents, extra spaces and lowercases text', () => {
      const result = buildSearchText('José   da Silva', 'São Jorge', 'Óleo 5W30');
      expect(result).toBe('jose da silva sao jorge oleo 5w30');
    });
  });

  describe('calculateOrderTotalCents', () => {
    it('computes exact integer cents total and floors at zero', () => {
      const regularTotal = calculateOrderTotalCents({
        laborItems: [{ priceCents: 15000 }],
        partItems: [
          { quantity: 2, unitPriceCents: 12000 },
          { quantity: 1, unitPriceCents: 4500 }
        ],
        discountCents: 3500
      });

      const discountedFloor = calculateOrderTotalCents({
        laborItems: [{ priceCents: 10000 }],
        partItems: [],
        discountCents: 25000
      });

      expect(regularTotal.totalCents).toBe(40000);
      expect(discountedFloor.totalCents).toBe(0);
    });
  });

  describe('generateId', () => {
    it('generates unique valid UUIDv7 strings', () => {
      const firstId = generateId();
      const secondId = generateId();
      const uuidV7Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

      expect(firstId).toMatch(uuidV7Regex);
      expect(secondId).toMatch(uuidV7Regex);
      expect(firstId).not.toBe(secondId);
    });
  });
});