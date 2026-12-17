export function registerServiceOrderRoutes(app, serviceOrderUseCases) {
  app.get('/api/v1/service-orders', async (request) => {
    const statusGroup = request.query?.statusGroup || 'open';
    const q = request.query?.q || '';
    return serviceOrderUseCases.listOrders({ statusGroup, q });
  });

  app.get('/api/v1/service-orders/:id', async (request) => {
    return serviceOrderUseCases.getOrderDetails(request.params.id);
  });

  app.post('/api/v1/service-orders', async (request, reply) => {
    const order = await serviceOrderUseCases.openOrder(request.body || {});
    return reply.status(201).send({ order });
  });

  app.patch('/api/v1/service-orders/:id', async (request) => {
    return serviceOrderUseCases.updateOrder(request.params.id, request.body || {});
  });

  app.post('/api/v1/service-orders/:id/status', async (request) => {
    const body = request.body || {};
    return serviceOrderUseCases.transitionStatus(request.params.id, {
      targetStatus: body.targetStatus,
      allowZeroStockOverride: body.allowZeroStockOverride,
      returnPartItemIds: body.returnPartItemIds
    });
  });

  app.post('/api/v1/service-orders/:id/reopen', async (request) => {
    const order = await serviceOrderUseCases.reopenOrder(request.params.id, request.body || {});
    return { order };
  });

  app.post('/api/v1/service-orders/:id/labor', async (request, reply) => {
    const result = await serviceOrderUseCases.addLaborItem(request.params.id, request.body || {});
    return reply.status(201).send(result);
  });

  app.delete('/api/v1/service-orders/:id/labor/:itemId', async (request) => {
    return serviceOrderUseCases.removeLaborItem(request.params.id, request.params.itemId);
  });

  app.post('/api/v1/service-orders/:id/parts', async (request, reply) => {
    const result = await serviceOrderUseCases.addPartItem(request.params.id, request.body || {});
    return reply.status(201).send(result);
  });

  app.delete('/api/v1/service-orders/:id/parts/:itemId', async (request) => {
    const returnToStock = request.query?.returnToStock === 'true';
    return serviceOrderUseCases.removePartItem(request.params.id, request.params.itemId, {
      returnToStock
    });
  });
}