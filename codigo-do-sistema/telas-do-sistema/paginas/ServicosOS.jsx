import { useCallback, useEffect, useRef, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { ReciboOrdemDeServico } from './ReciboOrdemDeServico.jsx';
import {
  apiRequest,
  formatCurrencyFromCents,
  formatDatePtBr,
  parseReaisToCents
} from '../servicos/cliente-api.js';
import {
  formatCentsToCurrencyInput,
  formatPhoneDisplay,
  maskCurrencyBr,
  maskMileageKm,
  maskPhoneBr,
  maskVehiclePlate,
  maskVehicleYear,
  parseMileageKm
} from '../servicos/mascaras-de-entrada.js';

const STATUS_TABS = [
  { id: 'open', label: 'Em Aberto' },
  { id: 'quotes', label: 'Orçamentos' },
  { id: 'delivered', label: 'Entregues' },
  { id: 'cancelled', label: 'Cancelados' }
];

const STATUS_META = {
  QUOTE: { label: 'Orçamento', className: 'status-badge--info' },
  WAITING_PART: { label: 'Aguardando Peça', className: 'status-badge--warning' },
  IN_PROGRESS: { label: 'Fazendo', className: 'status-badge--primary' },
  READY: { label: 'Pronto', className: 'status-badge--ok' },
  DELIVERED: { label: 'Entregue', className: 'status-badge--ok' },
  CANCELLED: { label: 'Cancelado', className: 'status-badge--error' }
};

const EMPTY_INLINE_FORM = {
  fullName: '',
  phone: '',
  plate: '',
  brand: '',
  model: '',
  year: ''
};

const EMPTY_CREATE_FIELDS = {
  entryMileageKm: '',
  problemDescription: '',
  dueDate: '',
  initialStatus: 'IN_PROGRESS'
};

function isOrderOverdue(order) {
  if (!order.dueDate || order.status === 'DELIVERED' || order.status === 'CANCELLED') {
    return false;
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  return order.dueDate < todayIso;
}

export function ServicosOS({ initialOrderId, openNewOrderOnMount, onClearExternalAction }) {
  const [viewMode, setViewMode] = useState('list');
  const [statusGroup, setStatusGroup] = useState('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({ open: 0, quotes: 0, delivered: 0, cancelled: 0 });

  const [vehicleSearch, setVehicleSearch] = useState('');
  const [vehicleMatches, setVehicleMatches] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);
  const [inlineRegisterMode, setInlineRegisterMode] = useState(false);
  const [inlineForm, setInlineForm] = useState(EMPTY_INLINE_FORM);
  const [createFields, setCreateFields] = useState(EMPTY_CREATE_FIELDS);

  const [orderDetails, setOrderDetails] = useState(null);
  const [detailFields, setDetailFields] = useState({
    entryMileageKm: '',
    dueDate: '',
    problemDescription: '',
    internalNotes: '',
    discountReais: ''
  });
  const [saveIndicator, setSaveIndicator] = useState('');
  const autosaveTimerRef = useRef(null);

  const [showLaborForm, setShowLaborForm] = useState(false);
  const [laborForm, setLaborForm] = useState({ description: '', priceReais: '' });

  const [showPartForm, setShowPartForm] = useState(false);
  const [partTab, setPartTab] = useState('STOCK');
  const [stockPartSearch, setStockPartSearch] = useState('');
  const [catalogParts, setCatalogParts] = useState([]);
  const [partForm, setPartForm] = useState({
    inventoryPartId: '',
    partName: '',
    quantity: '1',
    unitPriceReais: '',
    unitCostReais: '',
    supplierNameOptional: ''
  });

  const [zeroStockModal, setZeroStockModal] = useState(null);
  const [cancelReturnModal, setCancelReturnModal] = useState(null);
  const [removePartModal, setRemovePartModal] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams({ statusGroup });
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    const data = await apiRequest(`/api/v1/service-orders?${params.toString()}`);
    setOrders(data.orders);
    setCounts(data.counts);
  }, [statusGroup, searchQuery]);

  const loadCatalogParts = useCallback(async (queryText = '') => {
    const params = new URLSearchParams();
    if (queryText.trim()) {
      params.set('q', queryText.trim());
    }
    const data = await apiRequest(`/api/v1/inventory-parts?${params.toString()}`);
    setCatalogParts(data.parts);
  }, []);

  const syncDetailFieldsFromOrder = useCallback((order) => {
    setDetailFields({
      entryMileageKm:
        order.entryMileageKm !== null && order.entryMileageKm !== undefined
          ? maskMileageKm(order.entryMileageKm)
          : '',
      dueDate: order.dueDate || '',
      problemDescription: order.problemDescription || '',
      internalNotes: order.internalNotes || '',
      discountReais:
        order.discountCents > 0 ? formatCentsToCurrencyInput(order.discountCents) : ''
    });
  }, []);

  const loadOrderDetails = useCallback(
    async (orderId) => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
      const data = await apiRequest(`/api/v1/service-orders/${orderId}`);
      setOrderDetails(data);
      syncDetailFieldsFromOrder(data.order);
      setSaveIndicator('');
      setShowLaborForm(false);
      setShowPartForm(false);
      setViewMode('detail');
    },
    [syncDetailFieldsFromOrder]
  );

  useEffect(() => {
    loadOrders().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadOrders]);

  useEffect(() => {
    if (!showPartForm || partTab !== 'STOCK') {
      return;
    }
    loadCatalogParts(stockPartSearch).catch(() => {});
  }, [showPartForm, partTab, stockPartSearch, loadCatalogParts]);

  useEffect(() => {
    if (viewMode !== 'create') {
      return undefined;
    }
    const trimmed = vehicleSearch.trim();
    if (!trimmed) {
      setVehicleMatches([]);
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest(`/api/v1/search?q=${encodeURIComponent(trimmed)}`);
        if (!cancelled) {
          setVehicleMatches(data.vehicles || []);
        }
      } catch {
        if (!cancelled) {
          setVehicleMatches([]);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [viewMode, vehicleSearch]);

  useEffect(() => {
    if (openNewOrderOnMount) {
      setFeedback(null);
      setSelectedVehicle(null);
      setInlineRegisterMode(false);
      setInlineForm(EMPTY_INLINE_FORM);
      setCreateFields(EMPTY_CREATE_FIELDS);
      setVehicleSearch('');
      setViewMode('create');
      onClearExternalAction();
      return;
    }

    if (initialOrderId) {
      loadOrderDetails(initialOrderId)
        .then(() => onClearExternalAction())
        .catch((error) => {
          setFeedback({ type: 'error', text: error.message });
          onClearExternalAction();
        });
    }
  }, [initialOrderId, openNewOrderOnMount, loadOrderDetails, onClearExternalAction]);

  useEffect(() => {
    if (!zeroStockModal && !removePartModal && !cancelReturnModal) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') {
        return;
      }
      if (zeroStockModal) {
        setZeroStockModal(null);
      } else if (removePartModal) {
        setRemovePartModal(null);
      } else if (cancelReturnModal) {
        setCancelReturnModal(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zeroStockModal, removePartModal, cancelReturnModal]);

  useEffect(() => {
    return () => {
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  async function handleCreateOrder(event) {
    event.preventDefault();
    setFeedback(null);

    if (!inlineRegisterMode && !selectedVehicle) {
      setFeedback({
        type: 'error',
        text: 'Escolha um carro já cadastrado ou clique em "+ Cadastrar carro e dono agora".'
      });
      return;
    }

    const payload = {
      entryMileageKm: parseMileageKm(createFields.entryMileageKm),
      problemDescription: createFields.problemDescription,
      dueDate: createFields.dueDate || null,
      initialStatus: createFields.initialStatus
    };

    if (inlineRegisterMode) {
      payload.newCustomerAndVehicle = {
        fullName: inlineForm.fullName,
        phone: inlineForm.phone,
        plate: inlineForm.plate,
        brand: inlineForm.brand,
        model: inlineForm.model,
        year: inlineForm.year === '' ? null : Number(inlineForm.year)
      };
    } else {
      payload.vehicleId = selectedVehicle.id;
    }

    try {
      const result = await apiRequest('/api/v1/service-orders', {
        method: 'POST',
        body: payload
      });

      setInlineForm(EMPTY_INLINE_FORM);
      setCreateFields(EMPTY_CREATE_FIELDS);
      setSelectedVehicle(null);
      setInlineRegisterMode(false);
      await loadOrders();
      await loadOrderDetails(result.order.id);
      setFeedback({
        type: 'success',
        text: `Serviço #${String(result.order.orderNumber).padStart(4, '0')} aberto com sucesso.`
      });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  function handleDetailFieldChange(field, value) {
    const nextFields = { ...detailFields, [field]: value };
    setDetailFields(nextFields);

    if (!orderDetails) {
      return;
    }

    const orderId = orderDetails.order.id;
    setSaveIndicator('Salvando...');

    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
    }

    autosaveTimerRef.current = setTimeout(async () => {
      const discountCents = parseReaisToCents(nextFields.discountReais);
      if (discountCents < 0) {
        setSaveIndicator('Desconto inválido');
        return;
      }

      try {
        const updated = await apiRequest(`/api/v1/service-orders/${orderId}`, {
          method: 'PATCH',
          body: {
            entryMileageKm: parseMileageKm(nextFields.entryMileageKm),
            dueDate: nextFields.dueDate || null,
            problemDescription: nextFields.problemDescription,
            internalNotes: nextFields.internalNotes,
            discountCents
          }
        });

        setOrderDetails((prev) =>
          prev ? { ...prev, order: updated.order, totals: updated.totals } : prev
        );
        setSaveIndicator('Salvo');
        loadOrders().catch(() => {});
      } catch (error) {
        setSaveIndicator('');
        setFeedback({ type: 'error', text: error.message });
      }
    }, 800);
  }

  async function handleAddLabor(event) {
    event.preventDefault();
    if (!orderDetails) {
      return;
    }

    const priceCents = parseReaisToCents(laborForm.priceReais);
    if (priceCents < 0) {
      setFeedback({ type: 'error', text: 'Informe um valor válido em reais (ex.: R$ 150,00).' });
      return;
    }

    setFeedback(null);
    try {
      await apiRequest(`/api/v1/service-orders/${orderDetails.order.id}/labor`, {
        method: 'POST',
        body: {
          description: laborForm.description,
          priceCents
        }
      });

      setLaborForm({ description: '', priceReais: '' });
      setShowLaborForm(false);
      await loadOrderDetails(orderDetails.order.id);
      await loadOrders();
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleRemoveLabor(itemId) {
    if (!orderDetails) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/api/v1/service-orders/${orderDetails.order.id}/labor/${itemId}`, {
        method: 'DELETE'
      });
await loadOrderDetails(orderDetails.order.id);
      await loadOrders();
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function submitPartItem(allowZeroStockOverride = false) {
    if (!orderDetails) {
      return;
    }

    const quantity = Number(partForm.quantity);
    const unitPriceCents = parseReaisToCents(partForm.unitPriceReais);
    if (!Number.isInteger(quantity) || quantity <= 0 || unitPriceCents < 0) {
      setFeedback({ type: 'error', text: 'Verifique a quantidade e o valor unitário da peça.' });
      return;
    }

    const payload = {
      partSource: partTab,
      quantity,
      unitPriceCents,
      allowZeroStockOverride
    };

    if (partTab === 'STOCK') {
      payload.inventoryPartId = partForm.inventoryPartId;
    } else {
      payload.partName = partForm.partName;
      payload.supplierNameOptional = partForm.supplierNameOptional;
      if (partForm.unitCostReais.trim() !== '') {
        const parsedCost = parseReaisToCents(partForm.unitCostReais);
        if (parsedCost >= 0) {
          payload.unitCostCents = parsedCost;
        }
      }
    }

    setFeedback(null);
    try {
      const result = await apiRequest(`/api/v1/service-orders/${orderDetails.order.id}/parts`, {
        method: 'POST',
        body: payload
      });

      setZeroStockModal(null);
      setShowPartForm(false);
      setPartForm({
        inventoryPartId: '',
        partName: '',
        quantity: '1',
        unitPriceReais: '',
        unitCostReais: '',
        supplierNameOptional: ''
      });
      await loadOrderDetails(orderDetails.order.id);
      await loadOrders();
      if (result.item?.stockDeducted) {
        setFeedback({
          type: 'success',
          text: `${result.item.quantity}× ${result.item.partNameSnapshot} baixada do estoque.`
        });
      }
    } catch (error) {
      if (error.code === 'INSUFFICIENT_STOCK_CONFIRM_REQUIRED') {
        setZeroStockModal({
          items: error.details?.items || [],
          onConfirm: () => submitPartItem(true)
        });
        return;
      }
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function executeRemovePart(item, returnToStock) {
    if (!orderDetails) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(
        `/api/v1/service-orders/${orderDetails.order.id}/parts/${item.id}?returnToStock=${
          returnToStock ? 'true' : 'false'
        }`,
        { method: 'DELETE' }
      );
      setRemovePartModal(null);
      await loadOrderDetails(orderDetails.order.id);
      await loadOrders();
    } catch (error) {
      setRemovePartModal(null);
      setFeedback({ type: 'error', text: error.message });
    }
  }

  function handleRemovePart(item) {
    if (item.stockDeducted) {
      setRemovePartModal(item);
      return;
    }
    executeRemovePart(item, false);
  }

  async function executeStatusTransition(targetStatus, extraPayload = {}) {
    if (!orderDetails) {
      return;
    }
    setFeedback(null);
    try {
      const result = await apiRequest(`/api/v1/service-orders/${orderDetails.order.id}/status`, {
        method: 'POST',
        body: { targetStatus, ...extraPayload }
      });

      setZeroStockModal(null);
      setCancelReturnModal(null);
      await loadOrderDetails(orderDetails.order.id);
      await loadOrders();

      if (result.deductedItems?.length > 0) {
        setFeedback({
          type: 'success',
          text: `Situação atualizada. ${result.deductedItems.length} item(ns) baixado(s) do estoque.`
        });
      } else if (result.returnedItems?.length > 0) {
        setFeedback({
          type: 'success',
          text: `Serviço cancelado e ${result.returnedItems.length} item(ns) devolvido(s) à prateleira.`
        });
      } else {
        setFeedback({ type: 'success', text: 'Situação do serviço atualizada.' });
      }
    } catch (error) {
      if (error.code === 'INSUFFICIENT_STOCK_CONFIRM_REQUIRED') {
        setZeroStockModal({
          items: error.details?.items || [],
          onConfirm: () =>
            executeStatusTransition(targetStatus, {
              ...extraPayload,
              allowZeroStockOverride: true
            })
        });
        return;
      }
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleReopenOrder() {
    if (!orderDetails) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/api/v1/service-orders/${orderDetails.order.id}/reopen`, {
        method: 'POST',
        body: { reason: 'Reaberta para correção' }
      });
      await loadOrderDetails(orderDetails.order.id);
      await loadOrders();
      setFeedback({ type: 'success', text: 'Serviço reaberto para edição.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  if (viewMode === 'receipt' && orderDetails) {
    return (
      <ReciboOrdemDeServico
        orderDetails={orderDetails}
        onBack={() => setViewMode('detail')}
      />
    );
  }

  if (viewMode === 'create') {
    return (
      <div className="page-container">
        <div className="page-header">
          <div>
            <h2 className="page-title">Abrir Novo Serviço (OS)</h2>
            <p className="helper-text">
              Escolha um carro já cadastrado ou cadastre o cliente e o carro na mesma tela.
            </p>
          </div>
          <BotaoDeAcao
            label="Voltar para Lista"
            variant="secondary"
            fullWidth={false}
            onClick={() => setViewMode('list')}
          />
        </div>

        {feedback && (
          <div className={`alert-banner alert-banner--${feedback.type}`} role="alert">
            <span>{feedback.text}</span>
          </div>
        )}

        <form className="panel-card" onSubmit={handleCreateOrder} data-testid="new-order-form">
          <h3 className="card-title">1. Qual é o carro?</h3>

          {!inlineRegisterMode ? (
            <div>
              <label htmlFor="os-vehicle-search" className="field-label">
                Digite a placa, modelo ou nome do dono
              </label>
              <input
                id="os-vehicle-search"
                type="search"
                className="text-input"
                placeholder="Ex.: ABC-1234, Gol, Seu Roberto..."
                value={vehicleSearch}
                onChange={(event) => {
                  setVehicleSearch(event.target.value);
                  setSelectedVehicle(null);
                }}
              />

              {selectedVehicle && (
                <div className="alert-banner alert-banner--success" style={{ marginTop: 12 }}>
                  <span>
                    Carro selecionado:{' '}
                    <strong>{selectedVehicle.plateDisplay || 'Placa pendente'}</strong> —{' '}
                    {[selectedVehicle.brand, selectedVehicle.model].filter(Boolean).join(' ')} (
                    {selectedVehicle.ownerName})
                  </span>
                  <BotaoDeAcao
                    label="Trocar carro"
                    variant="secondary"
                    fullWidth={false}
                    onClick={() => setSelectedVehicle(null)}
                  />
                </div>
              )}

              {!selectedVehicle && vehicleMatches.length > 0 && (
                <div className="entity-list" style={{ marginTop: 10 }}>
                  {vehicleMatches.map((vehicle) => (
                    <button
                      key={vehicle.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setSelectedVehicle(vehicle);
                        setVehicleMatches([]);
                        if (vehicle.lastMileageKm !== null) {
                          setCreateFields((prev) => ({
                            ...prev,
                            entryMileageKm: maskMileageKm(vehicle.lastMileageKm)
                          }));
                        }
                      }}
                    >
                      <span className="plate-tag tabular-nums">
                        {vehicle.plateDisplay || 'Placa pendente'}
                      </span>
                      <span>
                        {[vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(' ')} —{' '}
                        {vehicle.ownerName}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="button-row">
                <BotaoDeAcao
                  label="+ Cadastrar carro e dono agora"
                  variant="secondary"
                  fullWidth={false}
                  testId="inline-register-btn"
                  onClick={() => {
                    setInlineRegisterMode(true);
                    setSelectedVehicle(null);
                    setInlineForm({
                      ...EMPTY_INLINE_FORM,
                      plate: maskVehiclePlate(vehicleSearch)
                    });
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="subpanel-form" data-testid="inline-customer-vehicle-form">
              <div className="detail-header">
                <h4 className="section-subtitle">Cadastro rápido de Cliente e Carro</h4>
                <BotaoDeAcao
                  label="Buscar carro já cadastrado"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setInlineRegisterMode(false)}
                />
              </div>

              <div className="form-grid" style={{ marginTop: 14 }}>
                <div>
                  <label htmlFor="inline-customer-name" className="field-label">
                    Nome do Cliente *
                  </label>
                  <input
                    id="inline-customer-name"
                    className="text-input"
                    required
                    value={inlineForm.fullName}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, fullName: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="inline-customer-phone" className="field-label">
                    Telefone / WhatsApp (opcional)
                  </label>
                  <input
                    id="inline-customer-phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={15}
                    placeholder="(11) 99999-9999"
                    className="text-input tabular-nums"
                    value={inlineForm.phone}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, phone: maskPhoneBr(event.target.value) })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="inline-vehicle-plate" className="field-label">
                    Placa do Carro
                  </label>
                  <input
                    id="inline-vehicle-plate"
                    maxLength={8}
                    className="text-input tabular-nums"
                    placeholder="ABC-1234 ou ABC1D23"
                    value={inlineForm.plate}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, plate: maskVehiclePlate(event.target.value) })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="inline-vehicle-model" className="field-label">
                    Modelo do Carro
                  </label>
                  <input
                    id="inline-vehicle-model"
                    className="text-input"
                    placeholder="Ex.: Fiat Uno 2012"
                    value={inlineForm.model}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, model: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="inline-vehicle-brand" className="field-label">
                    Marca (opcional)
                  </label>
                  <input
                    id="inline-vehicle-brand"
                    className="text-input"
                    value={inlineForm.brand}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, brand: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="inline-vehicle-year" className="field-label">
                    Ano (opcional)
                  </label>
                  <input
                    id="inline-vehicle-year"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="Ex.: 2018"
                    className="text-input tabular-nums"
                    value={inlineForm.year}
                    onChange={(event) =>
                      setInlineForm({ ...inlineForm, year: maskVehicleYear(event.target.value) })
                    }
                  />
                </div>
              </div>
            </div>
          )}

          <hr className="divider" />
          <h3 className="card-title">2. Dados do Serviço</h3>

          <div className="form-grid">
            <div>
              <label htmlFor="new-os-km" className="field-label">
                Quilometragem de entrada (KM)
              </label>
              <input
                id="new-os-km"
                type="text"
                inputMode="numeric"
                placeholder="Ex.: 120.000"
                className="text-input tabular-nums"
                value={createFields.entryMileageKm}
                onChange={(event) =>
                  setCreateFields({
                    ...createFields,
                    entryMileageKm: maskMileageKm(event.target.value)
                  })
                }
              />
            </div>
            <div>
              <label htmlFor="new-os-due" className="field-label">
                Previsão de entrega (opcional)
              </label>
              <input
                id="new-os-due"
                type="date"
                className="text-input tabular-nums"
                value={createFields.dueDate}
                onChange={(event) =>
                  setCreateFields({ ...createFields, dueDate: event.target.value })
                }
              />
            </div>
            <div className="form-grid--full">
              <label htmlFor="new-os-problem" className="field-label">
                O que o cliente pediu / problema relatado
              </label>
              <textarea
                id="new-os-problem"
                className="text-input text-area"
                rows={3}
                placeholder="Ex.: Barulho na roda dianteira direita ao frear"
                value={createFields.problemDescription}
                onChange={(event) =>
                  setCreateFields({ ...createFields, problemDescription: event.target.value })
                }
              />
            </div>
            <div className="form-grid--full">
              <span className="field-label">Situação inicial</span>
              <div className="button-row" style={{ marginTop: 6 }}>
                <BotaoDeAcao
                  label="Já começar (Fazendo)"
                  active={createFields.initialStatus === 'IN_PROGRESS'}
                  fullWidth={false}
                  onClick={() =>
                    setCreateFields({ ...createFields, initialStatus: 'IN_PROGRESS' })
                  }
                />
                <BotaoDeAcao
                  label="Apenas Orçamento"
                  active={createFields.initialStatus === 'QUOTE'}
                  fullWidth={false}
                  onClick={() => setCreateFields({ ...createFields, initialStatus: 'QUOTE' })}
                />
              </div>
            </div>
          </div>

          <div className="button-row--split">
            <BotaoDeAcao
              label="Cancelar"
              variant="secondary"
              fullWidth={false}
              onClick={() => setViewMode('list')}
            />
            <BotaoDeAcao label="Salvar Serviço" type="submit" variant="primary" fullWidth={false} />
          </div>
        </form>
      </div>
    );
  }

  if (viewMode === 'detail' && orderDetails) {
    const { order, laborItems, partItems, totals } = orderDetails;
    const isLocked = order.status === 'DELIVERED' || order.status === 'CANCELLED';
    const badge = STATUS_META[order.status] || STATUS_META.QUOTE;

    return (
      <div className="page-container" data-testid="order-detail-page">
        <div className="page-header">
          <div>
            <div className="vehicle-card-top">
              <h2 className="page-title tabular-nums">
                OS #{String(order.orderNumber).padStart(4, '0')}
              </h2>
              <span className="plate-tag tabular-nums">
                {order.vehicle.plateDisplay || 'Placa pendente'}
              </span>
              <span className={`status-badge ${badge.className}`} data-testid="order-status-badge">
                {badge.label}
              </span>
              {saveIndicator && <span className="helper-text">• {saveIndicator}</span>}
            </div>
            <p className="helper-text">
              {[order.vehicle.brand, order.vehicle.model, order.vehicle.year]
                .filter(Boolean)
                .join(' ')}{' '}
              • Cliente: <strong>{order.customer.fullName}</strong>
              {order.customer.phone ? ` (${formatPhoneDisplay(order.customer.phone)})` : ''}
            </p>
          </div>

          <div className="button-row" style={{ marginTop: 0 }}>
            <BotaoDeAcao
              label="Voltar para Lista"
              variant="secondary"
              fullWidth={false}
              onClick={() => setViewMode('list')}
            />
            <BotaoDeAcao
              label="Ver Recibo / Imprimir A4"
              variant="primary"
              fullWidth={false}
              testId="open-receipt-btn"
              onClick={() => setViewMode('receipt')}
            />
          </div>
        </div>

        {feedback && (
          <div className={`alert-banner alert-banner--${feedback.type}`} role="alert">
            <span>{feedback.text}</span>
          </div>
        )}

        <section className="panel-card">
          <h3 className="card-title">Etapa do Serviço</h3>
          <div className="button-row--split" style={{ marginTop: 0 }}>
            <div className="button-row-group">
              {order.status === 'QUOTE' && (
                <BotaoDeAcao
                  label="Iniciar Serviço (Fazendo)"
                  variant="primary"
                  fullWidth={false}
                  testId="start-order-btn"
                  onClick={() => executeStatusTransition('IN_PROGRESS')}
                />
              )}
              {(order.status === 'QUOTE' || order.status === 'IN_PROGRESS') && (
                <BotaoDeAcao
                  label="Aguardando Peça"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => executeStatusTransition('WAITING_PART')}
                />
              )}
              {order.status === 'WAITING_PART' && (
                <BotaoDeAcao
                  label="Retomar (Fazendo)"
                  variant="primary"
                  fullWidth={false}
                  onClick={() => executeStatusTransition('IN_PROGRESS')}
                />
              )}
              {(order.status === 'QUOTE' ||
                order.status === 'WAITING_PART' ||
                order.status === 'IN_PROGRESS') && (
                <BotaoDeAcao
                  label="Marcar como Pronto"
                  variant="success"
                  fullWidth={false}
                  testId="mark-ready-btn"
                  onClick={() => executeStatusTransition('READY')}
                />
              )}
              {(order.status === 'IN_PROGRESS' || order.status === 'READY') && (
                <BotaoDeAcao
                  label="Entregar e Fechar"
                  variant="success"
                  fullWidth={false}
                  testId="deliver-order-btn"
                  onClick={() => executeStatusTransition('DELIVERED')}
                />
              )}
              {order.status === 'DELIVERED' && (
                <BotaoDeAcao
                  label="Reabrir para corrigir"
                  variant="secondary"
                  fullWidth={false}
                  testId="reopen-order-btn"
                  onClick={handleReopenOrder}
                />
              )}
            </div>

            {!isLocked && (
              <div className="danger-zone-spacer">
                <BotaoDeAcao
                  label="Cancelar Serviço"
                  variant="danger"
                  fullWidth={false}
                  testId="cancel-order-btn"
                  onClick={() => {
                    const deductedParts = partItems.filter((item) => item.stockDeducted);
                    setCancelReturnModal({
                      deductedParts,
                      selectedIds: deductedParts.map((item) => item.id)
                    });
                  }}
                />
              </div>
            )}
          </div>
        </section>

        <section className="panel-card">
          <h3 className="card-title">1. Relato, Quilometragem e Prazo</h3>
          <div className="form-grid">
            <div>
              <label htmlFor="detail-os-km" className="field-label">
                Quilometragem de entrada (KM)
              </label>
              <input
                id="detail-os-km"
                type="text"
                inputMode="numeric"
                disabled={isLocked}
                className="text-input tabular-nums"
                value={detailFields.entryMileageKm}
                onChange={(event) =>
                  handleDetailFieldChange('entryMileageKm', maskMileageKm(event.target.value))
                }
              />
            </div>
            <div>
              <label htmlFor="detail-os-due" className="field-label">
                Previsão de entrega
              </label>
              <input
                id="detail-os-due"
                type="date"
                disabled={isLocked}
                className="text-input tabular-nums"
                value={detailFields.dueDate}
                onChange={(event) => handleDetailFieldChange('dueDate', event.target.value)}
              />
            </div>
            <div className="form-grid--full">
              <label htmlFor="detail-os-problem" className="field-label">
                Problema relatado / serviço pedido
              </label>
              <textarea
                id="detail-os-problem"
                disabled={isLocked}
                className="text-input text-area"
                rows={2}
                value={detailFields.problemDescription}
                onChange={(event) =>
                  handleDetailFieldChange('problemDescription', event.target.value)
                }
              />
            </div>
            <div className="form-grid--full">
              <label htmlFor="detail-os-notes" className="field-label">
                Anotações internas (não aparecem no recibo)
              </label>
              <textarea
                id="detail-os-notes"
                disabled={isLocked}
                className="text-input text-area"
                rows={2}
                value={detailFields.internalNotes}
                onChange={(event) => handleDetailFieldChange('internalNotes', event.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="panel-card">
          <div className="detail-header">
            <h3 className="card-title">2. Serviços (Mão de Obra)</h3>
            {!isLocked && (
              <BotaoDeAcao
                label="+ Adicionar Mão de Obra"
                variant="primary"
                fullWidth={false}
                testId="add-labor-btn"
                onClick={() => setShowLaborForm((prev) => !prev)}
              />
            )}
          </div>

          {showLaborForm && !isLocked && (
            <form className="subpanel-form" onSubmit={handleAddLabor} data-testid="labor-form">
              <div className="form-grid">
                <div>
                  <label htmlFor="labor-desc" className="field-label">
                    Descrição do Serviço *
                  </label>
                  <input
                    id="labor-desc"
                    className="text-input"
                    required
                    placeholder="Ex.: Troca de pastilhas e discos"
                    value={laborForm.description}
                    onChange={(event) =>
                      setLaborForm({ ...laborForm, description: event.target.value })
                    }
                  />
                </div>
                <div>
                  <label htmlFor="labor-price" className="field-label">
                    Valor (R$) *
                  </label>
                  <input
                    id="labor-price"
                    type="text"
                    inputMode="numeric"
                    className="text-input tabular-nums"
                    required
                    placeholder="R$ 0,00"
                    value={laborForm.priceReais}
                    onChange={(event) =>
                      setLaborForm({ ...laborForm, priceReais: maskCurrencyBr(event.target.value) })
                    }
                  />
                </div>
              </div>
              <div className="button-row--split">
                <BotaoDeAcao
                  label="Cancelar"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setShowLaborForm(false)}
                />
                <BotaoDeAcao
                  label="Salvar Mão de Obra"
                  type="submit"
                  variant="primary"
                  fullWidth={false}
                />
              </div>
            </form>
          )}

          <div className="history-list" data-testid="labor-items-list">
            {laborItems.length === 0 ? (
              <p className="helper-text">Nenhuma mão de obra lançada ainda.</p>
            ) : (
              laborItems.map((item) => (
                <div key={item.id} className="history-item">
                  <div className="history-item-header">
                    <strong>{item.description}</strong>
                    <div className="inline-actions">
                      <strong className="tabular-nums">
                        {formatCurrencyFromCents(item.priceCents)}
                      </strong>
                      {!isLocked && (
                        <BotaoDeAcao
                          label="Remover"
                          variant="danger"
                          fullWidth={false}
                          onClick={() => handleRemoveLabor(item.id)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel-card">
          <div className="detail-header">
            <h3 className="card-title">3. Peças Utilizadas</h3>
            {!isLocked && (
              <BotaoDeAcao
                label="+ Adicionar Peça"
                variant="primary"
                fullWidth={false}
                testId="add-part-btn"
                onClick={() => setShowPartForm((prev) => !prev)}
              />
            )}
          </div>

          {showPartForm && !isLocked && (
            <form
              className="subpanel-form"
              onSubmit={(event) => {
                event.preventDefault();
                submitPartItem(false);
              }}
              data-testid="order-part-form"
            >
              <div className="button-row" style={{ marginTop: 0 }}>
                <BotaoDeAcao
                  label="Do meu Estoque"
                  active={partTab === 'STOCK'}
                  fullWidth={false}
                  onClick={() => {
                    setPartTab('STOCK');
                    setPartForm({
                      inventoryPartId: '',
                      partName: '',
                      quantity: '1',
                      unitPriceReais: '',
                      unitCostReais: '',
                      supplierNameOptional: ''
                    });
                  }}
                />
                <BotaoDeAcao
                  label="Peça comprada fora"
                  active={partTab === 'ON_DEMAND'}
                  fullWidth={false}
                  onClick={() => {
                    setPartTab('ON_DEMAND');
                    setPartForm({
                      inventoryPartId: '',
                      partName: '',
                      quantity: '1',
                      unitPriceReais: '',
                      unitCostReais: '',
                      supplierNameOptional: ''
                    });
                  }}
                />
              </div>

              {partTab === 'STOCK' ? (
                <div className="form-grid" style={{ marginTop: 14 }}>
                  <div className="form-grid--full">
                    <label htmlFor="os-stock-search" className="field-label">
                      Filtrar peças do estoque
                    </label>
                    <input
                      id="os-stock-search"
                      className="text-input"
                      placeholder="Digite nome, código ou categoria da peça..."
                      value={stockPartSearch}
                      onChange={(event) => setStockPartSearch(event.target.value)}
                    />
                  </div>
                  <div className="form-grid--full">
                    <label htmlFor="os-stock-select" className="field-label">
                      Escolha a Peça *
                    </label>
                    <select
                      id="os-stock-select"
                      className="text-input"
                      required
                      value={partForm.inventoryPartId}
                      onChange={(event) => {
                        const selectedId = event.target.value;
                        const found = catalogParts.find((item) => item.id === selectedId);
                        setPartForm({
                          ...partForm,
                          inventoryPartId: selectedId,
                          partName: found ? found.name : '',
                          unitPriceReais:
                            found && found.salePriceCents > 0
                              ? formatCentsToCurrencyInput(found.salePriceCents)
                              : ''
                        });
                      }}
                    >
                      <option value="">Selecione uma peça da prateleira...</option>
                      {catalogParts.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — Saldo: {item.quantityOnHand}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="os-part-qty" className="field-label">
                      Quantidade *
                    </label>
                    <input
                      id="os-part-qty"
                      type="number"
                      min="1"
                      required
                      className="text-input tabular-nums"
                      value={partForm.quantity}
                      onChange={(event) =>
                        setPartForm({ ...partForm, quantity: event.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="os-part-price" className="field-label">
                      Valor Unitário (R$) *
                    </label>
                    <input
                      id="os-part-price"
                      type="text"
                      inputMode="numeric"
                      required
                      placeholder="R$ 0,00"
                      className="text-input tabular-nums"
                      value={partForm.unitPriceReais}
                      onChange={(event) =>
                        setPartForm({
                          ...partForm,
                          unitPriceReais: maskCurrencyBr(event.target.value)
                        })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="form-grid" style={{ marginTop: 14 }}>
                  <div className="form-grid--full">
                    <label htmlFor="os-ondemand-name" className="field-label">
                      Nome da Peça Comprada Fora *
                    </label>
                    <input
                      id="os-ondemand-name"
                      className="text-input"
                      required
                      placeholder="Ex.: Par de disco freio ventilado"
                      value={partForm.partName}
                      onChange={(event) =>
                        setPartForm({ ...partForm, partName: event.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="os-part-qty" className="field-label">
                      Quantidade *
                    </label>
                    <input
                      id="os-part-qty"
                      type="number"
                      min="1"
                      required
                      className="text-input tabular-nums"
                      value={partForm.quantity}
                      onChange={(event) =>
                        setPartForm({ ...partForm, quantity: event.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="os-part-price" className="field-label">
                      Valor Unitário (R$) *
                    </label>
                    <input
                      id="os-part-price"
                      type="text"
                      inputMode="numeric"
                      required
                      className="text-input tabular-nums"
                      placeholder="R$ 0,00"
                      value={partForm.unitPriceReais}
                      onChange={(event) =>
                        setPartForm({
                          ...partForm,
                          unitPriceReais: maskCurrencyBr(event.target.value)
                        })
                      }
                    />
                  </div>
                  <div>
                    <label htmlFor="os-ondemand-supplier" className="field-label">
                      Autopeças onde comprou (opcional)
                    </label>
                    <input
                      id="os-ondemand-supplier"
                      className="text-input"
                      value={partForm.supplierNameOptional}
                      onChange={(event) =>
                        setPartForm({ ...partForm, supplierNameOptional: event.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="button-row--split">
                <BotaoDeAcao
                  label="Cancelar"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setShowPartForm(false)}
                />
                <BotaoDeAcao
                  label="Salvar Peça na OS"
                  type="submit"
                  variant="primary"
                  fullWidth={false}
                />
              </div>
            </form>
          )}

          <div className="history-list" data-testid="part-items-list">
            {partItems.length === 0 ? (
              <p className="helper-text">Nenhuma peça lançada nesta OS ainda.</p>
            ) : (
              partItems.map((item) => (
                <div key={item.id} className="history-item">
                  <div className="history-item-header">
                    <div>
                      <strong>{item.partNameSnapshot}</strong>
                      <p className="helper-text tabular-nums">
                        {item.partSource === 'STOCK' ? 'Do estoque' : 'Comprada fora'}
                        {item.stockDeducted ? ' • Baixada do estoque' : ''} • Qtd: {item.quantity} ×{' '}
                        {formatCurrencyFromCents(item.unitPriceCents)}
                      </p>
                    </div>
                    <div className="inline-actions">
                      <strong className="tabular-nums">
                        {formatCurrencyFromCents(item.quantity * item.unitPriceCents)}
                      </strong>
                      {!isLocked && (
                        <BotaoDeAcao
                          label="Remover"
                          variant="danger"
                          fullWidth={false}
                          onClick={() => handleRemovePart(item)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel-card" data-testid="order-summary-card">
          <h3 className="card-title">4. Resumo de Valores (Referência / Orçamento)</h3>
          <div className="form-grid">
            <div>
              <label htmlFor="detail-os-discount" className="field-label">
                Desconto opcional (R$)
              </label>
              <input
                id="detail-os-discount"
                type="text"
                inputMode="numeric"
                placeholder="R$ 0,00"
                disabled={isLocked}
                className="text-input tabular-nums"
                value={detailFields.discountReais}
                onChange={(event) =>
                  handleDetailFieldChange('discountReais', maskCurrencyBr(event.target.value))
                }
              />
            </div>
            <div className="total-highlight-box tabular-nums">
              <div>Mão de obra: {formatCurrencyFromCents(totals.laborTotalCents)}</div>
              <div>Peças: {formatCurrencyFromCents(totals.partsTotalCents)}</div>
              <div className="grand-total-text" data-testid="order-grand-total">
                Total: {formatCurrencyFromCents(totals.totalCents)}
              </div>
            </div>
          </div>
        </section>

        {zeroStockModal && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="zero-stock-modal-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setZeroStockModal(null);
              }
            }}
          >
            <div className="modal-card">
              <div className="modal-header">
                <h3 id="zero-stock-modal-title" className="modal-title">
                  Estoque insuficiente no sistema
                </h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Fechar aviso de estoque"
                  onClick={() => setZeroStockModal(null)}
                >
                  ✕ Fechar
                </button>
              </div>
              <p className="modal-message">
                As peças abaixo constam com saldo menor que o solicitado. Deseja lançar mesmo
                assim? O saldo ficará em 0 e o aviso de ajuste será registrado.
              </p>
              <ul>
                {zeroStockModal.items.map((item) => (
                  <li key={item.inventoryPartId} className="tabular-nums">
                    <strong>{item.name}</strong> — Saldo no sistema: {item.quantityOnHand},
                    solicitado: {item.requestedQuantity}
                  </li>
                ))}
              </ul>
              <div className="modal-actions">
                <BotaoDeAcao
                  label="Cancelar"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setZeroStockModal(null)}
                />
                <BotaoDeAcao
                  label="Sim, lançar mesmo assim"
                  variant="primary"
                  fullWidth={false}
                  onClick={zeroStockModal.onConfirm}
                />
              </div>
            </div>
          </div>
        )}

        {removePartModal && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-part-modal-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setRemovePartModal(null);
              }
            }}
          >
            <div className="modal-card">
              <div className="modal-header">
                <h3 id="remove-part-modal-title" className="modal-title">
                  Devolver peça para a prateleira?
                </h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Fechar janela"
                  onClick={() => setRemovePartModal(null)}
                >
                  ✕ Fechar
                </button>
              </div>
              <p className="modal-message">
                A peça <strong>{removePartModal.partNameSnapshot}</strong> (Qtd:{' '}
                {removePartModal.quantity}) já foi baixada do estoque. Ela voltou para a prateleira?
              </p>
              <div className="modal-actions">
                <BotaoDeAcao
                  label="Cancelar"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setRemovePartModal(null)}
                />
                <div className="button-row-group">
                  <BotaoDeAcao
                    label="Sim, devolver ao estoque"
                    variant="success"
                    fullWidth={false}
                    onClick={() => executeRemovePart(removePartModal, true)}
                  />
                  <BotaoDeAcao
                    label="Não devolver"
                    variant="danger"
                    fullWidth={false}
                    onClick={() => executeRemovePart(removePartModal, false)}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {cancelReturnModal && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-os-modal-title"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setCancelReturnModal(null);
              }
            }}
          >
            <div className="modal-card">
              <div className="modal-header">
                <h3 id="cancel-os-modal-title" className="modal-title">
                  Cancelar serviço?
                </h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  aria-label="Fechar janela de cancelamento"
                  onClick={() => setCancelReturnModal(null)}
                >
                  ✕ Fechar
                </button>
              </div>
              {cancelReturnModal.deductedParts.length > 0 ? (
                <>
                  <p className="modal-message">
                    Quais peças da prateleira voltaram para o estoque? (Desmarque apenas se alguma
                    peça foi consumida ou danificada.)
                  </p>
                  {cancelReturnModal.deductedParts.map((item) => {
                    const checked = cancelReturnModal.selectedIds.includes(item.id);
                    return (
                      <label key={item.id} className="checkbox-row">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setCancelReturnModal((prev) => ({
                              ...prev,
                              selectedIds: checked
                                ? prev.selectedIds.filter((id) => id !== item.id)
                                : [...prev.selectedIds, item.id]
                            }));
                          }}
                        />
                        <span>
                          {item.partNameSnapshot} (Qtd: {item.quantity})
                        </span>
                      </label>
                    );
                  })}
                </>
              ) : (
                <p className="modal-message">
                  Tem certeza que deseja cancelar o serviço #
                  {String(order.orderNumber).padStart(4, '0')}?
                </p>
              )}

              <div className="modal-actions">
                <BotaoDeAcao
                  label="Voltar"
                  variant="secondary"
                  fullWidth={false}
                  onClick={() => setCancelReturnModal(null)}
                />
                <BotaoDeAcao
                  label="Confirmar Cancelamento"
                  variant="danger"
                  fullWidth={false}
                  onClick={() =>
                    executeStatusTransition('CANCELLED', {
                      returnPartItemIds: cancelReturnModal.selectedIds
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2 className="page-title">Serviços (Ordens de Serviço)</h2>
          <p className="helper-text">
            Acompanhe orçamentos, carros no pátio e histórico de serviços entregues.
          </p>
        </div>
        <BotaoDeAcao
          label="+ Novo Serviço"
          variant="primary"
          fullWidth={false}
          testId="new-order-btn"
          onClick={() => {
            setFeedback(null);
            setSelectedVehicle(null);
            setInlineRegisterMode(false);
            setInlineForm(EMPTY_INLINE_FORM);
            setCreateFields(EMPTY_CREATE_FIELDS);
            setVehicleSearch('');
            setViewMode('create');
          }}
        />
      </div>

      {feedback && (
        <div className={`alert-banner alert-banner--${feedback.type}`} role="alert">
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="panel-card">
        <div className="button-row" style={{ marginTop: 0 }}>
          {STATUS_TABS.map((tab) => (
            <BotaoDeAcao
              key={tab.id}
              label={`${tab.label} (${counts[tab.id] || 0})`}
              active={statusGroup === tab.id}
              fullWidth={false}
              onClick={() => setStatusGroup(tab.id)}
            />
          ))}
        </div>

        <div style={{ marginTop: 16 }}>
          <label htmlFor="orders-search-input" className="field-label">
            Buscar serviço (placa, cliente, modelo do carro ou número da OS)
          </label>
          <input
            id="orders-search-input"
            type="search"
            className="text-input"
            placeholder="Ex.: ABC-1234, Fiat Uno, Seu Roberto, 42..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>

        <div className="history-list" style={{ marginTop: 16 }} data-testid="orders-list">
          {orders.length === 0 ? (
            <p className="helper-text">Nenhum serviço encontrado nesta aba.</p>
          ) : (
            orders.map((order) => {
              const badge = STATUS_META[order.status] || STATUS_META.QUOTE;
              const overdue = isOrderOverdue(order);

              return (
                <button
                  key={order.id}
                  type="button"
                  className="entity-list-item"
                  onClick={() => loadOrderDetails(order.id)}
                >
                  <div className="history-item-header">
                    <div className="vehicle-card-top" style={{ marginBottom: 0 }}>
                      <strong className="tabular-nums">
                        OS #{String(order.orderNumber).padStart(4, '0')}
                      </strong>
                      <span className="plate-tag tabular-nums">
                        {order.vehicle.plateDisplay || 'Placa pendente'}
                      </span>
                      <strong>
                        {[order.vehicle.brand, order.vehicle.model].filter(Boolean).join(' ')}
                      </strong>
                    </div>
                    <div className="inline-actions">
                      {overdue && <span className="status-badge status-badge--error">Atrasado</span>}
                      <span className={`status-badge ${badge.className}`}>{badge.label}</span>
                      <strong className="tabular-nums">
                        {formatCurrencyFromCents(order.totalCents)}
                      </strong>
                    </div>
                  </div>
                  <span className="helper-text">
                    Cliente: {order.customer.fullName} • Abertura: {formatDatePtBr(order.openedAt)}
                    {order.problemDescription ? ` • ${order.problemDescription}` : ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}