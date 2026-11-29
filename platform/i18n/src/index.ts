export type Catalogue = Readonly<Record<string, string>>;
export type Params = Readonly<Record<string, string | number>>;

/** Returns `t(key, params)`; `{name}` placeholders are replaced and a missing key returns the key itself. */
export function createTranslator(catalogue: Catalogue): (key: string, params?: Params) => string {
  return (key, params = {}) => {
    const template = catalogue[key] ?? key;
    return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
  };
}

const USAGE = /\bt\(\s*['"]([\w.-]+)['"]/g;

/** Message keys used as `t('key')` in the given source texts that the catalogue does not define. */
export function missingKeys(sources: readonly string[], catalogue: Catalogue): string[] {
  const used = sources.flatMap((source) => [...source.matchAll(USAGE)].map((m) => String(m[1])));
  return [...new Set(used)].filter((key) => !(key in catalogue)).sort();
}

export { EN_CATALOGUE } from './en.js';
export {
  createLocaleFormatters,
  formatDate,
  formatDateTime,
  formatNumber,
  formatTime,
  type DateInput,
  type LocaleFormatters,
} from './format.js';
