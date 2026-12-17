export function registerSupplierRoutes(app, supplierUseCases) {
  app.get('/api/v1/suppliers', async (request) => {
    const q = request.query?.q || '';
    const specialty = request.query?.specialty || '';
    const includeArchived = request.query?.includeArchived === 'true';
    const suppliers = await supplierUseCases.listSuppliers({ q, specialty, includeArchived });
    return { suppliers };
  });

  app.get('/api/v1/suppliers/:id', async (request) => {
    const supplier = await supplierUseCases.getSupplier(request.params.id);
    return { supplier };
  });

  app.post('/api/v1/suppliers', async (request, reply) => {
    const supplier = await supplierUseCases.createSupplier(request.body || {});
    return reply.status(201).send({ supplier });
  });

  app.patch('/api/v1/suppliers/:id', async (request) => {
    const supplier = await supplierUseCases.updateSupplier(request.params.id, request.body || {});
    return { supplier };
  });

  app.post('/api/v1/suppliers/:id/archive', async (request) => {
    const archived = request.body?.archived !== false;
    const supplier = await supplierUseCases.archiveSupplier(request.params.id, archived);
    return { supplier };
  });

  app.get('/api/v1/supplier-specialties', async () => {
    const specialties = await supplierUseCases.listSpecialties();
    return { specialties };
  });

  app.post('/api/v1/supplier-specialties', async (request, reply) => {
    const specialty = await supplierUseCases.createSpecialty(request.body || {});
    return reply.status(201).send({ specialty });
  });

  app.patch('/api/v1/supplier-specialties/:id', async (request) => {
    const specialty = await supplierUseCases.renameSpecialty(request.params.id, request.body || {});
    return { specialty };
  });

  app.delete('/api/v1/supplier-specialties/:id', async (request) => {
    return supplierUseCases.deleteSpecialty(request.params.id);
  });
}