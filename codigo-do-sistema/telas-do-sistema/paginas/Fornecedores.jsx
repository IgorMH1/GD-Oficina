import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { JanelaDeConfirmacao } from '../componentes/JanelaDeConfirmacao.jsx';
import { apiRequest } from '../servicos/cliente-api.js';
import { formatPhoneDisplay, maskPhoneBr } from '../servicos/mascaras-de-entrada.js';

const EMPTY_SUPPLIER_FORM = {
  companyName: '',
  contactName: '',
  phonePrimary: '',
  phoneSecondary: '',
  address: '',
  specialties: [],
  notes: ''
};

function buildRemoveSpecialtiesMessage(selectedSpecialties) {
  const totalLinked = selectedSpecialties.reduce(
    (sum, item) => sum + (item.linkedSupplierCount || 0),
    0
  );

  if (selectedSpecialties.length === 1) {
    const [specialty] = selectedSpecialties;
    if (totalLinked > 0) {
      return `Tem certeza que deseja remover a especialidade "${specialty.name}"? ${totalLinked} fornecedor(es) estão vinculados a esta especialidade e ficarão sem ela ao remover. Nenhum fornecedor será apagado.`;
    }
    return `Tem certeza que deseja remover a especialidade "${specialty.name}"? Ela deixará de aparecer nos filtros e no cadastro de fornecedores.`;
  }

  const namesList = selectedSpecialties.map((item) => `"${item.name}"`).join(', ');
  if (totalLinked > 0) {
    return `Tem certeza que deseja remover ${selectedSpecialties.length} especialidades (${namesList})? Há ${totalLinked} vínculo(s) com fornecedores que serão desvinculados com segurança. Nenhum fornecedor será apagado.`;
  }
  return `Tem certeza que deseja remover ${selectedSpecialties.length} especialidades (${namesList})? Elas deixarão de aparecer nos filtros e no cadastro de fornecedores.`;
}

export function Fornecedores() {
  const [suppliers, setSuppliers] = useState([]);
  const [specialtiesList, setSpecialtiesList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSpecialty, setActiveSpecialty] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [isSpecialtiesModalOpen, setIsSpecialtiesModalOpen] = useState(false);
  const [newSpecialtyName, setNewSpecialtyName] = useState('');
  const [isRemoveMode, setIsRemoveMode] = useState(false);
  const [selectedIdsToRemove, setSelectedIdsToRemove] = useState([]);
  const [showManageSpecialties, setShowManageSpecialties] = useState(false);
  const [renamingSpecialtyId, setRenamingSpecialtyId] = useState(null);
  const [renamingSpecialtyText, setRenamingSpecialtyText] = useState('');

  const [formMode, setFormMode] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_SUPPLIER_FORM);

  const [confirmState, setConfirmState] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const loadSpecialties = useCallback(async () => {
    const data = await apiRequest('/api/v1/supplier-specialties');
    setSpecialtiesList(data.specialties || []);
  }, []);

  const loadSuppliers = useCallback(async () => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    }
    if (activeSpecialty) {
      params.set('specialty', activeSpecialty);
    }
    if (showArchived) {
      params.set('includeArchived', 'true');
    }

    const data = await apiRequest(`/api/v1/suppliers?${params.toString()}`);
    setSuppliers(data.suppliers);
  }, [searchQuery, activeSpecialty, showArchived]);

  useEffect(() => {
    loadSpecialties().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadSpecialties]);

  useEffect(() => {
    loadSuppliers().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadSuppliers]);

  const handleCloseSpecialtiesModal = useCallback(() => {
    setIsSpecialtiesModalOpen(false);
    setIsRemoveMode(false);
    setSelectedIdsToRemove([]);
    setShowManageSpecialties(false);
    setRenamingSpecialtyId(null);
    setRenamingSpecialtyText('');
  }, []);

  useEffect(() => {
    if (!isSpecialtiesModalOpen && !confirmState) {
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
      handleCloseSpecialtiesModal();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSpecialtiesModalOpen, confirmState, handleCloseSpecialtiesModal]);

  function toggleSpecialtyInForm(specialtyName) {
    setForm((prev) => {
      const exists = prev.specialties.includes(specialtyName);
      return {
        ...prev,
        specialties: exists
          ? prev.specialties.filter((item) => item !== specialtyName)
          : [...prev.specialties, specialtyName]
      };
    });
  }

  function toggleSpecialtyForRemoval(specialtyId) {
    setSelectedIdsToRemove((prev) =>
      prev.includes(specialtyId) ? prev.filter((id) => id !== specialtyId) : [...prev, specialtyId]
    );
  }

  async function handleAddSpecialty(event) {
    event.preventDefault();
    setFeedback(null);

    const cleaned = newSpecialtyName.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setFeedback({
        type: 'error',
        text: 'Digite o nome do novo tipo de peça antes de adicionar.'
      });
      return;
    }

    try {
      const result = await apiRequest('/api/v1/supplier-specialties', {
        method: 'POST',
        body: { name: cleaned }
      });

      setNewSpecialtyName('');
      await loadSpecialties();
      setFeedback({
        type: 'success',
        text: `Tipo "${result.specialty.name}" adicionado e já disponível para filtros e cadastros.`
      });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleRenameSpecialty(specialty) {
    setFeedback(null);
    const cleaned = renamingSpecialtyText.trim().replace(/\s+/g, ' ');
    if (!cleaned) {
      setFeedback({ type: 'error', text: 'Informe o novo nome da especialidade.' });
      return;
    }

    try {
      const result = await apiRequest(`/api/v1/supplier-specialties/${specialty.id}`, {
        method: 'PATCH',
        body: { name: cleaned }
      });

      if (activeSpecialty === specialty.name) {
        setActiveSpecialty(result.specialty.name);
      }

      setForm((prev) => ({
        ...prev,
        specialties: prev.specialties.map((tag) =>
          tag === specialty.name ? result.specialty.name : tag
        )
      }));

      setRenamingSpecialtyId(null);
      setRenamingSpecialtyText('');
      await loadSpecialties();
      await loadSuppliers();
      setFeedback({
        type: 'success',
        text: `Especialidade renomeada para "${result.specialty.name}".`
      });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  function requestDeleteSelectedSpecialties() {
    const selectedSpecialties = specialtiesList.filter((item) =>
      selectedIdsToRemove.includes(item.id)
    );
    if (selectedSpecialties.length === 0) {
      return;
    }

    setConfirmState({
      title:
        selectedSpecialties.length === 1
          ? 'Remover especialidade?'
          : `Remover ${selectedSpecialties.length} especialidades?`,
      message: buildRemoveSpecialtiesMessage(selectedSpecialties),
      confirmLabel: 'Sim, remover',
      onConfirm: () => handleDeleteSelectedSpecialties(selectedSpecialties)
    });
  }

  async function handleDeleteSelectedSpecialties(selectedSpecialties) {
    setFeedback(null);
    try {
      let totalUnlinked = 0;
      const removedNames = new Set(selectedSpecialties.map((item) => item.name));

      for (const specialty of selectedSpecialties) {
        const result = await apiRequest(`/api/v1/supplier-specialties/${specialty.id}`, {
          method: 'DELETE'
        });
        totalUnlinked += result?.unlinkedSuppliersCount || 0;
      }

      const wasFilteringRemoved = removedNames.has(activeSpecialty);
      if (wasFilteringRemoved) {
        setActiveSpecialty('');
      }

      setForm((prev) => ({
        ...prev,
        specialties: prev.specialties.filter((tag) => !removedNames.has(tag))
      }));

      setConfirmState(null);
      setIsRemoveMode(false);
      setSelectedIdsToRemove([]);
      await loadSpecialties();

      if (!wasFilteringRemoved) {
        await loadSuppliers();
      }

      const unlinkedText =
        totalUnlinked > 0
          ? ` ${totalUnlinked} vínculo(s) de fornecedor foram removidos com segurança.`
          : '';

      const removedLabel =
        selectedSpecialties.length === 1
          ? `Especialidade "${selectedSpecialties[0].name}" removida.`
          : `${selectedSpecialties.length} especialidades removidas.`;

      setFeedback({
        type: 'success',
        text: `${removedLabel}${unlinkedText}`
      });
    } catch (error) {
      setConfirmState(null);
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleSaveSupplier(event) {
    event.preventDefault();
    setFeedback(null);

    try {
      if (formMode === 'edit' && editingId) {
        await apiRequest(`/api/v1/suppliers/${editingId}`, {
          method: 'PATCH',
          body: form
        });
      } else {
        await apiRequest('/api/v1/suppliers', {
          method: 'POST',
          body: form
        });
      }

      setFormMode(null);
      setEditingId(null);
      setForm(EMPTY_SUPPLIER_FORM);
      await loadSpecialties();
      await loadSuppliers();
      setFeedback({ type: 'success', text: 'Fornecedor salvo com sucesso.' });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  async function handleArchiveSupplier(supplierId, archived) {
    try {
      await apiRequest(`/api/v1/suppliers/${supplierId}/archive`, {
        method: 'POST',
        body: { archived }
      });
      setConfirmState(null);
      await loadSuppliers();
      setFeedback({
        type: 'success',
        text: archived ? 'Fornecedor arquivado.' : 'Fornecedor reativado.'
      });
    } catch (error) {
      setConfirmState(null);
      setFeedback({ type: 'error', text: error.message });
    }
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h2 className="page-title">Fornecedores e Autopeças</h2>
          <p className="helper-text">
            Agenda organizada para achar rapidamente o telefone de autopeças, distribuidores e
            retíficas.
          </p>
        </div>
        <div className="button-row-group">
          <BotaoDeAcao
            label="Tipos de Peça / Especialidades"
            variant="secondary"
            fullWidth={false}
            testId="open-specialties-modal-btn"
            onClick={() => {
              setFeedback(null);
              setIsRemoveMode(false);
              setSelectedIdsToRemove([]);
              setShowManageSpecialties(false);
              setRenamingSpecialtyId(null);
              setIsSpecialtiesModalOpen(true);
            }}
          />
          <BotaoDeAcao
            label="+ Novo Fornecedor"
            variant="primary"
            fullWidth={false}
            testId="new-supplier-btn"
            onClick={() => {
              setFeedback(null);
              setEditingId(null);
              setForm(EMPTY_SUPPLIER_FORM);
              setFormMode('create');
            }}
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`alert-banner alert-banner--${feedback.type}`}
          role="alert"
          data-testid="supplier-feedback"
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {formMode && (
        <form className="panel-card" onSubmit={handleSaveSupplier} data-testid="supplier-form">
          <h3 className="card-title">
            {formMode === 'edit' ? 'Editar Fornecedor' : 'Cadastrar Novo Fornecedor'}
          </h3>
          <div className="form-grid">
            <div>
              <label htmlFor="supplier-company" className="field-label">
                Nome da Loja / Fornecedor *
              </label>
              <input
                id="supplier-company"
                className="text-input"
                required
                value={form.companyName}
                onChange={(event) => setForm({ ...form, companyName: event.target.value })}
              />
            </div>
            <div>
              <label htmlFor="supplier-contact" className="field-label">
                Nome do Vendedor (opcional)
              </label>
              <input
                id="supplier-contact"
                className="text-input"
                value={form.contactName}
                onChange={(event) => setForm({ ...form, contactName: event.target.value })}
              />
            </div>
            <div>
              <label htmlFor="supplier-phone-primary" className="field-label">
                Telefone / WhatsApp Principal
              </label>
              <input
                id="supplier-phone-primary"
                type="tel"
                inputMode="tel"
                maxLength={15}
                className="text-input tabular-nums"
                placeholder="(11) 99999-9999"
                value={form.phonePrimary}
                onChange={(event) =>
                  setForm({ ...form, phonePrimary: maskPhoneBr(event.target.value) })
                }
              />
            </div>
            <div>
              <label htmlFor="supplier-phone-secondary" className="field-label">
                Telefone Secundário (opcional)
              </label>
              <input
                id="supplier-phone-secondary"
                type="tel"
                inputMode="tel"
                maxLength={15}
                className="text-input tabular-nums"
                placeholder="(11) 3333-4444"
                value={form.phoneSecondary}
                onChange={(event) =>
                  setForm({ ...form, phoneSecondary: maskPhoneBr(event.target.value) })
                }
              />
            </div>
            <div className="form-grid--full">
              <label htmlFor="supplier-address" className="field-label">
                Endereço / Bairro (opcional)
              </label>
              <input
                id="supplier-address"
                className="text-input"
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
              />
            </div>
            <div className="form-grid--full">
              <span className="field-label">
                Tipos de Peça / Especialidades (clique para marcar)
              </span>
              <div className="chip-row" data-testid="supplier-form-specialties">
                {specialtiesList.length === 0 ? (
                  <p className="helper-text">Nenhuma especialidade cadastrada.</p>
                ) : (
                  specialtiesList.map((specialty) => {
                    const selected = form.specialties.includes(specialty.name);
                    return (
                      <button
                        key={specialty.id}
                        type="button"
                        className={`filter-chip ${selected ? 'filter-chip--active' : ''}`}
                        onClick={() => toggleSpecialtyInForm(specialty.name)}
                      >
                        {specialty.name}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <div className="form-grid--full">
              <label htmlFor="supplier-notes" className="field-label">
                Observações (entrega, motoboy, desconto...)
              </label>
              <textarea
                id="supplier-notes"
                className="text-input text-area"
                rows={2}
                value={form.notes}
                onChange={(event) => setForm({ ...form, notes: event.target.value })}
              />
            </div>
          </div>

          <div className="button-row--split">
            <BotaoDeAcao
              label="Cancelar"
              variant="secondary"
              fullWidth={false}
              onClick={() => setFormMode(null)}
            />
            <BotaoDeAcao
              label="Salvar Fornecedor"
              type="submit"
              variant="primary"
              fullWidth={false}
            />
          </div>
        </form>
      )}

      <section className="panel-card">
        <label htmlFor="supplier-search-input" className="field-label">
          Buscar fornecedor (nome da loja, vendedor, telefone ou entrega)
        </label>
        <input
          id="supplier-search-input"
          type="search"
          className="text-input"
          placeholder="Ex.: São Jorge, Carlos, motoboy..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
        />

        <div
          className="chip-row"
          aria-label="Filtrar por especialidade"
          data-testid="supplier-filter-chips"
        >
          <button
            type="button"
            className={`filter-chip ${activeSpecialty === '' ? 'filter-chip--active' : ''}`}
            onClick={() => setActiveSpecialty('')}
          >
            Todas
          </button>
          {specialtiesList.map((specialty) => (
            <button
              key={specialty.id}
              type="button"
              className={`filter-chip ${
                activeSpecialty === specialty.name ? 'filter-chip--active' : ''
              }`}
              onClick={() => setActiveSpecialty(specialty.name)}
            >
              {specialty.name}
            </button>
          ))}
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(event) => setShowArchived(event.target.checked)}
          />
          <span>Mostrar fornecedores arquivados</span>
        </label>

        <div className="supplier-grid" data-testid="suppliers-list">
          {suppliers.length === 0 ? (
            <p className="helper-text">Nenhum fornecedor encontrado para esse filtro.</p>
          ) : (
            suppliers.map((supplier) => (
              <article key={supplier.id} className="supplier-card">
                <h3 className="card-title">{supplier.companyName}</h3>
                {supplier.contactName && (
                  <p className="helper-text">
                    Vendedor: <strong>{supplier.contactName}</strong>
                  </p>
                )}
                <p className="phone-highlight tabular-nums">
                  {formatPhoneDisplay(supplier.phonePrimary) || 'Telefone não informado'}
                </p>
                {supplier.phoneSecondary && (
                  <p className="helper-text tabular-nums">
                    Outro: {formatPhoneDisplay(supplier.phoneSecondary)}
                  </p>
                )}
                {supplier.address && <p className="helper-text">{supplier.address}</p>}

                {supplier.specialties.length > 0 && (
                  <div className="tag-list">
                    {supplier.specialties.map((tag) => (
                      <span key={tag} className="status-badge">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {supplier.notes && <p className="vehicle-notes">{supplier.notes}</p>}

                <div className="button-row--split">
                  <BotaoDeAcao
                    label="Editar"
                    variant="secondary"
                    fullWidth={false}
                    onClick={() => {
                      setEditingId(supplier.id);
                      setForm({
                        companyName: supplier.companyName,
                        contactName: supplier.contactName,
                        phonePrimary: maskPhoneBr(supplier.phonePrimary),
                        phoneSecondary: maskPhoneBr(supplier.phoneSecondary),
                        address: supplier.address,
                        specialties: supplier.specialties,
                        notes: supplier.notes
                      });
                      setFormMode('edit');
                    }}
                  />
                  <BotaoDeAcao
                    label={supplier.isArchived ? 'Reativar' : 'Arquivar'}
                    variant={supplier.isArchived ? 'success' : 'danger'}
                    fullWidth={false}
                    onClick={() => {
                      if (supplier.isArchived) {
                        handleArchiveSupplier(supplier.id, false);
                      } else {
                        setConfirmState({
                          title: 'Arquivar fornecedor?',
                          message: `Deseja arquivar ${supplier.companyName}?`,
                          confirmLabel: 'Sim, arquivar',
                          onConfirm: () => handleArchiveSupplier(supplier.id, true)
                        });
                      }
                    }}
                  />
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {isSpecialtiesModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="specialties-modal-title"
          data-testid="specialties-manager-modal"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseSpecialtiesModal();
            }
          }}
        >
          <div
            className="modal-card"
            style={{ maxWidth: 720, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}
            data-testid="specialties-manager-section"
          >
            <div className="modal-header">
              <div>
                <h3 id="specialties-modal-title" className="modal-title">
                  Tipos de Peça / Especialidades
                </h3>
                <p className="helper-text" style={{ marginTop: 4 }}>
                  Adicione, renomeie ou remova especialidades usadas nos filtros e cadastros.
                </p>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="Fechar gerenciamento de especialidades"
                data-testid="close-specialties-modal-btn"
                onClick={handleCloseSpecialtiesModal}
              >
                ✕ Fechar
              </button>
            </div>

            {!isRemoveMode && (
              <>
                <form
                  className="specialty-add-bar"
                  onSubmit={handleAddSpecialty}
                  data-testid="add-specialty-form"
                >
                  <div>
                    <label htmlFor="new-specialty-input" className="field-label">
                      Novo tipo de peça ou especialidade
                    </label>
                    <input
                      id="new-specialty-input"
                      className="text-input"
                      placeholder="Ex.: Escapamento, Injeção Eletrônica, Radiadores..."
                      value={newSpecialtyName}
                      onChange={(event) => setNewSpecialtyName(event.target.value)}
                    />
                  </div>
                  <BotaoDeAcao
                    label="+ Adicionar Tipo"
                    type="submit"
                    variant="primary"
                    fullWidth={false}
                    testId="add-specialty-btn"
                  />
                </form>

                {specialtiesList.length > 0 && (
                  <div className="button-row-group" style={{ marginTop: 12, marginBottom: 14 }}>
                    <BotaoDeAcao
                      label="Remover Tipo"
                      variant="danger"
                      fullWidth={false}
                      testId="toggle-remove-specialties-btn"
                      onClick={() => {
                        setShowManageSpecialties(false);
                        setRenamingSpecialtyId(null);
                        setSelectedIdsToRemove([]);
                        setIsRemoveMode(true);
                      }}
                    />
                    <BotaoDeAcao
                      label={showManageSpecialties ? 'Fechar Renomeação' : 'Renomear Tipos'}
                      variant="secondary"
                      fullWidth={false}
                      testId="manage-specialties-btn"
                      onClick={() => {
                        setShowManageSpecialties((prev) => !prev);
                        setRenamingSpecialtyId(null);
                      }}
                    />
                  </div>
                )}

                <div className="specialty-pills-list" data-testid="specialties-clean-list">
                  {specialtiesList.length === 0 ? (
                    <p className="helper-text">Nenhum tipo de peça cadastrado ainda.</p>
                  ) : (
                    specialtiesList.map((item) => (
                      <div key={item.id} className="specialty-pill-item">
                        <span>{item.name}</span>
                      </div>
                    ))
                  )}
                </div>

                {showManageSpecialties && specialtiesList.length > 0 && (
                  <div className="specialty-manage-list" data-testid="all-specialties-manage-list">
                    {specialtiesList.map((item) => (
                      <div key={item.id} className="specialty-manage-row">
                        {renamingSpecialtyId === item.id ? (
                          <>
                            <div style={{ flex: '1 1 260px' }}>
                              <label htmlFor={`rename-spec-${item.id}`} className="field-label">
                                Novo nome para {item.name}
                              </label>
                              <input
                                id={`rename-spec-${item.id}`}
                                className="text-input"
                                value={renamingSpecialtyText}
                                onChange={(event) => setRenamingSpecialtyText(event.target.value)}
                              />
                            </div>
                            <div className="button-row-group">
                              <BotaoDeAcao
                                label="Cancelar"
                                variant="secondary"
                                fullWidth={false}
                                onClick={() => setRenamingSpecialtyId(null)}
                              />
                              <BotaoDeAcao
                                label="Salvar Nome"
                                variant="primary"
                                fullWidth={false}
                                onClick={() => handleRenameSpecialty(item)}
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <strong>{item.name}</strong>
                              {item.linkedSupplierCount > 0 && (
                                <span className="helper-text tabular-nums">
                                  {' '}
                                  • {item.linkedSupplierCount} fornecedor(es)
                                </span>
                              )}
                            </div>
                            <BotaoDeAcao
                              label="Renomear"
                              variant="secondary"
                              fullWidth={false}
                              onClick={() => {
                                setRenamingSpecialtyId(item.id);
                                setRenamingSpecialtyText(item.name);
                              }}
                            />
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {isRemoveMode && (
              <div data-testid="remove-specialties-panel">
                <div className="alert-banner alert-banner--error" style={{ marginBottom: 14 }}>
                  <span>
                    Clique nos tipos que deseja remover e depois aperte em{' '}
                    <strong>Confirmar Remoção</strong>.
                  </span>
                </div>

                <div className="chip-row" data-testid="specialties-remove-selection-list">
                  {specialtiesList.map((item) => {
                    const selected = selectedIdsToRemove.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className="filter-chip"
                        aria-pressed={selected}
                        data-testid={`select-remove-specialty-${item.name}`}
                        style={
                          selected
                            ? {
                                backgroundColor: '#fee2e2',
                                borderColor: '#dc2626',
                                color: '#991b1b',
                                fontWeight: 700
                              }
                            : undefined
                        }
                        onClick={() => toggleSpecialtyForRemoval(item.id)}
                      >
                        {selected ? `✓ ${item.name}` : item.name}
                      </button>
                    );
                  })}
                </div>

                <div className="button-row--split" style={{ marginTop: 18 }}>
                  <BotaoDeAcao
                    label="Cancelar"
                    variant="secondary"
                    fullWidth={false}
                    testId="cancel-remove-specialties-btn"
                    onClick={() => {
                      setIsRemoveMode(false);
                      setSelectedIdsToRemove([]);
                    }}
                  />
                  <BotaoDeAcao
                    label={
                      selectedIdsToRemove.length > 0
                        ? `Confirmar Remoção (${selectedIdsToRemove.length})`
                        : 'Confirmar Remoção'
                    }
                    variant="danger"
                    fullWidth={false}
                    disabled={selectedIdsToRemove.length === 0}
                    testId="confirm-remove-specialties-btn"
                    onClick={requestDeleteSelectedSpecialties}
                  />
                </div>
              </div>
            )}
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