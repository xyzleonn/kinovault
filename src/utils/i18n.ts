import type { AppLanguage } from '../types/media';

export function tx(lang: AppLanguage | undefined, de: string, en: string): string {
  return lang === 'en' ? en : de;
}
