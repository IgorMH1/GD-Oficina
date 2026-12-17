import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import {
  apiRequest,
  formatCurrencyFromCents,
  formatDatePtBr
} from '../servicos/cliente-api.js';

const DASHBOARD_GROUPS = [
  { key: 'IN_PROGRESS', title: 'Fazendo', badgeClass: 'status-badge--primary' },
  { key: 'WAITING_PART', title: 'Aguardando Peça', badgeClass: 'status-badge--warning' },
  { key: 'READY', title: 'Pronto para Retirar', badgeClass: 'status-badge--ok' },
  { key: 'QUOTE', title: 'Orçamentos Abertos', badgeClass: 'status-badge--info' }
];

export function PainelInicial({
  healthState,
  onOpenNewOrder,
  onOpenOrder,
  onOpenCustomers,
  onOpenInventory
}) {
  const [dashboard, setDashboard] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      const data = await apiRequest('/api/v1/dashboard');
      setDashboard(data);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(error.message);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="page-container" data-testid="home-dashboard">
      <div className="page-header">
        <div>
          <h2 className="page-title">{dashboard?.workshopName || 'Visão Geral da Oficina'}</h2>
          <p className="helper-text">
            {dashboard
              ? `${dashboard.activeOrdersCount} serviço(s) ativo(s) no pátio${
                  dashboard.overdueCount > 0 ? ` • ${dashboard.overdueCount} atrasado(s)` : ''
                }`
              : 'Carregando resumo do dia...'}
          </p>
        </div>

        <div className="shortcuts-bar">
          <BotaoDeAcao
            label="+ Novo Serviço"
            variant="primary"
            fullWidth={false}
            testId="home-new-order-btn"
            onClick={onOpenNewOrder}
          />
          <BotaoDeAcao
            label="+ Novo Cliente"
            variant="secondary"
            fullWidth={false}
            testId="home-new-customer-btn"
            onClick={onOpenCustomers}
          />
          <BotaoDeAcao
            label="Ver Estoque"
            variant="secondary"
            fullWidth={false}
            testId="home-inventory-btn"
            onClick={onOpenInventory}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="alert-banner alert-banner--error" role="alert">
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="dashboard-layout">
        <section className="dashboard-groups" aria-label="Carros na oficina por situação">
          {DASHBOARD_GROUPS.map((group) => {
            const list = dashboard?.activeOrdersByStatus?.[group.key] || [];
            return (
              <div
                key={group.key}
                className="dashboard-group-card"
                data-testid={`dashboard-group-${group.key}`}
              >
                <div className="dashboard-group-header">
                  <h3 className="dashboard-group-title">{group.title}</h3>
                  <span className={`status-badge ${group.badgeClass} tabular-nums`}>
                    {list.length}
                  </span>
                </div>

                {list.length === 0 ? (
                  <p className="helper-text">Nenhum carro nesta etapa.</p>
                ) : (
                  <div className="dashboard-order-list">
                    {list.map((order) => (
                      <button
                        key={order.id}
                        type="button"
                        className={`dashboard-order-card ${
                          order.isOverdue ? 'dashboard-order-card--overdue' : ''
                        }`}
                        onClick={() => onOpenOrder(order.id)}
                      >
                        <div className="history-item-header">
                          <strong className="tabular-nums">
                            #{String(order.orderNumber).padStart(4, '0')} •{' '}
                            {order.plateDisplay || 'Placa pendente'}
                          </strong>
                          {order.isOverdue && (
                            <span className="status-badge status-badge--error">Atrasado</span>
                          )}
                        </div>
                        <div>
                          <strong>
                            {[order.brand, order.model].filter(Boolean).join(' ') || 'Veículo'}
                          </strong>{' '}
                          — {order.customerName}
                        </div>
                        <div className="history-item-header tabular-nums">
                          <span>
                            {order.dueDate
                              ? `Previsão: ${formatDatePtBr(order.dueDate)}`
                              : `Abertura: ${formatDatePtBr(order.openedAt)}`}
                          </span>
                          <strong>{formatCurrencyFromCents(order.totalCents)}</strong>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>

        <aside className="dashboard-sidebar-card" data-testid="home-low-stock-card">
          <div className="dashboard-group-header">
            <h3 className="dashboard-group-title">Peças Acabando</h3>
            <span
              className={`status-badge ${
                (dashboard?.lowStockCount || 0) > 0 ? 'status-badge--error' : 'status-badge--ok'
              } tabular-nums`}
            >
              {dashboard?.lowStockCount || 0}
            </span>
          </div>

          {!dashboard || dashboard.lowStockParts.length === 0 ? (
            <p className="helper-text">Todas as peças da prateleira estão com estoque em dia.</p>
          ) : (
            <div className="low-stock-mini-list">
              {dashboard.lowStockParts.slice(0, 6).map((part) => (
                <div key={part.id} className="low-stock-mini-item">
                  <div className="history-item-header">
                    <strong>{part.name}</strong>
                    <span
                      className={`status-badge ${
                        part.stockAlert === 'OUT_OF_STOCK'
                          ? 'status-badge--error'
                          : 'status-badge--warning'
                      }`}
                    >
                      {part.stockAlert === 'OUT_OF_STOCK' ? 'Sem estoque' : 'Acabando'}
                    </span>
                  </div>
                  <p className="helper-text tabular-nums">
                    Saldo: <strong>{part.quantityOnHand}</strong> (mínimo {part.minQuantity})
                  </p>
                  {part.supplierName && (
                    <p className="helper-text tabular-nums">
                      Comprar em: {part.supplierName}
                      {part.supplierPhone ? ` — ${part.supplierPhone}` : ''}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <BotaoDeAcao
            label="Abrir Estoque de Peças"
            variant="secondary"
            onClick={onOpenInventory}
          />
        </aside>
      </div>

      <footer className="panel-card dashboard-footer-bar">
        <div className="inline-actions">
          {healthState.loading ? (
            <span className="status-badge">Verificando sistema...</span>
          ) : healthState.ok ? (
            <span className="status-badge status-badge--ok" data-testid="health-status">
              Banco local conectado (v{healthState.version})
            </span>
          ) : (
            <span className="status-badge status-badge--error" data-testid="health-status">
              Servidor local indisponível
            </span>
          )}

          {dashboard?.autoBackupActive && (
            <span className="status-badge status-badge--info" data-testid="auto-backup-badge">
              Backup automático diário ativo
            </span>
          )}
        </div>

        <BotaoDeAcao
          label="Atualizar Painel"
          variant="secondary"
          fullWidth={false}
          onClick={loadDashboard}
        />
      </footer>
    </div>
  );
}