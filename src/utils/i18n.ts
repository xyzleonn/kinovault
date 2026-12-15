import type { AppLanguage } from '../types/media';

let uiLanguage: AppLanguage = 'de';

/** Von App beim Rendern gesetzt. */
export function setUiLanguage(lang: AppLanguage): void {
  uiLanguage = lang;
}

export function getUiLanguage(): AppLanguage {
  return uiLanguage;
}

/**
 * Text in der aktuellen UI-Sprache, für Stellen ohne `settings`. Nur zur Render- bzw.
 * Aufrufzeit verwenden, nie auf Modulebene.
 */
export function tr(de: string, en: string): string {
  return tx(uiLanguage, de, en);
}

export function tx(lang: AppLanguage | undefined, de: string, en: string): string {
  return lang === 'en' ? en : de;
}
