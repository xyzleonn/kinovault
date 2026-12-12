import { Check } from 'lucide-react';

interface AppCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * App-styled checkbox for dialog form options (effect on submit/action).
 * Rendered as a <button role="checkbox"> so it can live inside a <label>:
 * clicking the label text forwards exactly one click to the button.
 */
export function AppCheckbox({ checked, onChange, ariaLabel, disabled = false }: AppCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`app-checkbox${checked ? ' app-checkbox--checked' : ''}`}
      onClick={() => onChange(!checked)}
    >
      {checked && <Check size={13} strokeWidth={3} aria-hidden="true" />}
    </button>
  );
}

interface AppSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * App-styled switch for settings that take effect immediately.
 * Reuses the established .toggle-switch visuals.
 */
export function AppSwitch({ checked, onChange, ariaLabel, disabled = false }: AppSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      className={`toggle-switch${checked ? ' toggle-switch--on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="toggle-switch__thumb" />
    </button>
  );
}
