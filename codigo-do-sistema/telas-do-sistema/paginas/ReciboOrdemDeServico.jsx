import { BotaoDeAcao } from '../componentes/BotaoDeAcao.jsx';
import { formatCurrencyFromCents, formatDatePtBr } from '../servicos/cliente-api.js';

const STATUS_LABELS = {
  QUOTE: 'Orçamento',
  WAITING_PART: 'Aguardando Peça',
  IN_PROGRESS: 'Em Andamento',
  READY: 'Pronto',
  DELIVERED: 'Entregue',
  CANCELLED: 'Cancelado'
};

export function ReciboOrdemDeServico({ orderDetails, onBack }) {
  const { order, laborItems, partItems, totals, workshopSettings } = orderDetails;
  const isQuote = order.status === 'QUOTE';
  const documentTitle = isQuote ? 'ORÇAMENTO DE SERVIÇO' : 'ORDEM DE SERVIÇO / RECIBO';

  return (
    <div className="page-container">
      <div className="action-bar no-print button-row" style={{ marginTop: 0 }}>
        <BotaoDeAcao
          label="Imprimir / Salvar PDF"
          variant="primary"
          fullWidth={false}
          testId="print-receipt-btn"
          onClick={() => window.print()}
        />
        <BotaoDeAcao
          label="Voltar para o Serviço"
          variant="secondary"
          fullWidth={false}
          testId="back-from-receipt-btn"
          onClick={onBack}
        />
      </div>

      <article className="receipt-sheet" data-testid="receipt-sheet">
        <header className="receipt-header">
          <div>
            <h2 className="receipt-workshop-name">
              {workshopSettings?.workshopName || 'Oficina Mecânica'}
            </h2>
            {workshopSettings?.phone && (
              <p className="receipt-meta tabular-nums">Telefone: {workshopSettings.phone}</p>
            )}
            {workshopSettings?.address && (
              <p className="receipt-meta">{workshopSettings.address}</p>
            )}
          </div>

          <div className="receipt-doc-info">
            <div className="receipt-order-number tabular-nums">
              {documentTitle} #{String(order.orderNumber).padStart(4, '0')}
            </div>
            <p className="receipt-meta tabular-nums">Data: {formatDatePtBr(order.openedAt)}</p>
            <p className="receipt-meta">Situação: {STATUS_LABELS[order.status] || order.status}</p>
            {order.dueDate && (
              <p className="receipt-meta tabular-nums">Previsão: {formatDatePtBr(order.dueDate)}</p>
            )}
          </div>
        </header>

        <section className="receipt-box">
          <div className="receipt-grid">
            <div>
              <strong>Cliente:</strong> {order.customer.fullName}
              {order.customer.phone && (
                <div className="receipt-meta tabular-nums">Tel.: {order.customer.phone}</div>
              )}
            </div>
            <div>
              <strong>Veículo:</strong>{' '}
              {[order.vehicle.brand, order.vehicle.model, order.vehicle.year]
                .filter(Boolean)
                .join(' ') || 'Não informado'}
              <div className="receipt-meta tabular-nums">
                Placa: <strong>{order.vehicle.plateDisplay || 'Placa pendente'}</strong>
                {order.entryMileageKm !== null
                  ? ` • KM: ${order.entryMileageKm.toLocaleString('pt-BR')} km`
                  : ''}
              </div>
            </div>
          </div>

          {order.problemDescription && (
            <div className="receipt-problem">
              <strong>Serviço solicitado / relato:</strong> {order.problemDescription}
            </div>
          )}
        </section>

        <section className="receipt-section">
          <h3 className="receipt-section-title">Serviços (Mão de Obra)</h3>
          {laborItems.length === 0 ? (
            <p className="receipt-meta">Nenhum item de mão de obra discriminado.</p>
          ) : (
            <table className="receipt-table">
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th className="receipt-col-money">Valor</th>
                </tr>
              </thead>
              <tbody>
                {laborItems.map((item) => (
                  <tr key={item.id}>
                    <td>{item.description}</td>
                    <td className="receipt-col-money tabular-nums">
                      {formatCurrencyFromCents(item.priceCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="receipt-section">
          <h3 className="receipt-section-title">Peças Utilizadas</h3>
          {partItems.length === 0 ? (
            <p className="receipt-meta">Nenhuma peça discriminada.</p>
          ) : (
            <table className="receipt-table">
              <thead>
                <tr>
                  <th>Peça</th>
                  <th className="receipt-col-qty">Qtd</th>
                  <th className="receipt-col-money">Unitário</th>
                  <th className="receipt-col-money">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {partItems.map((item) => (
                  <tr key={item.id}>
                    <td>{item.partNameSnapshot}</td>
                    <td className="receipt-col-qty tabular-nums">{item.quantity}</td>
                    <td className="receipt-col-money tabular-nums">
                      {formatCurrencyFromCents(item.unitPriceCents)}
                    </td>
                    <td className="receipt-col-money tabular-nums">
                      {formatCurrencyFromCents(item.quantity * item.unitPriceCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="receipt-totals tabular-nums" data-testid="receipt-total-box">
          <div className="receipt-total-line">
            <span>Mão de obra:</span>
            <span>{formatCurrencyFromCents(totals.laborTotalCents)}</span>
          </div>
          <div className="receipt-total-line">
            <span>Peças:</span>
            <span>{formatCurrencyFromCents(totals.partsTotalCents)}</span>
          </div>
          {totals.discountCents > 0 && (
            <div className="receipt-total-line">
              <span>Desconto:</span>
              <span>- {formatCurrencyFromCents(totals.discountCents)}</span>
            </div>
          )}
          <div className="receipt-grand-total">
            <span>Total:</span>
            <span>{formatCurrencyFromCents(totals.totalCents)}</span>
          </div>
        </section>

        <footer className="receipt-signatures">
          <div className="signature-line">
            {workshopSettings?.workshopName || 'Responsável pela Oficina'}
          </div>
          <div className="signature-line">Assinatura do Cliente</div>
        </footer>
      </article>
    </div>
  );
}