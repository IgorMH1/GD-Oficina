export function registerInventoryRoutes(app, inventoryUseCases) {
  app.get('/api/v1/inventory-parts', async (request) => {
    const q = request.query?.q || '';
    const lowStockOnly = request.query?.lowStockOnly === 'true';
    const includeArchived = request.query?.includeArchived === 'true';
    const parts = await inventoryUseCases.listParts({ q, lowStockOnly, includeArchived });
    return { parts };
  });

  app.get('/api/v1/inventory-parts/:id', async (request) => {
    return inventoryUseCases.getPartDetails(request.params.id);
  });

  app.post('/api/v1/inventory-parts', async (request, reply) => {
    const part = await inventoryUseCases.createPart(request.body || {});
    return reply.status(201).send({ part });
  });

  app.patch('/api/v1/inventory-parts/:id', async (request) => {
    const part = await inventoryUseCases.updatePart(request.params.id, request.body || {});
    return { part };
  });

  app.post('/api/v1/inventory-parts/:id/archive', async (request) => {
    const archived = request.body?.archived !== false;
    const part = await inventoryUseCases.archivePart(request.params.id, archived);
    return { part };
  });

  app.post('/api/v1/inventory-parts/:id/movements', async (request, reply) => {
    const result = await inventoryUseCases.recordManualMovement(
      request.params.id,
      request.body || {}
    );
    return reply.status(201).send(result);
  });
}