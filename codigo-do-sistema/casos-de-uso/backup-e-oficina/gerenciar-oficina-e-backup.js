import { validateWorkshopSettingsInput } from '../../regras-da-oficina/validadores/validador-oficina-e-backup.js';

export function createSettingsAndBackupUseCases({ dashboardSettingsRepo, backupService }) {
  return {
    async getSettingsAndBackupStatus() {
      const settings = await dashboardSettingsRepo.getSettings();
      const stats = await dashboardSettingsRepo.getDatabaseStats();
      const autoBackups = backupService.listAutoBackups();

      return {
        settings,
        stats,
        autoBackup: {
          active: true,
          retentionDays: 7,
          count: autoBackups.length,
          latestFileName: autoBackups[0]?.fileName || null,
          latestCreatedAt: autoBackups[0]?.createdAt || null
        }
      };
    },

    async updateSettings(input) {
      const validated = validateWorkshopSettingsInput(input);
      return dashboardSettingsRepo.updateSettings({
        ...validated,
        updatedAt: new Date().toISOString()
      });
    }
  };
}