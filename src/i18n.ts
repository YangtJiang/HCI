/**
 * Build-time language. The Chinese site is a separate build (`vite build --mode zh`, which reads
 * `.env.zh`), so there is no runtime language state: UI text just picks one of two strings.
 * Tests and the default build are English.
 */
export type Lang = 'en' | 'zh';

export const LANG: Lang = import.meta.env?.VITE_LANG === 'zh' ? 'zh' : 'en';
export const isZh = LANG === 'zh';

/** Choose the English or Chinese variant. */
export function pick<T>(en: T, zh: T): T {
  return isZh ? zh : en;
}

/** Whether the setup screen links to the other language's build. Off while only English is published. */
export const SHOW_LANGUAGE_LINK = false;

/** Link to the other language's build (the Chinese site lives in `zh/` next to the English one). */
export const OTHER_LANGUAGE = pick({ href: './zh/', label: '中文版' }, { href: '../', label: 'English' });
