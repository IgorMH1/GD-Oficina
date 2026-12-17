import { ConflictError, NotFoundError, ValidationError } from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import {
  appendTransferNote,
  validateVehicleInput
} from '../../regras-da-oficina/validadores/validador-cliente-veiculo.js';
import { runInTransaction } from '../../infraestrutura-do-programa/banco-de-dados/conexao-sqlite.js';

export function createVehicleUseCases({ db, customerRepo, vehicleRepo }) {
  function assertUniquePlate(plateNormalized, ignoreVehicleId = null) {
    if (!plateNormalized) {
      return;
    }

    const existing = vehicleRepo.findByPlateNormalized(plateNormalized);
    if (existing && existing.id !== ignoreVehicleId) {
      throw new ConflictError(
        'DUPLICATE_PLATE',
        'Esta placa já está cadastrada. Deseja abrir o carro existente?',
        {
          existingVehicleId: existing.id,
          existingCustomerId: existing.customerId,
          plateDisplay: existing.plateDisplay,
          ownerName: existing.ownerName
        }
      );
    }
  }

  return {
    listVehicles({ customerId = null, includeArchived = false } = {}) {
      return vehicleRepo.list({ customerId, includeArchived });
    },

    createVehicle(input) {
      const owner = customerRepo.findById(input?.customerId);
      if (!owner) {
        throw new NotFoundError('Cliente selecionado não foi encontrado.');
      }

      const validated = validateVehicleInput(input);
      assertUniquePlate(validated.plateNormalized);

      const now = new Date().toISOString();
      return vehicleRepo.create({
        id: generateId(),
        customerId: owner.id,
        ...validated,
        createdAt: now,
        updatedAt: now
      });
    },

    updateVehicle(vehicleId, input) {
      const existing = vehicleRepo.findById(vehicleId);
      if (!existing) {
        throw new NotFoundError('Veículo não encontrado.');
      }

      const mergedInput = {
        plate: input.plate !== undefined ? input.plate : existing.plateDisplay,
        brand: input.brand !== undefined ? input.brand : existing.brand,
        model: input.model !== undefined ? input.model : existing.model,
        year: input.year !== undefined ? input.year : existing.year,
        color: input.color !== undefined ? input.color : existing.color,
        engineInfo: input.engineInfo !== undefined ? input.engineInfo : existing.engineInfo,
        lastMileageKm: input.lastMileageKm !== undefined ? input.lastMileageKm : existing.lastMileageKm,
        notes: input.notes !== undefined ? input.notes : existing.notes
      };

      const validated = validateVehicleInput(mergedInput);
      assertUniquePlate(validated.plateNormalized, vehicleId);

      return vehicleRepo.update({
        id: vehicleId,
        ...validated,
        updatedAt: new Date().toISOString()
      });
    },

    transferVehicleOwner(vehicleId, { newCustomerId, note = '' }) {
      if (!newCustomerId) {
        throw new ValidationError('VALIDATION_ERROR', 'Selecione o novo proprietário do veículo.');
      }

      return runInTransaction(db, () => {
        const vehicle = vehicleRepo.findById(vehicleId);
        if (!vehicle) {
          throw new NotFoundError('Veículo não encontrado.');
        }

        if (vehicle.customerId === newCustomerId) {
          throw new ValidationError(
            'VALIDATION_ERROR',
            'O carro já pertence ao cliente selecionado.'
          );
        }

        const previousOwner = customerRepo.findById(vehicle.customerId);
        const newOwner = customerRepo.findById(newCustomerId);
        if (!newOwner) {
          throw new NotFoundError('Novo proprietário não encontrado.');
        }

        const now = new Date().toISOString();
        const updatedNotes = appendTransferNote(vehicle.notes, {
          previousOwnerName: previousOwner?.fullName || 'Dono anterior',
          newOwnerName: newOwner.fullName,
          note,
          dateIso: now
        });

        return vehicleRepo.transferOwner(vehicleId, newOwner.id, updatedNotes, now);
      });
    },

    archiveVehicle(vehicleId, archived) {
      const existing = vehicleRepo.findById(vehicleId);
      if (!existing) {
        throw new NotFoundError('Veículo não encontrado.');
      }

      return vehicleRepo.setArchived(vehicleId, Boolean(archived), new Date().toISOString());
    },

    deleteVehicle(vehicleId) {
      const existing = vehicleRepo.findById(vehicleId);
      if (!existing) {
        throw new NotFoundError('Veículo não encontrado.');
      }

      if (vehicleRepo.hasLinkedServiceOrders(vehicleId)) {
        throw new ConflictError(
          'ARCHIVE_ONLY_ALLOWED',
          'Este carro já tem serviços registrados. Use a opção Arquivar.'
        );
      }

      vehicleRepo.deletePermanently(vehicleId);
    },

    getVehicleHistory(vehicleId) {
      const vehicle = vehicleRepo.findById(vehicleId);
      if (!vehicle) {
        throw new NotFoundError('Veículo não encontrado.');
      }

      const owner = customerRepo.findById(vehicle.customerId);
      const orders = vehicleRepo.findHistoryOrders(vehicleId);

      return { vehicle, owner, orders };
    }
  };
}