import { test, expect } from '@playwright/test';

test('updates workshop settings and displays read-only automatic backup status without manual controls', async ({
  page
}) => {
  await page.goto('/');

  // Home dashboard shows read-only automatic backup indicator and no manual backup reminder
  await expect(page.getByTestId('home-dashboard')).toBeVisible();
  await expect(page.getByTestId('auto-backup-badge')).toContainText('Backup automático diário ativo');
  await expect(page.getByTestId('backup-overdue-banner')).toHaveCount(0);

  // Navigate to Dados da Oficina
  await page.getByRole('button', { name: 'Dados da Oficina', exact: true }).click();
  await expect(page.getByTestId('workshop-settings-page')).toBeVisible();

  // Confirm manual backup controls are completely absent
  await expect(page.getByTestId('export-backup-btn')).toHaveCount(0);
  await expect(page.getByTestId('restore-backup-btn')).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.getByTestId('auto-backup-status-card')).toContainText('Backup automático ativo');

  // Update workshop phone and address for A4 receipts
  const settingsForm = page.getByTestId('workshop-settings-form');
  await settingsForm.getByLabel('Nome da Oficina *', { exact: true }).fill('Oficina Mecânica');
  await settingsForm
    .getByLabel('Telefone / WhatsApp da Oficina', { exact: true })
    .fill('(11) 94444-3333');
  await settingsForm
    .getByLabel('Endereço da Oficina', { exact: true })
    .fill('Rua da Bancada, 100');
  await settingsForm.getByRole('button', { name: 'Salvar Dados da Oficina', exact: true }).click();

  await expect(page.getByTestId('settings-feedback')).toContainText('Dados da oficina salvos');
});