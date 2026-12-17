import { describe, it, expect } from 'vitest';
import {
  classifyStockAlert,
  validateInventoryPartInput,
  validateManualMovementInput,
  validateSpecialtyInput,
  validateSupplierInput
} from '../../codigo-do-sistema/regras-da-oficina/validadores/validador-fornecedor-estoque.js';
import { ValidationError } from '../../codigo-do-sistema/regras-da-oficina/erros/erros-do-sistema.js';

describe('Validadores de Fornecedores e Estoque — V1.2', () => {
  it('classifies stock alerts accurately for zero, low and healthy quantities', () => {
    expect(classifyStockAlert(0, 2)).toBe('OUT_OF_STOCK');
    expect(classifyStockAlert(2, 2)).toBe('LOW');
    expect(classifyStockAlert(3, 2)).toBe('OK');
  });

  it('validates custom specialty trimming extra spaces and rejecting blank values', () => {
    const specialty = validateSpecialtyInput({ name: '  Injeção   Eletrônica  ' });

    expect(specialty).toEqual({
      name: 'Injeção Eletrônica',
      nameNormalized: 'injecao eletronica'
    });

    expect(() => validateSpecialtyInput({ name: '   ' })).toThrow(ValidationError);
  });

  it('validates supplier requiring companyName and deduplicates specialties ignoring case/accents', () => {
    const supplier = validateSupplierInput({
      companyName: '  Autopeças São Jorge ',
      contactName: 'Carlos',
      phonePrimary: '(11) 99999-0000',
      specialties: ['Freios', 'freios', 'Elétrica', 'eletrica', 'Motor']
    });

    expect(supplier.companyName).toBe('Autopeças São Jorge');
    expect(supplier.specialties).toEqual(['Freios', 'Elétrica', 'Motor']);
    expect(supplier.searchText).toContain('autopecas sao jorge');
    expect(supplier.searchText).toContain('freios');
  });

  it('validates inventory part with optional category and without requiring removed legacy fields', () => {
    const part = validateInventoryPartInput({
      name: 'Pastilha Dianteira Uno',
      category: '  Freios  ',
      quantityOnHand: 0,
      costPriceCents: 4500
    });

    expect(part.category).toBe('Freios');
    expect(part.minQuantity).toBe(1);
    expect(part.quantityOnHand).toBe(0);
    expect(part.salePriceCents).toBe(0);
    expect(part.searchText).toContain('freios');
  });

  it('rejects negative quantity on purchase entry and zero delta on manual adjust', () => {
    expect(() =>
      validateManualMovementInput({ movementType: 'IN_PURCHASE', quantityDelta: -2 })
    ).toThrow(ValidationError);

    expect(() =>
      validateManualMovementInput({ movementType: 'MANUAL_ADJUST', quantityDelta: 0 })
    ).toThrow(ValidationError);
  });
});