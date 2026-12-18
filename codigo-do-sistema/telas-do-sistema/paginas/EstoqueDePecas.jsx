import { useCallback, useEffect, useMemo, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { JanelaDeConfirmacao } from '../componentes/JanelaDeConfirmacao.jsx';
import {
  apiRequest,
  formatCurrencyFromCents,
  formatDatePtBr,
  parseReaisToCents
} from '../servicos/cliente-api.js';
import {
  formatCentsToCurrencyInput,
  formatPhoneDisplay,
  maskCurrencyBr
} from '../servicos/mascaras-de-entrada.js';

const DEFAULT_CATEGORIES = [
  'Óleos e Filtros',
  'Freios',
  'Suspensão',
  'Motor',
  'Elétrica',
  'Correias e Mangueiras',
  'Lâmpadas e Acessórios',
  'Geral'
];

const UNCATEGORIZED_LABEL = 'Sem categoria';

const EMPTY_PART_FORM = {
  name: '',
  category: '',
  partCode: '',
  quantityOnHand: '0',
  minQuantity: '1',
  costPriceReais: '',
  preferredSupplierId: ''
};

const ALERT_BADGE_MAP = {
  OUT_OF_STOCK: {
    label: 'Sem estoque',
    className: 'status-badge--error',
    focalClassName: 'quantity-focal-box--error'
  },
  LOW: {
    label: 'Acabando',
    className: 'status-badge--warning',
    focalClassName: 'quantity-focal-box--warning'
  },
  OK: {
    label: 'Em dia',
    className: 'status-badge--ok',
    focalClassName: 'quantity-focal-box--ok'
  }
};

const MOVEMENT_LABELS = {
  IN_PURCHASE: 'Entrada (Compra)',
  OUT_OS: 'Saída em OS',
  IN_OS_RETURN: 'Devolução de OS',
  MANUAL_ADJUST: 'Ajuste manual'
};

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function sortItems(items, sortConfig) {
  const { key, direction } = sortConfig;
  const factor = direction === 'asc' ? 1 : -1;

  return [...items].sort((a, b) => {
    if (key === 'partCode') {
      return (
        (a.partCode || '').localeCompare(b.partCode || '', 'pt-BR', { sensitivity: 'base' }) *
        factor
      );
    }
    if (key === 'minQuantity') {
      return (a.minQuantity - b.minQuantity) * factor;
    }
    if (key === 'quantityOnHand') {
      return (a.quantityOnHand - b.quantityOnHand) * factor;
    }
    if (key === 'costPriceCents') {
      return (a.costPriceCents - b.costPriceCents) * factor;
    }
    if (key === 'stockValueCents') {
      return (a.costPriceCents * a.quantityOnHand - b.costPriceCents * b.quantityOnHand) * factor;
    }
    return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) * factor;
  });
}

function groupPartsByCategory(partsList, sortConfig) {
  const groupsMap = new Map();

  for (const part of partsList) {
    const label = part.category && part.category.trim() ? part.category.trim() : UNCATEGORIZED_LABEL;
    if (!groupsMap.has(label)) {
      groupsMap.set(label, []);
    }
    groupsMap.get(label).push(part);
  }

  return Array.from(groupsMap.entries())
    .sort(([catA], [catB]) => {
      if (catA === UNCATEGORIZED_LABEL) {
        return 1;
      }
      if (catB === UNCATEGORIZED_LABEL) {
        return -1;
      }
      const order = catA.localeCompare(catB, 'pt-BR', { sensitivity: 'base' });
      return sortConfig.key === 'category' && sortConfig.direction === 'desc' ? -order : order;
    })
    .map(([categoryName, items]) => ({
      categoryName,
      items: sortItems(items, sortConfig)
    }));
}

export function EstoqueDePecas() {
  const [parts, setParts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [filterField, setFilterField] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [sortConfig, setSortConfig] = useState({ key: 'name', direction: 'asc' });

  const [selectedPartId, setSelectedPartId] = useState(null);
  const [selectedDetails, setSelectedDetails] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const [partFormMode, setPartFormMode] = useState(null);
  const [editingPartId, setEditingPartId] = useState(null);
  const [partForm, setPartForm] = useState(EMPTY_PART_FORM);

  const [movementMode, setMovementMode] = useState(null);
  const [movementQty, setMovementQty] = useState('1');
  const [movementNewCostReais, setMovementNewCostReais] = useState('');
  const [movementReason, setMovementReason] = useState('');

  const [confirmState, setConfirmState] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadParts = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterField === 'all' && searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    if (lowStockOnly) {
      params.set('lowStockOnly', 'true');
    }
    if (showArchived) {
      params.set('includeArchived', 'true');
    }

    const data = await apiRequest(`/api/v1/inventory-parts?${params.toString()}`);
    setParts(data.parts);
  }, [filterField, searchQuery, lowStockOnly, showArchived]);

  const loadSuppliers = useCallback(async () => {
    const data = await apiRequest('/api/v1/suppliers');
    setSuppliers(data.suppliers);
  }, []);

  const loadPartDetails = useCallback(async (partId) => {
    if (!partId) {
      setSelectedDetails(null);
      return;
    }
    const data = await apiRequest(`/api/v1/inventory-parts/${partId}`);
    setSelectedDetails(data);
  }, []);

  useEffect(() => {
    loadParts().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadParts]);

  useEffect(() => {
    loadSuppliers().catch(() => {});
  }, [loadSuppliers]);

  useEffect(() => {
    if (!isDetailModalOpen && !confirmState) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (confirmState) {
        setConfirmState(null);
        return;
      }
      setIsDetailModalOpen(false);
      setMovementMode(null);
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDetailModalOpen, confirmState]);

  const filteredParts = useMemo(() => {
    const term = normalizeText(searchQuery);
    if (!term || filterField === 'all') {
      return parts;
    }

    return parts.filter((part) => {
      if (filterField === 'name') {
        return normalizeText(part.name).includes(term);
      }
      if (filterField === 'partCode') {
        return normalizeText(part.partCode).includes(term);
      }
      if (filterField === 'category') {
        return normalizeText(part.category || UNCATEGORIZED_LABEL).includes(term);
      }
      return true;
    });
  }, [parts, filterField, searchQuery]);

  const groupedCategories = useMemo(
    () => groupPartsByCategory(filteredParts, sortConfig),
    [filteredParts, sortConfig]
  );

  const categorySuggestions = useMemo(() => {
    const merged = new Set(DEFAULT_CATEGORIES);
    for (const part of parts) {
      if (part.category && part.category.trim()) {
        merged.add(part.category.trim());
      }
    }
    return Array.from(merged).sort((a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }));
  }, [parts]);

  function handleSortColumn(columnKey) {
    setSortConfig((prev) => ({
      key: columnKey,
      direction: prev.key === columnKey && prev.direction === 'asc' ? 'desc' : 'asc'
    }));
  }

  function renderSortSymbol(columnKey) {
    if (sortConfig.key !== columnKey) {
      return '⇅';
    }
    return sortConfig.direction === 'asc' ? '↑' : '↓';
  }

  async function handleOpenPartModal(partId) {
    setFeedback(null);
    setMovementMode(null);
    setSelectedPartId(partId);
    try {
      await loadPartDetails(partId);
      setIsDetailModalOpen(true);
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  function handleClosePartModal() {
    setIsDetailModalOpen(false);
    setMovementMode(null);
  }

  async function handleSavePart(event) {
    event.preventDefault();
    setFeedback(null);

    const costPriceCents = parseReaisToCents(partForm.costPriceReais);
    if (costPriceCents < 0) {
      setFeedback({
        type: 'error',
        text: 'Informe um preço de custo válido em reais (ex.: R$ 45,50).'
      });
      return;
    }

    const payload = {
      name: partForm.name,
      category: partForm.category,
      partCode: partForm.partCode,
      minQuantity: Number(partForm.minQuantity || 0),
      costPriceCents,
      preferredSupplierId: partForm.preferredSupplierId || null
    };

    if (partFormMode === 'create') {
      payload.quantityOnHand = Number(partForm.quantityOnHand || 0);
    }

    try {
      let saved;
      if (partFormMode === 'edit' && editingPartId) {
        const result = await apiRequest(`/api/v1/inventory-parts/${editingPartId}`, {
          method: 'PATCH',
          body: payload
        });
        saved = result.part;
      } else {
        const result = await apiRequest('/api/v1/inventory-parts', {
          method: 'POST',
          body: payload
        });
        saved = result.part;
      }

      setPartFormMode(null);
      setEditingPartId(null);
      setPartForm(EMPTY_PART_FORM);
      setSelectedPartId(saved.id);
      await loadParts();
      await loadPartDetails(saved.id);
      setIsDetailModalOpen(true);
      setFeedback({ type: 'success', text: 'Peça salva no estoque com sucesso.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleSubmitMovement(event) {
    event.preventDefault();
    if (!selectedPartId || !movementMode) {
      return;
    }

    setFeedback(null);
    const parsedQty = Number(movementQty);
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      setFeedback({ type: 'error', text: 'Informe uma quantidade inteira maior que zero.' });
      return;
    }

    const isPurchase = movementMode === 'in';
    const payload = {
      movementType: isPurchase ? 'IN_PURCHASE' : 'MANUAL_ADJUST',
      quantityDelta: isPurchase ? parsedQty : -parsedQty,
      reason: movementReason || (isPurchase ? 'Compra de reposição' : 'Ajuste de contagem')
    };

    if (isPurchase && movementNewCostReais.trim() !== '') {
      const parsedCost = parseReaisToCents(movementNewCostReais);
      if (parsedCost < 0) {
        setFeedback({ type: 'error', text: 'Preço de custo inválido.' });
        return;
      }
      payload.newCostPriceCents = parsedCost;
    }

    try {
      await apiRequest(`/api/v1/inventory-parts/${selectedPartId}/movements`, {
        method: 'POST',
        body: payload
      });

      setMovementMode(null);
      setMovementQty('1');
      setMovementNewCostReais('');
      setMovementReason('');
      await loadParts();
      await loadPartDetails(selectedPartId);
      setFeedback({
        type: 'success',
        text: isPurchase
          ? `Entrada de ${parsedQty} unidade(s) registrada.`
          : `Saída/ajuste de ${parsedQty} unidade(s) registrado.`
      });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleArchivePart(archived) {
    if (!selectedPartId) {
      return;
    }
    try {
      await apiRequest(`/api/v1/inventory-parts/${selectedPartId}/archive`, {
        method: 'POST',
        body: { archived }
      });
      setConfirmState(null);
      await loadParts();
      await loadPartDetails(selectedPartId);
      setFeedback({
        type: 'success',
        text: archived ? 'Peça arquivada.' : 'Peça reativada no estoque.'
      });
    } catch (error) {
      setConfirmState(null);
      setFeedback({ type: 'error', text: error.message });
    }
  }

  function handleStartEditFromModal() {
    if (!selectedDetails?.part) {
      return;
    }
    const part = selectedDetails.part;
    setPartForm({
      name: part.name,
      category: part.category || '',
      partCode: part.partCode || '',
      quantityOnHand: String(part.quantityOnHand),
      minQuantity: String(part.minQuantity),
      costPriceReais: formatCentsToCurrencyInput(part.costPriceCents),
      preferredSupplierId: part.preferredSupplierId || ''
    });
    setEditingPartId(part.id);
    setPartFormMode('edit');
    setIsDetailModalOpen(false);
    setMovementMode(null);
  }

  const activePart = selectedDetails?.part || null;
  const activeAlertMeta = activePart
    ? ALERT_BADGE_MAP[activePart.stockAlert] || ALERT_BADGE_MAP.OK
    : null;

  return (
    <div className="page-container inventory-page">
      <div className="page-header inventory-page-header">
        <div>
          <h2 className="page-title inventory-title">Inventário de Estoque</h2>
          <p className="inventory-breadcrumb">
            Início <span aria-hidden="true">›</span> <strong>Estoque de Peças</strong>
          </p>
        </div>
        <button
          type="button"
          className="inventory-primary-btn"
          data-testid="new-part-btn"
          onClick={() => {
            setFeedback(null);
            setEditingPartId(null);
            setPartForm(EMPTY_PART_FORM);
            setPartFormMode('create');
          }}
        >
          + Nova Peça
        </button>
      </div>

      {feedback && (
        <div
          className={`alert-banner alert-banner--${feedback.type}`}
          role="alert"
          data-testid="inventory-feedback"
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {partFormMode && (
        <form className="panel-card" onSubmit={handleSavePart} data-testid="part-form">
          <h3 className="card-title">
            {partFormMode === 'edit' ? 'Editar Peça' : 'Cadastrar Nova Peça no Estoque'}
          </h3>
          <div className="form-grid">
            <div className="form-grid--full">
              <label htmlFor="part-name" className="field-label">
                Nome / Descrição da Peça *
              </label>
              <input
                id="part-name"
                className="text-input"
                required
                placeholder="Ex.: Jogo de Pastilha Dianteira Uno"
                value={partForm.name}
                onChange={(event) => setPartForm({ ...partForm, name: event.target.value })}
              />
            </div>

            <div>
              <label htmlFor="part-category" className="field-label">
                Categoria (ex.: Freios, Óleos e Filtros)
              </label>
              <input
                id="part-category"
                list="inventory-category-suggestions"
                className="text-input"
                placeholder="Escolha ou digite uma categoria..."
                value={partForm.category}
                onChange={(event) => setPartForm({ ...partForm, category: event.target.value })}
              />
              <datalist id="inventory-category-suggestions">
                {categorySuggestions.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="part-code" className="field-label">
                Código / Referência (opcional)
              </label>
              <input
                id="part-code"
                className="text-input"
                value={partForm.partCode}
                onChange={(event) => setPartForm({ ...partForm, partCode: event.target.value })}
              />
            </div>

            {partFormMode === 'create' && (
              <div>
                <label htmlFor="part-qty" className="field-label">
                  Quantidade Atual
                </label>
                <input
                  id="part-qty"
                  type="number"
                  min="0"
                  className="text-input tabular-nums"
                  value={partForm.quantityOnHand}
                  onChange={(event) =>
                    setPartForm({ ...partForm, quantityOnHand: event.target.value })
                  }
                />
              </div>
            )}

            <div>
              <label htmlFor="part-min-qty" className="field-label">
                Estoque Mínimo (aviso para comprar)
              </label>
              <input
                id="part-min-qty"
                type="number"
                min="0"
                className="text-input tabular-nums"
                value={partForm.minQuantity}
                onChange={(event) => setPartForm({ ...partForm, minQuantity: event.target.value })}
              />
            </div>

            <div>
              <label htmlFor="part-cost" className="field-label">
                Preço de Custo (R$)
              </label>
              <input
                id="part-cost"
                type="text"
                inputMode="numeric"
                className="text-input tabular-nums"
                placeholder="R$ 0,00"
                value={partForm.costPriceReais}
                onChange={(event) =>
                  setPartForm({ ...partForm, costPriceReais: maskCurrencyBr(event.target.value) })
                }
              />
            </div>

            <div className="form-grid--full">
              <label htmlFor="part-supplier" className="field-label">
                Fornecedor Habitual (onde costuma comprar)
              </label>
              <select
                id="part-supplier"
                className="text-input"
                value={partForm.preferredSupplierId}
                onChange={(event) =>
                  setPartForm({ ...partForm, preferredSupplierId: event.target.value })
                }
              >
                <option value="">Nenhum fornecedor vinculado</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.companyName}
                    {supplier.contactName ? ` — ${supplier.contactName}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="button-row--split">
            <BotaoDeAcao
              label="Cancelar"
              variant="secondary"
              fullWidth={false}
              onClick={() => {
                setPartFormMode(null);
                setEditingPartId(null);
              }}
            />
            <BotaoDeAcao label="Salvar Peça" type="submit" variant="primary" fullWidth={false} />
          </div>
        </form>
      )}

      <section className="inventory-filter-wrapper" aria-label="Filtros do estoque">
        <div className="inventory-filter-tab">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M3 5a1 1 0 0 1 1-1h16a1 1 0 0 1 .78 1.62L14 13.8V19a1 1 0 0 1-.55.9l-2 1A1 1 0 0 1 10 20v-6.2L3.22 5.62A1 1 0 0 1 3 5Z" />
          </svg>
          <span>Filtros</span>
        </div>

        <div className="inventory-filter-card">
          <div className="inventory-filter-grid">
            <div>
              <label htmlFor="inventory-filter-field" className="field-label">
                Filtrar por
              </label>
              <select
                id="inventory-filter-field"
                className="text-input"
                value={filterField}
                onChange={(event) => setFilterField(event.target.value)}
              >
                <option value="all">Todos os campos</option>
                <option value="name">Nome da Peça</option>
                <option value="partCode">Código / Referência</option>
                <option value="category">Categoria</option>
              </select>
            </div>

            <div>
              <label htmlFor="inventory-search-input" className="field-label">
                Buscar no estoque
              </label>
              <div className="inventory-search-group">
                <input
                  id="inventory-search-input"
                  type="search"
                  className="text-input inventory-search-input"
                  placeholder="Digite nome, código ou categoria..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
                <span className="inventory-search-addon" aria-hidden="true">
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="inventory-table-card">
        <div className="inventory-table-topbar">
          <h3 className="inventory-table-heading">Itens do Estoque</h3>

          <div className="inventory-table-controls">
            <label className="inventory-inline-check">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
              <span>Mostrar peças arquivadas</span>
            </label>

            <button
              type="button"
              className={`inventory-toggle-btn ${
                lowStockOnly ? 'inventory-toggle-btn--active' : ''
              }`}
              data-testid="low-stock-filter-btn"
              onClick={() => setLowStockOnly((prev) => !prev)}
            >
              {lowStockOnly
                ? 'Mostrando só o que precisa comprar'
                : 'Mostrar só o que precisa comprar'}
            </button>
          </div>
        </div>

        <div className="inventory-results-meta tabular-nums">
          <span>
            Mostrando <strong>{filteredParts.length}</strong>{' '}
            {filteredParts.length === 1 ? 'resultado' : 'resultados'} em{' '}
            <strong>{groupedCategories.length}</strong>{' '}
            {groupedCategories.length === 1 ? 'categoria' : 'categorias'} — clique em qualquer linha
            para ver detalhes ou ajustar a quantidade.
          </span>
        </div>

        {groupedCategories.length === 0 ? (
          <div className="inventory-empty-state" data-testid="inventory-list">
            <p className="helper-text">
              {lowStockOnly
                ? 'Nenhuma peça em falta ou acabando no momento.'
                : 'Nenhuma peça encontrada no estoque.'}
            </p>
          </div>
        ) : (
          <div className="inventory-table-scroll" data-testid="inventory-list">
            <table className="inventory-table">
              <colgroup>
                <col style={{ width: '11%' }} />
                <col style={{ width: '27%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '8%' }} />
              </colgroup>

              <thead>
                <tr>
                  <th>
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSortColumn('partCode')}
                    >
                      <span>Cód. / Ref.</span>
                      <span className="sort-arrows">{renderSortSymbol('partCode')}</span>
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSortColumn('name')}
                    >
                      <span>Peça / Produto</span>
                      <span className="sort-arrows">{renderSortSymbol('name')}</span>
                    </button>
                  </th>
                  <th>
                    <button
                      type="button"
                      className="table-sort-btn"
                      onClick={() => handleSortColumn('category')}
                    >
                      <span>Categoria</span>
                      <span className="sort-arrows">{renderSortSymbol('category')}</span>
                    </button>
                  </th>
                  <th className="col-num">
                    <button
                      type="button"
                      className="table-sort-btn table-sort-btn--right"
                      onClick={() => handleSortColumn('minQuantity')}
                    >
                      <span>Est. Mínimo</span>
                      <span className="sort-arrows">{renderSortSymbol('minQuantity')}</span>
                    </button>
                  </th>
                  <th className="col-num">
                    <button
                      type="button"
                      className="table-sort-btn table-sort-btn--right"
                      onClick={() => handleSortColumn('quantityOnHand')}
                    >
                      <span>Quant. Saldo</span>
                      <span className="sort-arrows">{renderSortSymbol('quantityOnHand')}</span>
                    </button>
                  </th>
                  <th className="col-num">
                    <button
                      type="button"
                      className="table-sort-btn table-sort-btn--right"
                      onClick={() => handleSortColumn('costPriceCents')}
                    >
                      <span>Custo</span>
                      <span className="sort-arrows">{renderSortSymbol('costPriceCents')}</span>
                    </button>
                  </th>
                  <th className="col-num">
                    <button
                      type="button"
                      className="table-sort-btn table-sort-btn--right"
                      onClick={() => handleSortColumn('stockValueCents')}
                    >
                      <span>Vl. Saldo</span>
                      <span className="sort-arrows">{renderSortSymbol('stockValueCents')}</span>
                    </button>
                  </th>
                  <th className="col-actions">Ações</th>
                </tr>
              </thead>

              {groupedCategories.map((group) => (
                <tbody
                  key={group.categoryName}
                  className="inventory-category-tbody"
                  data-testid={`category-group-${group.categoryName}`}
                >
                  <tr className="inventory-category-row">
                    <td colSpan={8}>
                      <div className="inventory-category-bar">
                        <span className="inventory-category-label">{group.categoryName}</span>
                        <span className="inventory-category-count tabular-nums">
                          {group.items.length} {group.items.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                    </td>
                  </tr>

                  {group.items.map((part, index) => {
                    const badge = ALERT_BADGE_MAP[part.stockAlert] || ALERT_BADGE_MAP.OK;
                    const isLowOrZero = part.stockAlert !== 'OK';
                    const stockValueCents = part.costPriceCents * part.quantityOnHand;

                    return (
                      <tr
                        key={part.id}
                        className={`inventory-data-row ${
                          index % 2 === 1 ? 'inventory-data-row--striped' : ''
                        }`}
                        data-testid={`part-card-${part.id}`}
                        onClick={() => handleOpenPartModal(part.id)}
                      >
                        <td className="col-code tabular-nums">{part.partCode || '—'}</td>
                        <td className="col-product">
                          <span className="inventory-product-name">{part.name}</span>
                          {part.isArchived && (
                            <span
                              className="inventory-mini-pill status-badge--info"
                              style={{ marginLeft: 8 }}
                            >
                              Arquivada
                            </span>
                          )}
                        </td>
                        <td className="col-category">
                          <span className="inventory-category-chip">
                            {(part.category && part.category.trim()) || UNCATEGORIZED_LABEL}
                          </span>
                        </td>
                        <td className="col-num col-min tabular-nums">{part.minQuantity}</td>
                        <td className="col-num tabular-nums">
                          <div className="inventory-qty-cell">
                            <span
                              className={`inventory-qty-value ${
                                isLowOrZero ? 'inventory-qty-value--alert' : ''
                              }`}
                            >
                              {part.quantityOnHand}
                            </span>
                            <span className={`inventory-mini-pill ${badge.className}`}>
                              {badge.label}
                            </span>
                          </div>
                        </td>
                        <td className="col-num tabular-nums">
                          {formatCurrencyFromCents(part.costPriceCents)}
                        </td>
                        <td className="col-num tabular-nums">
                          {formatCurrencyFromCents(stockValueCents)}
                        </td>
                        <td className="col-actions">
                          <button
                            type="button"
                            className="inventory-row-action-btn"
                            aria-label={`Abrir detalhes de ${part.name}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleOpenPartModal(part.id);
                            }}
                          >
                            <span>Abrir</span>
                            <span aria-hidden="true">▾</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </section>

      {isDetailModalOpen && activePart && activeAlertMeta && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="part-modal-title"
          data-testid="part-detail-modal"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleClosePartModal();
            }
          }}
        >
          <div className="floating-detail-modal" data-testid="part-detail-card">
            <div className="floating-detail-header">
              <div>
                <span className="status-badge">
                  {activePart.category?.trim() || UNCATEGORIZED_LABEL}
                </span>
                <h3 id="part-modal-title" className="floating-detail-title">
                  {activePart.name}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Fechar detalhes da peça"
                data-testid="close-part-modal-btn"
                onClick={handleClosePartModal}
              >
                ✕ Fechar
              </button>
            </div>

            <div
              className={`quantity-focal-box ${activeAlertMeta.focalClassName}`}
              data-testid="quantity-focal-box"
            >
              <div>
                <span className="quantity-focal-label">Quantidade atual em estoque</span>
                <div className="quantity-focal-number tabular-nums" data-testid="part-focal-qty">
                  {activePart.quantityOnHand}
                </div>
              </div>
              <div className="quantity-focal-meta">
                <span
                  className={`status-badge ${activeAlertMeta.className}`}
                  data-testid="part-stock-badge"
                >
                  {activeAlertMeta.label} — Saldo: {activePart.quantityOnHand} (mínimo{' '}
                  {activePart.minQuantity})
                </span>
                <p className="helper-text tabular-nums" style={{ marginTop: 8 }}>
                  Estoque mínimo configurado: <strong>{activePart.minQuantity}</strong>
                </p>
              </div>
            </div>

            <div className="button-row--split">
              <div className="button-row-group">
                <BotaoDeAcao
                  label="+ Chegou Peça"
                  variant="success"
                  fullWidth={false}
                  testId="stock-in-btn"
                  onClick={() => {
                    setMovementMode('in');
                    setMovementQty('1');
                    setMovementNewCostReais(formatCentsToCurrencyInput(activePart.costPriceCents));
                    setMovementReason('Compra de reposição');
                  }}
                />
                <BotaoDeAcao
                  label="- Retirar / Ajustar"
                  variant="secondary"
                  fullWidth={false}
                  testId="stock-out-btn"
                  onClick={() => {
                    setMovementMode('out');
                    setMovementQty('1');
                    setMovementNewCostReais('');
                    setMovementReason('Ajuste de contagem');
                  }}
                />
                <BotaoDeAcao
                  label="Editar Peça"
                  variant="primary"
                  fullWidth={false}
                  testId="edit-part-btn"
                  onClick={handleStartEditFromModal}
                />
              </div>

              <div className="danger-zone-spacer">
                <BotaoDeAcao
                  label={activePart.isArchived ? 'Reativar Peça' : 'Arquivar Peça'}
                  variant={activePart.isArchived ? 'success' : 'danger'}
                  fullWidth={false}
                  onClick={() => {
                    if (activePart.isArchived) {
                      handleArchivePart(false);
                    } else {
                      setConfirmState({
                        title: 'Arquivar peça?',
                        message: `Deseja arquivar "${activePart.name}"?`,
                        confirmLabel: 'Sim, arquivar',
                        onConfirm: () => handleArchivePart(true)
                      });
                    }
                  }}
                />
              </div>
            </div>

            {movementMode && (
              <form
                className="subpanel-form"
                onSubmit={handleSubmitMovement}
                data-testid="movement-form"
              >
                <h4 className="card-title">
                  {movementMode === 'in'
                    ? 'Registrar Chegada de Peças (Entrada)'
                    : 'Registrar Retirada ou Ajuste (Saída)'}
                </h4>
                <div className="form-grid">
                  <div>
                    <label htmlFor="movement-qty" className="field-label">
                      Quantidade *
                    </label>
                    <input
                      id="movement-qty"
                      type="number"
                      min="1"
                      required
                      className="text-input tabular-nums"
                      value={movementQty}
                      onChange={(event) => setMovementQty(event.target.value)}
                    />
                  </div>

                  {movementMode === 'in' ? (
                    <div>
                      <label htmlFor="movement-cost" className="field-label">
                        Preço de Custo Atualizado (R$)
                      </label>
                      <input
                        id="movement-cost"
                        type="text"
                        inputMode="numeric"
                        placeholder="R$ 0,00"
                        className="text-input tabular-nums"
                        value={movementNewCostReais}
                        onChange={(event) =>
                          setMovementNewCostReais(maskCurrencyBr(event.target.value))
                        }
                      />
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="movement-reason-select" className="field-label">
                        Motivo
                      </label>
                      <select
                        id="movement-reason-select"
                        className="text-input"
                        value={movementReason}
                        onChange={(event) => setMovementReason(event.target.value)}
                      >
                        <option value="Ajuste de contagem">Ajuste de contagem</option>
                        <option value="Uso / Saída avulsa">Uso / Saída avulsa</option>
                        <option value="Peça com defeito">Peça com defeito</option>
                      </select>
                    </div>
                  )}

                  {movementMode === 'in' && (
                    <div className="form-grid--full">
                      <label htmlFor="movement-reason-text" className="field-label">
                        Observação (opcional)
                      </label>
                      <input
                        id="movement-reason-text"
                        className="text-input"
                        value={movementReason}
                        onChange={(event) => setMovementReason(event.target.value)}
                      />
                    </div>
                  )}
                </div>
                <div className="button-row--split">
                  <BotaoDeAcao
                    label="Cancelar"
                    variant="secondary"
                    fullWidth={false}
                    onClick={() => setMovementMode(null)}
                  />
                  <BotaoDeAcao
                    label="Confirmar Movimentação"
                    type="submit"
                    variant="primary"
                    fullWidth={false}
                  />
                </div>
              </form>
            )}

            <div className="info-grid">
              <p className="helper-text">
                <strong>Categoria:</strong> {activePart.category?.trim() || UNCATEGORIZED_LABEL}
              </p>
              <p className="helper-text">
                <strong>Código / Referência:</strong> {activePart.partCode || 'Não informado'}
              </p>
              <p className="helper-text tabular-nums">
                <strong>Preço de Custo:</strong>{' '}
                {formatCurrencyFromCents(activePart.costPriceCents)}
              </p>
              <p className="helper-text tabular-nums">
                <strong>Valor Total em Estoque:</strong>{' '}
                {formatCurrencyFromCents(activePart.costPriceCents * activePart.quantityOnHand)}
              </p>
            </div>

            <div className="supplier-shortcut-box" data-testid="preferred-supplier-box">
              <h4 className="section-subtitle">Onde costuma comprar</h4>
              {activePart.preferredSupplier ? (
                <>
                  <p>
                    <strong>{activePart.preferredSupplier.companyName}</strong>
                    {activePart.preferredSupplier.contactName
                      ? ` — Vendedor: ${activePart.preferredSupplier.contactName}`
                      : ''}
                  </p>
                  <p className="phone-highlight tabular-nums">
                    {formatPhoneDisplay(activePart.preferredSupplier.phonePrimary) ||
                      'Telefone não cadastrado'}
                  </p>
                  {activePart.preferredSupplier.notes && (
                    <p className="helper-text">{activePart.preferredSupplier.notes}</p>
                  )}
                </>
              ) : (
                <p className="helper-text">
                  Nenhum fornecedor habitual vinculado a esta peça. Clique em &quot;Editar
                  Peça&quot; para escolher uma autopeças.
                </p>
              )}
            </div>

            <div style={{ marginTop: 22 }} data-testid="movements-history-card">
              <h4 className="section-subtitle" style={{ marginBottom: 12 }}>
                Últimas Movimentações
              </h4>
              {selectedDetails.movements.length === 0 ? (
                <p className="helper-text">Nenhuma movimentação registrada ainda.</p>
              ) : (
                <div className="history-list">
                  {selectedDetails.movements.map((movement) => (
                    <div key={movement.id} className="history-item">
                      <div className="history-item-header">
                        <strong>
                          {MOVEMENT_LABELS[movement.movementType] || movement.movementType}
                        </strong>
                        <span className="tabular-nums">
                          <strong>
                            {movement.quantityDelta > 0
                              ? `+${movement.quantityDelta}`
                              : movement.quantityDelta}
                          </strong>{' '}
                          • {formatDatePtBr(movement.createdAt)}
                        </span>
                      </div>
                      {movement.reason && <p className="helper-text">{movement.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmState && (
        <JanelaDeConfirmacao
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}