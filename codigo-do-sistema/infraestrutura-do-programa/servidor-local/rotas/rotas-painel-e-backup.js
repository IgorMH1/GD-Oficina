export function registerDashboardAndBackupRoutes(
  app,
  { dashboardUseCase, settingsAndBackupUseCases }
) {
  app.get('/api/v1/dashboard', async () => {
    return dashboardUseCase.execute();
  });

  app.get('/api/v1/settings', async () => {
    return settingsAndBackupUseCases.getSettingsAndBackupStatus();
  });

  app.patch('/api/v1/settings', async (request) => {
    const settings = await settingsAndBackupUseCases.updateSettings(request.body || {});
    return { settings };
  });
}