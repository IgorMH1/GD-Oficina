import { describe, it, expect } from 'vitest';
import {
  appendTransferNote,
  validateCustomerInput,
  validateVehicleInput
} from '../../codigo-do-sistema/regras-da-oficina/validadores/validador-cliente-veiculo.js';
import { ValidationError } from '../../codigo-do-sistema/regras-da-oficina/erros/erros-do-sistema.js';

describe('Validadores de Clientes e Veículos — Etapa 1', () => {
  it('validates customer requiring only fullName and builds accent-free searchText', () => {
    // Arrange & Act
    const customer = validateCustomerInput({
      fullName: '  José da Conceição  ',
      nickname: 'Zé do Pão',
      phone: '(11) 98888-1111'
    });

    // Assert
    expect(customer.fullName).toBe('José da Conceição');
    expect(customer.searchText).toBe('jose da conceicao ze do pao (11) 98888-1111');
  });

  it('rejects customer without fullName', () => {
    expect(() => validateCustomerInput({ fullName: '   ' })).toThrow(ValidationError);
  });

  it('accepts vehicle with model only (pending plate) or plate only', () => {
    const pendingPlateCar = validateVehicleInput({ model: 'Fiat Uno', lastMileageKm: '125000' });
    const plateOnlyCar = validateVehicleInput({ plate: 'abc1d23' });

    expect(pendingPlateCar.plateNormalized).toBeNull();
    expect(pendingPlateCar.lastMileageKm).toBe(125000);
    expect(plateOnlyCar.plateNormalized).toBe('ABC1D23');
    expect(plateOnlyCar.plateDisplay).toBe('ABC1D23');
  });

  it('rejects vehicle when both plate and model are blank', () => {
    expect(() => validateVehicleInput({ brand: 'Fiat' })).toThrow(ValidationError);
  });

  it('appends dated transfer log preserving existing notes', () => {
    const result = appendTransferNote('Carro sempre usa óleo sintético.', {
      previousOwnerName: 'Seu Roberto',
      newOwnerName: 'Carlos Junior',
      note: 'Vendido no bairro',
      dateIso: '2026-12-16T10:00:00.000Z'
    });

    expect(result).toBe(
      'Carro sempre usa óleo sintético.\n[16/12/2026] Transferido de Seu Roberto para Carlos Junior (Vendido no bairro).'
    );
  });
});