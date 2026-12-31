import { locales } from '../../i18n/config.mjs';

export const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const catalog = (import.meta.env.DOCS_STORYBOOK_URL || base + 'storybook/').replace(/\/?$/, '/');
export const urls = { root: base, 'zh-cn': base + 'zh-cn/' };

export function home(chinese: boolean) {
  const locale = chinese ? 'zh-cn' : 'root';
  const other = chinese ? 'root' : 'zh-cn';
  const local = urls[locale];
  return {
    t: (en: string, zh: string) => (chinese ? zh : en),
    lang: locales[locale].lang,
    local,
    docs: local + 'docs/',
    otherDocs: urls[other] + 'docs/',
  };
}
