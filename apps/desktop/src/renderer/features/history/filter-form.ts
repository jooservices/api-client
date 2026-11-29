import type { HistoryFilterView } from './api.js';

/** What the filter controls of the history hold; empty strings mean "no filter". */
export interface FilterForm {
  readonly text: string;
  readonly method: string;
  readonly statusClass: string;
  readonly protocol: string;
  /** Local dates (YYYY-MM-DD) as a date input holds them. */
  readonly from: string;
  readonly to: string;
}

export const EMPTY_FILTER: FilterForm = { text: '', method: '', statusClass: '', protocol: '', from: '', to: '' };

export const STATUS_CLASSES = ['1xx', '2xx', '3xx', '4xx', '5xx', 'error'] as const;

const isStatusClass = (value: string): value is (typeof STATUS_CLASSES)[number] =>
  STATUS_CLASSES.some((candidate) => candidate === value);

/** The start of a local day as an ISO instant. */
const startOfDay = (date: string): string => new Date(`${date}T00:00:00`).toISOString();

/** The end of a local day as an ISO instant. */
const endOfDay = (date: string): string => new Date(`${date}T23:59:59.999`).toISOString();

/** The filter the main process understands: only the controls that are filled in. */
export function toFilter(form: FilterForm): HistoryFilterView {
  return {
    ...(form.text === '' ? {} : { text: form.text }),
    ...(form.method === '' ? {} : { method: form.method }),
    ...(isStatusClass(form.statusClass) ? { statusClass: form.statusClass } : {}),
    ...(form.protocol === '' ? {} : { protocol: form.protocol }),
    ...(form.from === '' ? {} : { from: startOfDay(form.from) }),
    ...(form.to === '' ? {} : { to: endOfDay(form.to) }),
  };
}

/** True when any filter control is filled in. */
export const isFiltering = (form: FilterForm): boolean => Object.values(form).some((value) => value !== '');
