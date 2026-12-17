import { test, expect } from '@playwright/test';

test('V1.2+: adds and removes supplier specialty safely with filter reset, groups stock by category and opens floating quantity modal', async ({
  page
}) => {
  const suffix = String(Date.now()).slice(-4);
  const customSpecialty = `Escapamento ${suffix}`;
  const supplierName = `Autopeças São Jorge ${suffix}`;
  const categorizedPartName = `Pastilha Dianteira Uno ${suffix}`;
  const uncategorizedPartName = `Abraçadeira Avulsa ${suffix}`;

  // 1. Add a custom specialty in Fornecedores and confirm remove button exists for both default and custom items
  await page.goto('/');
  await page.getByRole('button', { name: 'Fornecedores', exact: true }).click();
  await expect(page.getByTestId('remove-specialty-Freios')).toBeVisible();

  const specialtyForm = page.getByTestId('add-specialty-form');
  await specialtyForm
    .getByLabel('Novo tipo de peça ou especialidade', { exact: true })
    .fill(customSpecialty);
  await page.getByTestId('add-specialty-btn').click();

  await expect(page.getByTestId('supplier-filter-chips')).toContainText(customSpecialty);

  await page.reload();
  await page.getByRole('button', { name: 'Fornecedores', exact: true }).click();
  await expect(page.getByTestId('supplier-filter-chips')).toContainText(customSpecialty);

  // 2. Register a supplier using both default ('Freios') and custom specialty
  await page.getByTestId('new-supplier-btn').click();
  const supplierForm = page.getByTestId('supplier-form');
  await supplierForm.getByLabel('Nome da Loja / Fornecedor *', { exact: true }).fill(supplierName);
  await supplierForm.getByLabel('Nome do Vendedor (opcional)', { exact: true }).fill('Carlos');
  await supplierForm
    .getByLabel('Telefone / WhatsApp Principal', { exact: true })
    .fill('(11) 99999-0000');
  await supplierForm.getByRole('button', { name: 'Freios', exact: true }).click();
  await supplierForm.getByRole('button', { name: customSpecialty, exact: true }).click();
  await supplierForm.getByRole('button', { name: 'Salvar Fornecedor', exact: true }).click();

  await expect(page.getByTestId('suppliers-list')).toContainText(supplierName);

  // 3. Activate filter on the custom specialty, then remove it via × button
  const filterChips = page.getByTestId('supplier-filter-chips');
  await filterChips.getByRole('button', { name: customSpecialty, exact: true }).click();
  await expect(filterChips.getByRole('button', { name: customSpecialty, exact: true })).toHaveClass(
    /filter-chip--active/
  );

  await page.getByTestId(`remove-specialty-${customSpecialty}`).click();

  // Confirmation modal informs linked supplier count
  const confirmDialog = page.getByRole('dialog');
  await expect(confirmDialog).toContainText(customSpecialty);
  await expect(confirmDialog).toContainText('1 fornecedor(es)');
  await confirmDialog.getByRole('button', { name: 'Sim, remover', exact: true }).click();

  // Active filter resets to 'Todas', specialty disappears, and supplier stays intact without the removed tag
  await expect(filterChips.getByRole('button', { name: 'Todas', exact: true })).toHaveClass(
    /filter-chip--active/
  );
  await expect(filterChips).not.toContainText(customSpecialty);
  await expect(page.getByTestId('specialties-removable-list')).not.toContainText(customSpecialty);
  await expect(page.getByTestId('suppliers-list')).toContainText(supplierName);
  await expect(page.getByTestId('suppliers-list')).not.toContainText(customSpecialty);

  // Confirm removed specialty is absent in supplier form and remains absent after reload
  await page.getByTestId('new-supplier-btn').click();
  await expect(page.getByTestId('supplier-form-specialties')).not.toContainText(customSpecialty);
  await page.getByTestId('supplier-form').getByRole('button', { name: 'Cancelar', exact: true }).click();

  await page.reload();
  await page.getByRole('button', { name: 'Fornecedores', exact: true }).click();
  await expect(page.getByTestId('supplier-filter-chips')).not.toContainText(customSpecialty);

  // 4. Open Estoque, confirm removed fields are absent and create categorized part
  await page.getByRole('button', { name: 'Estoque', exact: true }).click();
  await page.getByTestId('new-part-btn').click();

  const partForm = page.getByTestId('part-form');
  await expect(partForm.getByLabel(/Local na Prateleira/i)).toHaveCount(0);
  await expect(partForm.getByLabel(/Carros Compatíveis/i)).toHaveCount(0);
  await expect(partForm.getByLabel(/Preço de Venda/i)).toHaveCount(0);

  await partForm.getByLabel('Nome / Descrição da Peça *', { exact: true }).fill(categorizedPartName);
  await partForm
    .getByLabel('Categoria (ex.: Freios, Óleos e Filtros)', { exact: true })
    .fill('Freios');
  await partForm.getByLabel('Quantidade Atual', { exact: true }).fill('0');
  await partForm.getByLabel('Estoque Mínimo (aviso para comprar)', { exact: true }).fill('2');
  await partForm.getByLabel('Preço de Custo (R$)', { exact: true }).fill('45,00');
  await partForm
    .getByLabel('Fornecedor Habitual (onde costuma comprar)', { exact: true })
    .selectOption({ label: `${supplierName} — Carlos` });
  await partForm.getByRole('button', { name: 'Salvar Peça', exact: true }).click();

  await expect(page.getByTestId('part-detail-modal')).toBeVisible();
  await expect(page.getByTestId('part-focal-qty')).toHaveText('0');
  await expect(page.getByTestId('part-stock-badge')).toContainText('Sem estoque');
  await expect(page.getByTestId('preferred-supplier-box')).toContainText('(11) 99999-0000');

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('part-detail-modal')).toHaveCount(0);

  // 5. Create uncategorized part and verify grouping + low stock filter + replenishment
  await page.getByTestId('new-part-btn').click();
  const secondForm = page.getByTestId('part-form');
  await secondForm
    .getByLabel('Nome / Descrição da Peça *', { exact: true })
    .fill(uncategorizedPartName);
  await secondForm.getByLabel('Quantidade Atual', { exact: true }).fill('5');
  await secondForm.getByRole('button', { name: 'Salvar Peça', exact: true }).click();
  await page.getByTestId('close-part-modal-btn').click();

  await expect(page.getByTestId('category-group-Freios')).toContainText(categorizedPartName);
  await expect(page.getByTestId('category-group-Sem categoria')).toContainText(
    uncategorizedPartName
  );

  await page.getByTestId('low-stock-filter-btn').click();
  await expect(page.getByTestId('category-group-Freios')).toContainText(categorizedPartName);
  await expect(page.getByTestId('category-group-Sem categoria')).toHaveCount(0);

  await page.getByTestId('category-group-Freios').getByText(categorizedPartName).click();
  await expect(page.getByTestId('part-detail-modal')).toBeVisible();

  await page.getByTestId('stock-in-btn').click();
  const movementForm = page.getByTestId('movement-form');
  await movementForm.getByLabel('Quantidade *', { exact: true }).fill('4');
  await movementForm.getByRole('button', { name: 'Confirmar Movimentação', exact: true }).click();

  await expect(page.getByTestId('part-focal-qty')).toHaveText('4');
  await expect(page.getByTestId('part-stock-badge')).toContainText('Em dia — Saldo: 4');

  await page.getByTestId('close-part-modal-btn').click();
  await expect(page.getByTestId('inventory-list')).not.toContainText(categorizedPartName);
});