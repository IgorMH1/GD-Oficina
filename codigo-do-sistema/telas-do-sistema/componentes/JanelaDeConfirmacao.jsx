import { useEffect } from 'react';
import { BotaoDeAcao } from './BotaoDeAcao.jsx';

export function JanelaDeConfirmacao({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  confirmVariant = 'danger',
  onConfirm,
  onCancel
}) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onCancel();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h3 id="confirm-dialog-title" className="modal-title">
            {title}
          </h3>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Fechar janela de confirmação"
            onClick={onCancel}
          >
            ✕ Fechar
          </button>
        </div>

        <p className="modal-message">{message}</p>

        <div className="modal-actions">
          <BotaoDeAcao
            label={cancelLabel}
            variant="secondary"
            fullWidth={false}
            onClick={onCancel}
          />
          <BotaoDeAcao
            label={confirmLabel}
            variant={confirmVariant}
            fullWidth={false}
            onClick={onConfirm}
          />
        </div>
      </div>
    </div>
  );
}