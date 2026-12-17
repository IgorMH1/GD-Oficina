export function BotaoDeAcao({
  label,
  onClick,
  variant = 'secondary',
  type = 'button',
  active = false,
  disabled = false,
  fullWidth = true,
  icon = null,
  testId
}) {
  if (typeof label !== 'string' || label.trim().length === 0) {
    throw new Error('BotaoDeAcao requires a non-empty label prop.');
  }

  let effectiveVariant = variant;
  if (variant === 'sidebar') {
    effectiveVariant = active ? 'sidebar-active' : 'sidebar';
  } else if (active) {
    effectiveVariant = 'selected';
  }

  const widthClass = fullWidth ? 'action-button--full' : 'action-button--auto';

  return (
    <button
      type={type}
      disabled={disabled}
      data-testid={testId}
      className={`action-button action-button--${effectiveVariant} ${widthClass}`}
      onClick={onClick}
    >
      {icon && <span className="action-button-icon">{icon}</span>}
      <span>{label}</span>
    </button>
  );
}