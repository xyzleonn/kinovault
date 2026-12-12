import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface AppSelectOption {
  value: string;
  label: string;
}

interface AppSelectProps {
  value: string;
  options: AppSelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  id?: string;
  variant?: 'field' | 'plain';
  fullWidth?: boolean;
  disabled?: boolean;
}

interface PopupPosition {
  top: number;
  left: number;
  minWidth: number;
}

function computePosition(trigger: HTMLElement): PopupPosition {
  const rect = trigger.getBoundingClientRect();
  const width = Math.max(rect.width, 180);
  const left = Math.min(Math.max(rect.left, 8), Math.max(8, window.innerWidth - width - 8));
  const estimatedHeight = 320;
  const below = rect.bottom + 6;
  const top = below + estimatedHeight > window.innerHeight - 8 ? Math.max(8, rect.top - estimatedHeight - 6) : below;
  return { top, left, minWidth: width };
}

/**
 * App-styled replacement for native <select> (whose popup is OS-rendered and
 * cannot be themed). Button + listbox popup with full keyboard support.
 * The popup is fixed-positioned but rendered in-place so it also works
 * inside native <dialog> top layers (where a body portal would sit under
 * the backdrop).
 */
export function AppSelect({
  value,
  options,
  onChange,
  ariaLabel,
  id,
  variant = 'field',
  fullWidth = false,
  disabled = false,
}: AppSelectProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLSpanElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<PopupPosition | null>(null);

  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selectedLabel = options[selectedIndex]?.label ?? '';
  const openedAtRef = useRef(0);

  const focusOption = (index: number) => {
    setActiveIndex(index);
    // preventScroll: focus-induced scrolling must not trip the scroll-close handler.
    optionRefs.current[index]?.focus({ preventScroll: true });
  };

  const openList = () => {
    if (disabled || !triggerRef.current) return;
    setPosition(computePosition(triggerRef.current));
    setActiveIndex(selectedIndex);
    openedAtRef.current = Date.now();
    setOpen(true);
  };

  const closeList = (returnFocus = false) => {
    setOpen(false);
    setPosition(null);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  };

  const selectOption = (index: number) => {
    const option = options[index];
    if (!option) return;
    onChange(option.value);
    closeList(true);
  };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      optionRefs.current[selectedIndex]?.focus();
    });

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !popupRef.current?.contains(target)
      ) {
        closeList();
      }
    };
    const handleScroll = (event: Event) => {
      if (Date.now() - openedAtRef.current < 350) return;
      if (event.target instanceof Node && popupRef.current?.contains(event.target)) return;
      closeList();
    };
    const handleResize = () => closeList();
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Capture phase: swallow Escape so an enclosing <dialog> does not cancel.
      event.preventDefault();
      event.stopPropagation();
      closeList(true);
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape, true);
    document.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape, true);
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePopupKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeList(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOption(Math.min(options.length - 1, activeIndex + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusOption(Math.max(0, activeIndex - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusOption(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      selectOption(activeIndex);
    } else if (event.key === 'Tab') {
      closeList();
    } else if (event.key.length === 1) {
      const char = event.key.toLowerCase();
      const start = activeIndex + 1;
      for (let offset = 0; offset < options.length; offset += 1) {
        const candidate = (start + offset) % options.length;
        if (options[candidate]?.label.toLowerCase().startsWith(char)) {
          event.preventDefault();
          focusOption(candidate);
          break;
        }
      }
    }
  };

  return (
    <span className={`app-select app-select--${variant}${fullWidth ? ' app-select--full' : ''}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="app-select__trigger"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-activedescendant={open ? `${id ?? ariaLabel}-option-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (open ? closeList(true) : openList())}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            openList();
          }
        }}
      >
        <span className="app-select__label">{selectedLabel}</span>
        <ChevronDown size={14} className="app-select__chevron" aria-hidden="true" />
      </button>

      {open && position && (
        <span
          ref={popupRef}
          className="app-select__popup"
          role="listbox"
          aria-label={ariaLabel}
          style={{ top: position.top, left: position.left, minWidth: position.minWidth }}
          onKeyDown={handlePopupKeyDown}
        >
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(el) => {
                optionRefs.current[index] = el;
              }}
              id={`${id ?? ariaLabel}-option-${index}`}
              type="button"
              role="option"
              aria-selected={index === selectedIndex}
              tabIndex={-1}
              className={`app-select__option${index === activeIndex ? ' app-select__option--active' : ''}${
                index === selectedIndex ? ' app-select__option--selected' : ''
              }`}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => selectOption(index)}
            >
              <span className="app-select__option-label">{option.label}</span>
              {index === selectedIndex && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}
