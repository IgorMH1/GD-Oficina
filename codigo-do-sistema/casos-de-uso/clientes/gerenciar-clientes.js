import { ConflictError, NotFoundError } from '../../regras-da-oficina/erros/erros-do-sistema.js';
import { generateId } from '../../regras-da-oficina/utilitarios/gerador-de-id.js';
import { buildSearchText } from '../../regras-da-oficina/utilitarios/normalizador-de-busca.js';
import { validateCustomerInput } from '../../regras-da-oficina/validadores/validador-cliente-veiculo.js';

export function createCustomerUseCases({ customerRepo, vehicleRepo }) {
  return {
    async listCustomers({ q = '', includeArchived = false } = {}) {
      const searchTerm = buildSearchText(q);
      return customerRepo.list({ searchTerm, includeArchived });
    },

    async getCustomerWithVehicles(customerId) {
      const customer = await customerRepo.findById(customerId);
      if (!customer) {
        throw new NotFoundError('Cliente não encontrado.');
      }

      const vehicles = await vehicleRepo.list({ customerId, includeArchived: true });
      return { customer, vehicles };
    },

    async createCustomer(input) {
      const validated = validateCustomerInput(input);
      const now = new Date().toISOString();

      return customerRepo.create({
        id: generateId(),
        ...validated,
        createdAt: now,
        updatedAt: now
      });
    },

    async updateCustomer(customerId, input) {
      const existing = await customerRepo.findById(customerId);
      if (!existing) {
        throw new NotFoundError('Cliente não encontrado.');
      }

      const mergedInput = {
        fullName: input.fullName !== undefined ? input.fullName : existing.fullName,
        nickname: input.nickname !== undefined ? input.nickname : existing.nickname,
        phone: input.phone !== undefined ? input.phone : existing.phone,
        notes: input.notes !== undefined ? input.notes : existing.notes
      };

      const validated = validateCustomerInput(mergedInput);
      return customerRepo.update({
        id: customerId,
        ...validated,
        updatedAt: new Date().toISOString()
      });
    },

    async archiveCustomer(customerId, archived) {
      const existing = await customerRepo.findById(customerId);
      if (!existing) {
        throw new NotFoundError('Cliente não encontrado.');
      }

      return customerRepo.setArchived(customerId, Boolean(archived), new Date().toISOString());
    },

    async deleteCustomer(customerId) {
      const existing = await customerRepo.findById(customerId);
      if (!existing) {
        throw new NotFoundError('Cliente não encontrado.');
      }

      if (await customerRepo.hasLinkedServiceOrders(customerId)) {
        throw new ConflictError(
          'ARCHIVE_ONLY_ALLOWED',
          'Este cadastro já tem serviços registrados. Use a opção Arquivar.'
        );
      }

      if (await customerRepo.hasLinkedVehicles(customerId)) {
        throw new ConflictError(
          'ARCHIVE_ONLY_ALLOWED',
          'Este cliente possui veículos vinculados. Arquive o cadastro ou transfira os carros primeiro.'
        );
      }

      await customerRepo.deletePermanently(customerId);
    }
  };
}