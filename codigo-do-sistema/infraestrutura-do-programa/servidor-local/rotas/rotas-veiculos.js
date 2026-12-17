export function registerVehicleRoutes(app, vehicleUseCases) {
  app.get('/api/v1/vehicles', async (request) => {
    const customerId = request.query?.customerId || null;
    const includeArchived = request.query?.includeArchived === 'true';
    const vehicles = vehicleUseCases.listVehicles({ customerId, includeArchived });
    return { vehicles };
  });

  app.post('/api/v1/vehicles', async (request, reply) => {
    const vehicle = vehicleUseCases.createVehicle(request.body || {});
    return reply.status(201).send({ vehicle });
  });

  app.patch('/api/v1/vehicles/:id', async (request) => {
    const vehicle = vehicleUseCases.updateVehicle(request.params.id, request.body || {});
    return { vehicle };
  });

  app.post('/api/v1/vehicles/:id/transfer', async (request) => {
    const vehicle = vehicleUseCases.transferVehicleOwner(request.params.id, request.body || {});
    return { vehicle };
  });

  app.post('/api/v1/vehicles/:id/archive', async (request) => {
    const archived = request.body?.archived !== false;
    const vehicle = vehicleUseCases.archiveVehicle(request.params.id, archived);
    return { vehicle };
  });

  app.delete('/api/v1/vehicles/:id', async (request, reply) => {
    vehicleUseCases.deleteVehicle(request.params.id);
    return reply.status(204).send();
  });

  app.get('/api/v1/vehicles/:id/history', async (request) => {
    return vehicleUseCases.getVehicleHistory(request.params.id);
  });
}