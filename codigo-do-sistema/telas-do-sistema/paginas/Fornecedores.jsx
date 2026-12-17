import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { JanelaDeConfirmacao } from '../componentes/JanelaDeConfirmacao.jsx';
import { apiRequest } from '../servicos/cliente-api.js';

const EMPTY_SUPPLIER_FORM = {
  companyName: '',
  contactName: '',
  phonePrimary: '',
  phoneSecondary: '',
  address: '',
  specialties: [],
  notes: ''
};

function buildRemoveSpecialtyMessage(specialty) {
  if (specialty.linkedSupplierCount > 0) {
    return `Tem certeza que deseja remover a especialidade "${specialty.name}"? ${specialty.linkedSupplierCount} fornecedor(es) estão vinculados a esta especialidade e ficarão sem ela ao remover. Nenhum fornecedor será apagado.`;
  }
  return `Tem certeza que deseja remover a especialidade "${specialty.name}"? Ela deixará de aparecer nos filtros e no cadastro de fornecedores.`;
}

export function Fornecedores() {
  const [suppliers, setSuppliers] = useState([]);
  const [specialtiesList, setSpecialtiesList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSpecialty, setActiveSpecialty] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [newSpecialtyName, setNewSpecialtyName] = useState('');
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

  function requestDeleteSpecialty(specialty) {
    setConfirmState({
      title: 'Remover especialidade?',
      message: buildRemoveSpecialtyMessage(specialty),
      confirmLabel: 'Sim, remover',
      onConfirm: () => handleDeleteSpecialty(specialty)
    });
  }

  async function handleDeleteSpecialty(specialty) {
    setFeedback(null);
    try {
      const result = await apiRequest(`/api/v1/supplier-specialties/${specialty.id}`, {
        method: 'DELETE'
      });

      const wasFilteringRemoved = activeSpecialty === specialty.name;
      if (wasFilteringRemoved) {
        setActiveSpecialty('');
      }

      setForm((prev) => ({
        ...prev,
        specialties: prev.specialties.filter((tag) => tag !== specialty.name)
      }));

      setConfirmState(null);
      await loadSpecialties();

      if (!wasFilteringRemoved) {
        await loadSuppliers();
      }

      const unlinkedText =
        result?.unlinkedSuppliersCount > 0
          ? ` ${result.unlinkedSuppliersCount} fornecedor(es) foram desvinculados com segurança.`
          : '';

      setFeedback({
        type: 'success',
        text: `Especialidade "${specialty.name}" removida.${unlinkedText}`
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
                className="text-input tabular-nums"
                placeholder="(11) 99999-0000"
                value={form.phonePrimary}
                onChange={(event) => setForm({ ...form, phonePrimary: event.target.value })}
              />
            </div>
            <div>
              <label htmlFor="supplier-phone-secondary" className="field-label">
                Telefone Secundário (opcional)
              </label>
              <input
                id="supplier-phone-secondary"
                className="text-input tabular-nums"
                value={form.phoneSecondary}
                onChange={(event) => setForm({ ...form, phoneSecondary: event.target.value })}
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
            <BotaoDeAcao label="Salvar Fornecedor" type="submit" variant="primary" fullWidth={false} />
          </div>
        </form>
      )}

      <section className="panel-card" data-testid="specialties-manager-section">
        <div className="detail-header">
          <div>
            <h3 className="card-title" style={{ marginBottom: 4 }}>
              Tipos de Peça / Especialidades
            </h3>
            <p className="helper-text">
              Adicione novos tipos ou clique em <strong>✕ Remover</strong> ao lado de qualquer tipo
              para excluir.
            </p>
          </div>
          {specialtiesList.length > 0 && (
            <BotaoDeAcao
              label={showManageSpecialties ? 'Fechar Edição de Nomes' : 'Renomear Tipos'}
              variant="secondary"
              fullWidth={false}
              testId="manage-specialties-btn"
              onClick={() => {
                setShowManageSpecialties((prev) => !prev);
                setRenamingSpecialtyId(null);
              }}
            />
          )}
        </div>

        <form className="specialty-add-bar" onSubmit={handleAddSpecialty} data-testid="add-specialty-form">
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

        <div className="specialty-pills-list" data-testid="specialties-removable-list">
          {specialtiesList.length === 0 ? (
            <p className="helper-text">Nenhum tipo de peça cadastrado ainda.</p>
          ) : (
            specialtiesList.map((item) => (
              <div key={item.id} className="specialty-pill-item">
                <span>{item.name}</span>
                <button
                  type="button"
                  className="specialty-pill-remove"
                  aria-label={`Remover especialidade ${item.name}`}
                  title={`Remover ${item.name}`}
                  data-testid={`remove-specialty-${item.name}`}
                  onClick={() => requestDeleteSpecialty(item)}
                >
                  ✕ Remover
                </button>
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
                    <div className="button-row-group">
                      <BotaoDeAcao
                        label="Renomear"
                        variant="secondary"
                        fullWidth={false}
                        onClick={() => {
                          setRenamingSpecialtyId(item.id);
                          setRenamingSpecialtyText(item.name);
                        }}
                      />
                      <BotaoDeAcao
                        label="Remover"
                        variant="danger"
                        fullWidth={false}
                        onClick={() => requestDeleteSpecialty(item)}
                      />
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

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
                  {supplier.phonePrimary || 'Telefone não informado'}
                </p>
                {supplier.phoneSecondary && (
                  <p className="helper-text tabular-nums">Outro: {supplier.phoneSecondary}</p>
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
                        phonePrimary: supplier.phonePrimary,
                        phoneSecondary: supplier.phoneSecondary,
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