import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { apiRequest, formatDatePtBr } from '../servicos/cliente-api.js';
import { maskPhoneBr } from '../servicos/mascaras-de-entrada.js';

export function BackupEOficina() {
  const [statusData, setStatusData] = useState(null);
  const [settingsForm, setSettingsForm] = useState({
    workshopName: '',
    phone: '',
    address: ''
  });
  const [feedback, setFeedback] = useState(null);

  const loadStatus = useCallback(async () => {
    const data = await apiRequest('/api/v1/settings');
    setStatusData(data);
    setSettingsForm({
      workshopName: data.settings.workshopName || '',
      phone: maskPhoneBr(data.settings.phone || ''),
      address: data.settings.address || ''
    });
  }, []);

  useEffect(() => {
    loadStatus().catch((error) => {
      setFeedback({ type: 'error', text: error.message });
    });
  }, [loadStatus]);

  async function handleSaveSettings(event) {
    event.preventDefault();
    setFeedback(null);
    try {
      await apiRequest('/api/v1/settings', {
        method: 'PATCH',
        body: settingsForm
      });
      await loadStatus();
      setFeedback({
        type: 'success',
        text: 'Dados da oficina salvos! Eles já aparecem nos orçamentos e recibos A4.'
      });
    } catch (error) {
      setFeedback({ type: 'error', text: error.message });
    }
  }

  return (
    <div className="page-container" data-testid="workshop-settings-page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Dados da Oficina</h2>
          <p className="helper-text">
            Personalize o nome, telefone e endereço exibidos no cabeçalho dos orçamentos e recibos
            A4.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`alert-banner alert-banner--${feedback.type}`}
          role="alert"
          data-testid="settings-feedback"
        >
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="panel-card">
        <h3 className="card-title">Cabeçalho do Orçamento e Recibo A4</h3>
        <form onSubmit={handleSaveSettings} data-testid="workshop-settings-form">
          <div className="form-grid">
            <div className="form-grid--full">
              <label htmlFor="settings-workshop-name" className="field-label">
                Nome da Oficina *
              </label>
              <input
                id="settings-workshop-name"
                className="text-input"
                required
                value={settingsForm.workshopName}
                onChange={(event) =>
                  setSettingsForm({ ...settingsForm, workshopName: event.target.value })
                }
              />
            </div>
            <div>
              <label htmlFor="settings-phone" className="field-label">
                Telefone / WhatsApp da Oficina
              </label>
              <input
                id="settings-phone"
                type="tel"
                inputMode="tel"
                maxLength={15}
                className="text-input tabular-nums"
                placeholder="(11) 99999-9999"
                value={settingsForm.phone}
                onChange={(event) =>
                  setSettingsForm({ ...settingsForm, phone: maskPhoneBr(event.target.value) })
                }
              />
            </div>
            <div>
              <label htmlFor="settings-address" className="field-label">
                Endereço da Oficina
              </label>
              <input
                id="settings-address"
                className="text-input"
                placeholder="Rua, número e bairro"
                value={settingsForm.address}
                onChange={(event) =>
                  setSettingsForm({ ...settingsForm, address: event.target.value })
                }
              />
            </div>
          </div>

          <div className="button-row">
            <BotaoDeAcao
              label="Salvar Dados da Oficina"
              type="submit"
              variant="primary"
              fullWidth={false}
            />
          </div>
        </form>
      </section>

      <section className="auto-backup-readonly-card" data-testid="auto-backup-status-card">
        <div className="detail-header">
          <div>
            <h3 className="card-title" style={{ marginBottom: 4 }}>
              Proteção Automática dos Dados
            </h3>
            <p className="helper-text">
              O sistema realiza cópias de segurança automáticas diariamente ao iniciar, mantendo os
              últimos {statusData?.autoBackup?.retentionDays || 7} dias salvos localmente sem
              precisar de ação manual.
            </p>
          </div>
          <span className="status-badge status-badge--ok">Backup automático ativo</span>
        </div>

        {statusData?.autoBackup?.latestCreatedAt && (
          <p className="helper-text tabular-nums" style={{ marginTop: 8 }}>
            Última cópia automática registrada em:{' '}
            <strong>{formatDatePtBr(statusData.autoBackup.latestCreatedAt)}</strong> (
            {statusData.autoBackup.count} arquivo(s) mantido(s)).
          </p>
        )}

        {statusData?.stats && (
          <div className="stats-strip tabular-nums">
            <div className="stat-pill">
              <span className="stat-pill-number">{statusData.stats.customers}</span>
              <span>Clientes</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill-number">{statusData.stats.vehicles}</span>
              <span>Carros</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill-number">{statusData.stats.serviceOrders}</span>
              <span>Serviços (OS)</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill-number">{statusData.stats.inventoryParts}</span>
              <span>Peças</span>
            </div>
            <div className="stat-pill">
              <span className="stat-pill-number">{statusData.stats.suppliers}</span>
              <span>Fornecedores</span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}