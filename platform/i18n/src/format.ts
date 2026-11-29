export type DateInput = Date | number | string;

export interface LocaleFormatters {
  readonly locale: string | undefined;
  readonly formatDate: (value: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  readonly formatTime: (value: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  readonly formatDateTime: (value: DateInput, options?: Intl.DateTimeFormatOptions) => string;
  readonly formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}

function parseDate(value: DateInput): Date | undefined {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function formatWithIntl(
  value: DateInput,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions | undefined,
  fallbackOptions: Intl.DateTimeFormatOptions,
): string {
  const date = parseDate(value);
  if (date === undefined) return String(value);
  return new Intl.DateTimeFormat(locale, options ?? fallbackOptions).format(date);
}

const DATE_DEFAULTS: Intl.DateTimeFormatOptions = { dateStyle: 'medium' };
const TIME_DEFAULTS: Intl.DateTimeFormatOptions = { timeStyle: 'short' };
const DATE_TIME_DEFAULTS: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' };

/** Formats a calendar date according to the selected locale (defaulting to the host locale). */
export function formatDate(value: DateInput, locale?: string, options?: Intl.DateTimeFormatOptions): string {
  return formatWithIntl(value, locale, options, DATE_DEFAULTS);
}

/** Formats a time of day according to the selected locale (defaulting to the host locale). */
export function formatTime(value: DateInput, locale?: string, options?: Intl.DateTimeFormatOptions): string {
  return formatWithIntl(value, locale, options, TIME_DEFAULTS);
}

/** Formats a date and time according to the selected locale (defaulting to the host locale). */
export function formatDateTime(value: DateInput, locale?: string, options?: Intl.DateTimeFormatOptions): string {
  return formatWithIntl(value, locale, options, DATE_TIME_DEFAULTS);
}

/** Formats a UI number according to the selected locale; never use this for HTTP request payloads. */
export function formatNumber(value: number, locale?: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value);
}

/** Binds date, time, date-time and number formatters to one UI locale. */
export function createLocaleFormatters(locale?: string): LocaleFormatters {
  return {
    locale,
    formatDate: (value, options) => formatDate(value, locale, options),
    formatTime: (value, options) => formatTime(value, locale, options),
    formatDateTime: (value, options) => formatDateTime(value, locale, options),
    formatNumber: (value, options) => formatNumber(value, locale, options),
  };
}
