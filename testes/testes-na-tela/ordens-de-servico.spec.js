import { test, expect } from '@playwright/test';

test('Fluxos 1 e 2: opens OS with inline customer/car, adds stock and on-demand parts + labor, delivers and views A4 receipt', async ({
  page
}) => {
  const suffix = String(Date.now()).slice(-4);
  const partName = `Pastilha Freio Uno ${suffix}`;
  const plateInput = `OSB-${suffix}`;

  // Given a stock part exists with quantity 3 (without sale price field in V1.2)
  await page.goto('/');
  await page.getByRole('button', { name: 'Estoque', exact: true }).click();
  await page.getByTestId('new-part-btn').click();
  const stockForm = page.getByTestId('part-form');
  await stockForm.getByLabel('Nome / Descrição da Peça *', { exact: true }).fill(partName);
  await stockForm
    .getByLabel('Categoria (ex.: Freios, Óleos e Filtros)', { exact: true })
    .fill('Freios');
  await stockForm.getByLabel('Quantidade Atual', { exact: true }).fill('3');
  await stockForm.getByRole('button', { name: 'Salvar Peça', exact: true }).click();
  await expect(page.getByTestId('part-detail-modal')).toBeVisible();
  await page.getByTestId('close-part-modal-btn').click();

  // When opening a new OS from Home using inline customer + car creation (Fluxo 1)
  await page.getByRole('button', { name: 'Início', exact: true }).click();
  await page.getByTestId('home-new-order-btn').click();
  await page.getByTestId('inline-register-btn').click();

  const inlineForm = page.getByTestId('inline-customer-vehicle-form');
  await inlineForm.getByLabel('Nome do Cliente *', { exact: true }).fill(`Dona Lúcia ${suffix}`);
  await inlineForm.getByLabel('Placa do Carro', { exact: true }).fill(plateInput);
  await inlineForm.getByLabel('Modelo do Carro', { exact: true }).fill('Fiat Uno 2012');

  const newOrderForm = page.getByTestId('new-order-form');
  await newOrderForm.getByLabel('Quilometragem de entrada (KM)', { exact: true }).fill('84200');
  await newOrderForm
    .getByLabel('O que o cliente pediu / problema relatado', { exact: true })
    .fill('Barulho na roda dianteira ao frear');
  await newOrderForm.getByRole('button', { name: 'Salvar Serviço', exact: true }).click();

  await expect(page.getByTestId('order-detail-page')).toBeVisible();

  // And adding a stock part (entering unit price manually on OS), an on-demand part and labor
  await page.getByTestId('add-part-btn').click();
  const partForm = page.getByTestId('order-part-form');
  await partForm
    .getByLabel('Escolha a Peça *', { exact: true })
    .selectOption({ label: `${partName} — Saldo: 3` });
  await partForm.getByLabel('Valor Unitário (R$) *', { exact: true }).fill('80,00');
  await partForm.getByRole('button', { name: 'Salvar Peça na OS', exact: true }).click();
  await expect(page.getByTestId('part-items-list')).toContainText(partName);

  await page.getByTestId('add-part-btn').click();
  const onDemandForm = page.getByTestId('order-part-form');
  await onDemandForm.getByRole('button', { name: 'Peça comprada fora', exact: true }).click();
  await onDemandForm
    .getByLabel('Nome da Peça Comprada Fora *', { exact: true })
    .fill('Par de disco freio ventilado');
  await onDemandForm.getByLabel('Valor Unitário (R$) *', { exact: true }).fill('240,00');
  await onDemandForm.getByRole('button', { name: 'Salvar Peça na OS', exact: true }).click();

  await page.getByTestId('add-labor-btn').click();
  const laborForm = page.getByTestId('labor-form');
  await laborForm
    .getByLabel('Descrição do Serviço *', { exact: true })
    .fill('Troca de pastilhas e discos');
  await laborForm.getByLabel('Valor (R$) *', { exact: true }).fill('150,00');
  await laborForm.getByRole('button', { name: 'Salvar Mão de Obra', exact: true }).click();

  // Total expected: 80 + 240 + 150 = R$ 470,00
  await expect(page.getByTestId('order-grand-total')).toContainText('470,00');

  // When marking Ready -> Delivered and opening the A4 receipt view
  await page.getByTestId('mark-ready-btn').click();
  await page.getByTestId('deliver-order-btn').click();
  await expect(page.getByTestId('order-status-badge')).toContainText('Entregue');

  await page.getByTestId('open-receipt-btn').click();
  await expect(page.getByTestId('receipt-sheet')).toContainText(plateInput);
  await expect(page.getByTestId('receipt-sheet')).toContainText('Par de disco freio ventilado');
  await expect(page.getByTestId('receipt-total-box')).toContainText('470,00');
});