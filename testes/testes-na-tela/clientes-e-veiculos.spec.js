import { test, expect } from '@playwright/test';

test('registers customer and vehicle, finds car by plate in global search and opens history', async ({
  page
}) => {
  const uniqueSuffix = String(Date.now()).slice(-4);
  const uniquePlateInput = `kjm-${uniqueSuffix}`;
  const expectedPlateDisplay = `KJM-${uniqueSuffix}`;

  // Given the user opens the offline app and goes to Clientes e Carros
  await page.goto('/');
  await page.getByRole('button', { name: 'Clientes e Carros', exact: true }).click();

  // When registering a new customer
  await page.getByTestId('new-customer-btn').click();
  const customerForm = page.getByTestId('customer-form');
  await customerForm.getByLabel('Nome do Cliente *', { exact: true }).fill(`Seu Antônio ${uniqueSuffix}`);
  await customerForm.getByLabel('Apelido (opcional)', { exact: true }).fill('Tonho');
  await customerForm.getByLabel('Telefone / WhatsApp (opcional)', { exact: true }).fill('(11) 97777-1234');
  await customerForm.getByRole('button', { name: 'Salvar Cliente', exact: true }).click();

  await expect(page.getByTestId('feedback-banner')).toContainText('Cliente salvo com sucesso');

  // And linking a vehicle with a lowercase legacy plate
  await page.getByTestId('add-vehicle-btn').click();
  const vehicleForm = page.getByTestId('vehicle-form');
  await vehicleForm.getByLabel('Placa (ABC-1234 ou ABC1D23)', { exact: true }).fill(uniquePlateInput);
  await vehicleForm.getByLabel('Marca', { exact: true }).fill('Volkswagen');
  await vehicleForm.getByLabel('Modelo', { exact: true }).fill('Gol G4');
  await vehicleForm.getByLabel('Última Quilometragem (KM)', { exact: true }).fill('98500');
  await vehicleForm.getByRole('button', { name: 'Salvar Carro', exact: true }).click();

  await expect(page.getByTestId('customer-vehicles-list')).toContainText(expectedPlateDisplay);

  // When returning to Home and searching by plate without hyphen
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByTestId('global-search-input').fill(`kjm${uniqueSuffix}`);

  const resultsPanel = page.getByTestId('global-search-results');
  await expect(resultsPanel).toContainText(expectedPlateDisplay);

  // Then clicking the search result opens the vehicle history directly
  await resultsPanel.getByRole('button', { name: new RegExp(expectedPlateDisplay) }).click();
  await expect(page.getByTestId('vehicle-history-card')).toContainText(expectedPlateDisplay);
});