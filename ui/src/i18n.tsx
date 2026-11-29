import {
  EN_CATALOGUE,
  createLocaleFormatters,
  createTranslator,
  type Catalogue,
  type LocaleFormatters,
  type Params,
} from '@api-client/i18n';
import { createContext, useContext, useMemo, type ReactNode } from 'react';

export interface I18nValue extends LocaleFormatters {
  readonly t: (key: string, params?: Params) => string;
}

/** Builds a translator and locale-aware date/time/number formatters for a UI subtree. */
export function createI18nValue(locale?: string, catalogue: Catalogue = EN_CATALOGUE): I18nValue {
  return {
    ...createLocaleFormatters(locale),
    t: createTranslator(catalogue),
  };
}

const DEFAULT_I18N = createI18nValue('en-US');
const I18nContext = createContext<I18nValue>(DEFAULT_I18N);

export interface I18nProviderProps {
  readonly locale?: string | undefined;
  readonly catalogue?: Catalogue | undefined;
  readonly children: ReactNode;
}

/** Supplies translated UI messages and locale-aware date, time and number formatting. */
export function I18nProvider({ locale, catalogue, children }: I18nProviderProps): ReactNode {
  const value = useMemo(() => createI18nValue(locale, catalogue), [locale, catalogue]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** Reads the active UI translator and locale formatters from context. */
export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
