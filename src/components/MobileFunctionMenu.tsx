import { useEffect, useRef, type RefObject } from 'react';
import {
  ArrowDownCircle,
  Calendar,
  Languages,
  Moon,
  Settings,
  Sparkles,
  User,
  X,
  RefreshCw,
} from 'lucide-react';
import type { AppLanguage } from '../types/media';
import { tx } from '../utils/i18n';

export type MobileFunctionMenuAction =
  | 'calendar'
  | 'account'
  | 'settings'
  | 'sync'
  | 'language'
  | 'seasonal-theme'
  | 'update';

interface MobileFunctionMenuProps {
  isOpen: boolean;
  language: AppLanguage;
  hasUpdate: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  onAction: (action: MobileFunctionMenuAction) => void;
  onClose: () => void;
}

export function MobileFunctionMenu({
  isOpen,
  language,
  hasUpdate,
  triggerRef,
  onAction,
  onClose,
}: MobileFunctionMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = 'mobile-function-menu-title';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => {
        dialog.querySelector<HTMLButtonElement>('.mobile-function-menu__close')?.focus();
      });
    } else if (!isOpen && dialog.open) {
      dialog.close();
      triggerRef.current?.focus();
    }
  }, [isOpen, triggerRef]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const dialog = dialogRef.current;
      if (dialog && event.target instanceof Node && !dialog.contains(event.target)) {
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isOpen, onClose]);

  const handleAction = (action: MobileFunctionMenuAction) => {
    onAction(action);
  };

  return (
    <dialog
      ref={dialogRef}
      id="mobile-function-menu"
      className="mobile-function-menu-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="mobile-function-menu__header">
        <h2 id={titleId} className="dialog-title">
          {tx(language, 'Funktionen', 'Functions')}
        </h2>
        <button
          type="button"
          className="btn btn--icon mobile-function-menu__close"
          onClick={onClose}
          aria-label={tx(language, 'Menü schließen', 'Close menu')}
        >
          <X size={20} />
        </button>
      </div>
      <div className="mobile-function-menu__body">
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('calendar')}>
          <Calendar size={20} />
          <span>{tx(language, 'Kalender öffnen', 'Open calendar')}</span>
        </button>
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('account')}>
          <User size={20} />
          <span>{tx(language, 'Account öffnen', 'Open account')}</span>
        </button>
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('settings')}>
          <Settings size={20} />
          <span>{tx(language, 'Einstellungen öffnen', 'Open settings')}</span>
        </button>
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('sync')}>
          <RefreshCw size={20} />
          <span>{tx(language, 'Letterboxd-/AniList-Sync öffnen', 'Open Letterboxd/AniList sync')}</span>
        </button>
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('language')}>
          <Languages size={20} />
          <span>{tx(language, 'Sprache wechseln', 'Switch language')}</span>
          <span className="mobile-function-menu__value">{language === 'en' ? 'EN' : 'DE'}</span>
        </button>
        <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('seasonal-theme')}>
          {language === 'en' ? <Moon size={20} /> : <Sparkles size={20} />}
          <span>{tx(language, 'Saisonales Theme umschalten', 'Toggle seasonal theme')}</span>
        </button>
        {hasUpdate && (
          <button type="button" className="mobile-function-menu__item" onClick={() => handleAction('update')}>
            <ArrowDownCircle size={20} />
            <span>{tx(language, 'Update / Changelog öffnen', 'Open update / changelog')}</span>
          </button>
        )}
      </div>
    </dialog>
  );
}
