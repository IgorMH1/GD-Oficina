export function registerSearchRoutes(app, globalSearchUseCase) {
  app.get('/api/v1/search', async (request) => {
    const query = request.query?.q || '';
    return globalSearchUseCase.execute(query);
  });
}