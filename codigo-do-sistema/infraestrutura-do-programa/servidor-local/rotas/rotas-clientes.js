export function registerCustomerRoutes(app, customerUseCases) {
  app.get('/api/v1/customers', async (request) => {
    const q = request.query?.q || '';
    const includeArchived = request.query?.includeArchived === 'true';
    const customers = await customerUseCases.listCustomers({ q, includeArchived });
    return { customers };
  });

  app.get('/api/v1/customers/:id', async (request) => {
    return customerUseCases.getCustomerWithVehicles(request.params.id);
  });

  app.post('/api/v1/customers', async (request, reply) => {
    const customer = await customerUseCases.createCustomer(request.body || {});
    return reply.status(201).send({ customer });
  });

  app.patch('/api/v1/customers/:id', async (request) => {
    const customer = await customerUseCases.updateCustomer(request.params.id, request.body || {});
    return { customer };
  });

  app.post('/api/v1/customers/:id/archive', async (request) => {
    const archived = request.body?.archived !== false;
    const customer = await customerUseCases.archiveCustomer(request.params.id, archived);
    return { customer };
  });

  app.delete('/api/v1/customers/:id', async (request, reply) => {
    await customerUseCases.deleteCustomer(request.params.id);
    return reply.status(204).send();
  });
}