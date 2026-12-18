import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { JanelaDeConfirmacao } from '../componentes/JanelaDeConfirmacao.jsx';
import {
  apiRequest,
  formatCurrencyFromCents,
  formatDatePtBr
} from '../servicos/cliente-api.js';
import {
  formatPhoneDisplay,
  maskMileageKm,
  maskPhoneBr,
  maskVehiclePlate,
  maskVehicleYear,
  parseMileageKm
} from '../servicos/mascaras-de-entrada.js';

const EMPTY_CUSTOMER_FORM = { fullName: '', nickname: '', phone: '', notes: '' };
const EMPTY_VEHICLE_FORM = {
  plate: '',
  brand: '',
  model: '',
  year: '',
  color: '',
  engineInfo: '',
  lastMileageKm: '',
  notes: ''
};

const ORDER_STATUS_LABELS = {
  QUOTE: 'Orçamento',
  WAITING_PART: 'Aguardando Peça',
  IN_PROGRESS: 'Fazendo',
  READY: 'Pronto',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado'
};

export function ClientesECarros({ initialSelection, onClearSelection }) {
  const [customers, setCustomers] = useState([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [selectedDetails, setSelectedDetails] = useState(null);
  const [selectedVehicleHistory, setSelectedVehicleHistory] = useState(null);

  const [customerFormMode, setCustomerFormMode] = useState(null);
  const [customerForm, setCustomerForm] = useState(EMPTY_CUSTOMER_FORM);

  const [vehicleFormMode, setVehicleFormMode] = useState(null);
  const [editingVehicleId, setEditingVehicleId] = useState(null);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE_FORM);

  const [transferVehicle, setTransferVehicle] = useState(null);
  const [transferTargetCustomerId, setTransferTargetCustomerId] = useState('');
  const [transferNote, setTransferNote] = useState('');

  const [confirmState, setConfirmState] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [duplicatePlateWarning, setDuplicatePlateWarning] = useState(null);

  const loadCustomers = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterQuery.trim()) {
      params.set('q', filterQuery.trim());
    }
    if (showArchived) {
      params.set('includeArchived', 'true');
    }
    const data = await apiRequest(`/api/v1/customers?${params.toString()}`);
    setCustomers(data.customers);
  }, [filterQuery, showArchived]);

  const loadCustomerDetails = useCallback(async (customerId) => {
    if (!customerId) {
      setSelectedDetails(null);
      return;
    }
    const data = await apiRequest(`/api/v1/customers/${customerId}`);
    setSelectedDetails(data);
  }, []);

  const loadVehicleHistory = useCallback(async (vehicleId) => {
    if (!vehicleId) {
      setSelectedVehicleHistory(null);
      return;
    }
    const data = await apiRequest(`/api/v1/vehicles/${vehicleId}/history`);
    setSelectedVehicleHistory(data);
  }, []);

  useEffect(() => {
    loadCustomers().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadCustomers]);

  useEffect(() => {
    if (!initialSelection) {
      return;
    }

    async function applyExternalSelection() {
      setSelectedCustomerId(initialSelection.customerId);
      await loadCustomerDetails(initialSelection.customerId);
      if (initialSelection.vehicleId) {
        await loadVehicleHistory(initialSelection.vehicleId);
      } else {
        setSelectedVehicleHistory(null);
      }
      onClearSelection();
    }

    applyExternalSelection().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [initialSelection, loadCustomerDetails, loadVehicleHistory, onClearSelection]);

  async function handleSelectCustomer(customerId) {
    setFeedback(null);
    setDuplicatePlateWarning(null);
    setCustomerFormMode(null);
    setVehicleFormMode(null);
    setTransferVehicle(null);
    setSelectedVehicleHistory(null);
    setSelectedCustomerId(customerId);
    await loadCustomerDetails(customerId);
  }

  async function handleSaveCustomer(event) {
    event.preventDefault();
    setFeedback(null);
    try {
      let saved;
      if (customerFormMode === 'edit' && selectedCustomerId) {
        const result = await apiRequest(`/api/v1/customers/${selectedCustomerId}`, {
          method: 'PATCH',
          body: customerForm
        });
        saved = result.customer;
      } else {
        const result = await apiRequest('/api/v1/customers', {
          method: 'POST',
          body: customerForm
        });
        saved = result.customer;
      }

      setCustomerFormMode(null);
      setCustomerForm(EMPTY_CUSTOMER_FORM);
      setSelectedCustomerId(saved.id);
      await loadCustomers();
      await loadCustomerDetails(saved.id);
      setFeedback({ type: 'success', text: 'Cliente salvo com sucesso.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleSaveVehicle(event) {
    event.preventDefault();
    setFeedback(null);
    setDuplicatePlateWarning(null);

    try {
      const payload = {
        ...vehicleForm,
        year: vehicleForm.year === '' ? null : Number(vehicleForm.year),
        lastMileageKm: parseMileageKm(vehicleForm.lastMileageKm),
        customerId: selectedCustomerId
      };

      let saved;
      if (vehicleFormMode === 'edit' && editingVehicleId) {
        const result = await apiRequest(`/api/v1/vehicles/${editingVehicleId}`, {
          method: 'PATCH',
          body: payload
        });
        saved = result.vehicle;
      } else {
        const result = await apiRequest('/api/v1/vehicles', {
          method: 'POST',
          body: payload
        });
        saved = result.vehicle;
      }

      setVehicleFormMode(null);
      setEditingVehicleId(null);
      setVehicleForm(EMPTY_VEHICLE_FORM);
      await loadCustomers();
      await loadCustomerDetails(selectedCustomerId);
      await loadVehicleHistory(saved.id);
      setFeedback({ type: 'success', text: 'Veículo salvo com sucesso.' });
    } catch (error) {
      if (error.code === 'DUPLICATE_PLATE' && error.details?.existingVehicleId) {
        setDuplicatePlateWarning(error.details);
      }
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleConfirmTransfer(event) {
    event.preventDefault();
    if (!transferVehicle) {
      return;
    }

    setFeedback(null);
    try {
      const result = await apiRequest(`/api/v1/vehicles/${transferVehicle.id}/transfer`, {
        method: 'POST',
        body: {
          newCustomerId: transferTargetCustomerId,
          note: transferNote
        }
      });

      const transferred = result.vehicle;
      setTransferVehicle(null);
      setTransferTargetCustomerId('');
      setTransferNote('');
      setSelectedCustomerId(transferred.customerId);
      await loadCustomers();
      await loadCustomerDetails(transferred.customerId);
      await loadVehicleHistory(transferred.id);
      setFeedback({ type: 'success', text: 'Carro transferido mantendo todo o histórico.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleArchiveCustomer(archived) {
    if (!selectedCustomerId) {
      return;
    }
    try {
      await apiRequest(`/api/v1/customers/${selectedCustomerId}/archive`, {
        method: 'POST',
        body: { archived }
      });
      setConfirmState(null);
      await loadCustomers();
      await loadCustomerDetails(selectedCustomerId);
      setFeedback({
        type: 'success',
        text: archived ? 'Cliente arquivado com segurança.' : 'Cliente reativado.'
      });
    } catch (error) {
      setConfirmState(null);
      setFeedback({ type: 'error', text: error.message });
    }
  }

  const activeTransferTargets = customers.filter(
    (item) => !item.isArchived && item.id !== selectedCustomerId
  );

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2 className="page-title">Clientes e Carros</h2>
          <p className="helper-text">
            Cadastre clientes, vincule os carros e consulte o histórico completo por placa.
          </p>
        </div>
        <BotaoDeAcao
          label="+ Novo Cliente"
          variant="primary"
          fullWidth={false}
          testId="new-customer-btn"
          onClick={() => {
            setFeedback(null);
            setCustomerForm(EMPTY_CUSTOMER_FORM);
            setCustomerFormMode('create');
          }}
        />
      </div>

      {feedback && (
        <div
          className={`alert-banner alert-banner--${feedback.type}`}
          role="alert"
          data-testid="feedback-banner"
        >
          <span>{feedback.text}</span>
          {duplicatePlateWarning && (
            <BotaoDeAcao
              label={`Abrir ${duplicatePlateWarning.plateDisplay} (${duplicatePlateWarning.ownerName})`}
              variant="secondary"
              fullWidth={false}
              onClick={async () => {
                setDuplicatePlateWarning(null);
                setVehicleFormMode(null);
                setSelectedCustomerId(duplicatePlateWarning.existingCustomerId);
                await loadCustomerDetails(duplicatePlateWarning.existingCustomerId);
                await loadVehicleHistory(duplicatePlateWarning.existingVehicleId);
              }}
            />
          )}
        </div>
      )}

      {customerFormMode && (
        <form className="panel-card" onSubmit={handleSaveCustomer} data-testid="customer-form">
          <h3 className="card-title">
            {customerFormMode === 'edit' ? 'Editar Cliente' : 'Cadastrar Novo Cliente'}
          </h3>
          <div className="form-grid">
            <div>
              <label htmlFor="customer-full-name" className="field-label">
                Nome do Cliente *
              </label>
              <input
                id="customer-full-name"
                className="text-input"
                required
                value={customerForm.fullName}
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, fullName: event.target.value })
                }
              />
            </div>
            <div>
              <label htmlFor="customer-nickname" className="field-label">
                Apelido (opcional)
              </label>
              <input
                id="customer-nickname"
                className="text-input"
                value={customerForm.nickname}
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, nickname: event.target.value })
                }
              />
            </div>
            <div>
              <label htmlFor="customer-phone" className="field-label">
                Telefone / WhatsApp (opcional)
              </label>
              <input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                maxLength={15}
                className="text-input tabular-nums"
                placeholder="(11) 99999-9999"
                value={customerForm.phone}
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, phone: maskPhoneBr(event.target.value) })
                }
              />
            </div>
            <div className="form-grid--full">
              <label htmlFor="customer-notes" className="field-label">
                Observações (opcional)
              </label>
              <textarea
                id="customer-notes"
                className="text-input text-area"
                rows={2}
                value={customerForm.notes}
                onChange={(event) =>
                  setCustomerForm({ ...customerForm, notes: event.target.value })
                }
              />
            </div>
          </div>

          <div className="button-row">
            <BotaoDeAcao label="Salvar Cliente" type="submit" variant="success" fullWidth={false} />
            <BotaoDeAcao
              label="Cancelar"
              variant="secondary"
              fullWidth={false}
              onClick={() => setCustomerFormMode(null)}
            />
          </div>
        </form>
      )}

      <div className="split-layout">
        <section className="panel-card">
          <h3 className="card-title">Lista de Clientes</h3>
          <input
            type="search"
            className="text-input"
            placeholder="Filtrar por nome, apelido, telefone ou placa..."
            value={filterQuery}
            onChange={(event) => setFilterQuery(event.target.value)}
          />

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(event) => setShowArchived(event.target.checked)}
            />
            <span>Mostrar clientes arquivados</span>
          </label>

          <div className="entity-list" data-testid="customers-list">
            {customers.length === 0 ? (
              <p className="helper-text">Nenhum cliente cadastrado ainda.</p>
            ) : (
              customers.map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  className={`entity-list-item ${
                    selectedCustomerId === customer.id ? 'entity-list-item--active' : ''
                  }`}
                  onClick={() => handleSelectCustomer(customer.id)}
                >
                  <strong>
                    {customer.fullName}
                    {customer.nickname ? ` (${customer.nickname})` : ''}
                  </strong>
                  <span className="helper-text tabular-nums">
                    {formatPhoneDisplay(customer.phone) || 'Sem telefone'} • {customer.vehicleCount}{' '}
                    carro(s)
                    {customer.isArchived ? ' • Arquivado' : ''}
                  </span>
                </button>
              ))
            )}
          </div>
        </section>

        <section className="detail-column">
          {!selectedDetails ? (
            <div className="panel-card">
              <p className="helper-text">
                Selecione um cliente na lista ao lado para ver os carros e o histórico de serviços.
              </p>
            </div>
          ) : (
            <>
              <div className="panel-card" data-testid="customer-detail-card">
                <div className="detail-header">
                  <div>
                    <h3 className="card-title">
                      {selectedDetails.customer.fullName}
                      {selectedDetails.customer.nickname
                        ? ` (${selectedDetails.customer.nickname})`
                        : ''}
                    </h3>
                    <p className="phone-highlight tabular-nums">
                      {formatPhoneDisplay(selectedDetails.customer.phone) ||
                        'Telefone não informado'}
                    </p>
                    {selectedDetails.customer.notes && (
                      <p className="helper-text">{selectedDetails.customer.notes}</p>
                    )}
                  </div>
                  <div className="button-row">
                    <BotaoDeAcao
                      label="Editar Cliente"
                      variant="secondary"
                      fullWidth={false}
                      onClick={() => {
                        setCustomerForm({
                          fullName: selectedDetails.customer.fullName,
                          nickname: selectedDetails.customer.nickname,
                          phone: maskPhoneBr(selectedDetails.customer.phone),
                          notes: selectedDetails.customer.notes
                        });
                        setCustomerFormMode('edit');
                      }}
                    />
                    <BotaoDeAcao
                      label={selectedDetails.customer.isArchived ? 'Reativar' : 'Arquivar'}
                      variant={selectedDetails.customer.isArchived ? 'success' : 'danger'}
                      fullWidth={false}
                      onClick={() => {
                        if (selectedDetails.customer.isArchived) {
                          handleArchiveCustomer(false);
                        } else {
                          setConfirmState({
                            title: 'Arquivar cliente?',
                            message: `Deseja arquivar ${selectedDetails.customer.fullName}? O histórico de serviços continuará salvo.`,
                            confirmLabel: 'Sim, arquivar',
                            onConfirm: () => handleArchiveCustomer(true)
                          });
                        }
                      }}
                    />
                  </div>
                </div>

                <hr className="divider" />

                <div className="detail-header">
                  <h4 className="section-subtitle">Carros deste Cliente</h4>
                  <BotaoDeAcao
                    label="+ Adicionar Carro"
                    variant="primary"
                    fullWidth={false}
                    testId="add-vehicle-btn"
                    onClick={() => {
                      setDuplicatePlateWarning(null);
                      setVehicleForm(EMPTY_VEHICLE_FORM);
                      setEditingVehicleId(null);
                      setVehicleFormMode('create');
                    }}
                  />
                </div>

                {vehicleFormMode && (
                  <form
                    className="subpanel-form"
                    onSubmit={handleSaveVehicle}
                    data-testid="vehicle-form"
                  >
                    <h4>{vehicleFormMode === 'edit' ? 'Editar Carro' : 'Novo Carro'}</h4>
                    <div className="form-grid">
                      <div>
                        <label htmlFor="vehicle-plate" className="field-label">
                          Placa (ABC-1234 ou ABC1D23)
                        </label>
                        <input
                          id="vehicle-plate"
                          maxLength={8}
                          className="text-input tabular-nums"
                          placeholder="ABC-1234 ou ABC1D23"
                          value={vehicleForm.plate}
                          onChange={(event) =>
                            setVehicleForm({
                              ...vehicleForm,
                              plate: maskVehiclePlate(event.target.value)
                            })
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="vehicle-model" className="field-label">
                          Modelo
                        </label>
                        <input
                          id="vehicle-model"
                          className="text-input"
                          placeholder="Ex.: Palio, Gol, Uno"
                          value={vehicleForm.model}
                          onChange={(event) =>
                            setVehicleForm({ ...vehicleForm, model: event.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="vehicle-brand" className="field-label">
                          Marca
                        </label>
                        <input
                          id="vehicle-brand"
                          className="text-input"
                          placeholder="Ex.: Fiat, VW"
                          value={vehicleForm.brand}
                          onChange={(event) =>
                            setVehicleForm({ ...vehicleForm, brand: event.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="vehicle-year" className="field-label">
                          Ano
                        </label>
                        <input
                          id="vehicle-year"
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="Ex.: 2018"
                          className="text-input tabular-nums"
                          value={vehicleForm.year}
                          onChange={(event) =>
                            setVehicleForm({
                              ...vehicleForm,
                              year: maskVehicleYear(event.target.value)
                            })
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="vehicle-color" className="field-label">
                          Cor
                        </label>
                        <input
                          id="vehicle-color"
                          className="text-input"
                          value={vehicleForm.color}
                          onChange={(event) =>
                            setVehicleForm({ ...vehicleForm, color: event.target.value })
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="vehicle-km" className="field-label">
                          Última Quilometragem (KM)
                        </label>
                        <input
                          id="vehicle-km"
                          type="text"
                          inputMode="numeric"
                          placeholder="Ex.: 120.000"
                          className="text-input tabular-nums"
                          value={vehicleForm.lastMileageKm}
                          onChange={(event) =>
                            setVehicleForm({
                              ...vehicleForm,
                              lastMileageKm: maskMileageKm(event.target.value)
                            })
                          }
                        />
                      </div>
                      <div className="form-grid--full">
                        <label htmlFor="vehicle-notes" className="field-label">
                          Observações do carro
                        </label>
                        <textarea
                          id="vehicle-notes"
                          className="text-input text-area"
                          rows={2}
                          value={vehicleForm.notes}
                          onChange={(event) =>
                            setVehicleForm({ ...vehicleForm, notes: event.target.value })
                          }
                        />
                      </div>
                    </div>
                    <div className="button-row">
                      <BotaoDeAcao
                        label="Salvar Carro"
                        type="submit"
                        variant="success"
                        fullWidth={false}
                      />
                      <BotaoDeAcao
                        label="Cancelar"
                        variant="secondary"
                        fullWidth={false}
                        onClick={() => setVehicleFormMode(null)}
                      />
                    </div>
                  </form>
                )}

                <div className="vehicle-grid" data-testid="customer-vehicles-list">
                  {selectedDetails.vehicles.length === 0 ? (
                    <p className="helper-text">Nenhum carro vinculado a este cliente.</p>
                  ) : (
                    selectedDetails.vehicles.map((vehicle) => (
                      <div key={vehicle.id} className="vehicle-card">
                        <div className="vehicle-card-top">
                          <span className="plate-tag tabular-nums">
                            {vehicle.plateDisplay || 'Placa pendente'}
                          </span>
                          <strong>
                            {[vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(' ')}
                          </strong>
                        </div>
                        <p className="helper-text tabular-nums">
                          KM atual:{' '}
                          {vehicle.lastMileageKm !== null
                            ? `${vehicle.lastMileageKm.toLocaleString('pt-BR')} km`
                            : 'Não informada'}
                          {vehicle.color ? ` • ${vehicle.color}` : ''}
                        </p>
                        {vehicle.notes && <p className="vehicle-notes">{vehicle.notes}</p>}

                        <div className="button-row">
                          <BotaoDeAcao
                            label="Ver Histórico"
                            variant="primary"
                            fullWidth={false}
                            onClick={() => loadVehicleHistory(vehicle.id)}
                          />
                          <BotaoDeAcao
                            label="Editar"
                            variant="secondary"
                            fullWidth={false}
                            onClick={() => {
                              setVehicleForm({
                                plate: maskVehiclePlate(vehicle.plateDisplay || ''),
                                brand: vehicle.brand || '',
                                model: vehicle.model || '',
                                year: vehicle.year ? maskVehicleYear(vehicle.year) : '',
                                color: vehicle.color || '',
                                engineInfo: vehicle.engineInfo || '',
                                lastMileageKm:
                                  vehicle.lastMileageKm !== null &&
                                  vehicle.lastMileageKm !== undefined
                                    ? maskMileageKm(vehicle.lastMileageKm)
                                    : '',
                                notes: vehicle.notes || ''
                              });
                              setEditingVehicleId(vehicle.id);
                              setVehicleFormMode('edit');
                            }}
                          />
                          <BotaoDeAcao
                            label="Trocar Dono"
                            variant="secondary"
                            fullWidth={false}
                            onClick={() => {
                              setTransferVehicle(vehicle);
                              setTransferTargetCustomerId(activeTransferTargets[0]?.id || '');
                              setTransferNote('');
                            }}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {transferVehicle && (
                  <form
                    className="subpanel-form"
                    onSubmit={handleConfirmTransfer}
                    data-testid="transfer-form"
                  >
                    <h4>
                      Transferir {transferVehicle.plateDisplay || transferVehicle.model} para outro
                      dono
                    </h4>
                    <p className="helper-text">
                      Todo o histórico mecânico continuará neste carro e as OS antigas manterão o
                      dono da época.
                    </p>
                    {activeTransferTargets.length === 0 ? (
                      <p className="helper-text">
                        Cadastre primeiro o novo cliente para poder transferir este carro.
                      </p>
                    ) : (
                      <div className="form-grid">
                        <div>
                          <label htmlFor="transfer-new-owner" className="field-label">
                            Novo Proprietário *
                          </label>
                          <select
                            id="transfer-new-owner"
                            className="text-input"
                            required
                            value={transferTargetCustomerId}
                            onChange={(event) => setTransferTargetCustomerId(event.target.value)}
                          >
                            {activeTransferTargets.map((target) => (
                              <option key={target.id} value={target.id}>
                                {target.fullName}
                                {target.nickname ? ` (${target.nickname})` : ''}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="transfer-note" className="field-label">
                            Observação (opcional)
                          </label>
                          <input
                            id="transfer-note"
                            className="text-input"
                            placeholder="Ex.: Vendido para o filho"
                            value={transferNote}
                            onChange={(event) => setTransferNote(event.target.value)}
                          />
                        </div>
                      </div>
                    )}
                    <div className="button-row">
                      {activeTransferTargets.length > 0 && (
                        <BotaoDeAcao
                          label="Confirmar Transferência"
                          type="submit"
                          variant="primary"
                          fullWidth={false}
                        />
                      )}
                      <BotaoDeAcao
                        label="Cancelar"
                        variant="secondary"
                        fullWidth={false}
                        onClick={() => setTransferVehicle(null)}
                      />
                    </div>
                  </form>
                )}
              </div>

              {selectedVehicleHistory && (
                <div className="panel-card" data-testid="vehicle-history-card">
                  <h3 className="card-title">
                    Histórico do Carro:{' '}
                    <span className="tabular-nums">
                      {selectedVehicleHistory.vehicle.plateDisplay || 'Placa pendente'}
                    </span>{' '}
                    — {selectedVehicleHistory.vehicle.model}
                  </h3>

                  {selectedVehicleHistory.orders.length === 0 ? (
                    <p className="helper-text">
                      Nenhum serviço registrado para este carro até o momento.
                    </p>
                  ) : (
                    <div className="history-list">
                      {selectedVehicleHistory.orders.map((order) => (
                        <div key={order.id} className="history-item">
                          <div className="history-item-header">
                            <strong className="tabular-nums">
                              OS #{String(order.orderNumber).padStart(4, '0')} •{' '}
                              {formatDatePtBr(order.openedAt)}
                            </strong>
                            <span className="status-badge">
                              {ORDER_STATUS_LABELS[order.status] || order.status}
                            </span>
                          </div>
                          <p className="helper-text tabular-nums">
                            KM:{' '}
                            {order.entryMileageKm !== null
                              ? `${order.entryMileageKm.toLocaleString('pt-BR')} km`
                              : 'Não informada'}{' '}
                            • Dono na época: {order.customerNameAtTime} • Valor:{' '}
                            <strong>{formatCurrencyFromCents(order.totalCents)}</strong>
                          </p>
                          {order.problemDescription && <p>{order.problemDescription}</p>}
                          {order.partNamesSummary && (
                            <p className="helper-text">Peças: {order.partNamesSummary}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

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