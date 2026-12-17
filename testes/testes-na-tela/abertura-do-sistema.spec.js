import { test, expect } from '@playwright/test';

test('opens offline app with accessible buttons and connected local SQLite', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Oficina Mecânica', level: 1 })).toBeVisible();
  await expect(page.getByTestId('health-status')).toContainText('Banco local conectado');

  const firstNavButton = page.getByRole('button', { name: 'Início', exact: true });
  const box = await firstNavButton.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(52);
}); 