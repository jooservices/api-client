import { useEffect, useMemo, useState } from 'react';
import type { Comparison, HistoryApi, HistoryEntryView } from './api.js';
import { EMPTY_FILTER, toFilter, type FilterForm } from './filter-form.js';

const PAGE = 100;

export interface HistoryState {
  readonly form: FilterForm;
  readonly entries: readonly HistoryEntryView[];
  readonly hasMore: boolean;
  readonly selected: ReadonlySet<string>;
  readonly comparison: Comparison | undefined;
  readonly confirmingClear: boolean;
}

export interface HistoryActions {
  readonly setForm: (form: FilterForm) => void;
  readonly more: () => void;
  readonly toggle: (id: string) => void;
  readonly removeOne: (id: string) => void;
  readonly removeSelected: () => void;
  readonly askClear: (asking: boolean) => void;
  readonly clear: () => void;
  readonly compare: () => void;
  readonly closeComparison: () => void;
}

/** The list of a workspace with its filters, selection, paging, deletion and comparison. */
export function useHistory(
  api: HistoryApi,
  workspaceId: string,
  refreshKey: number,
): readonly [HistoryState, HistoryActions] {
  const [form, setFormState] = useState<FilterForm>(EMPTY_FILTER);
  const [entries, setEntries] = useState<readonly HistoryEntryView[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [comparison, setComparison] = useState<Comparison | undefined>(undefined);
  const [confirmingClear, askClear] = useState(false);
  const [version, setVersion] = useState(0);
  const filter = useMemo(() => toFilter(form), [form]);
  useEffect(() => {
    let current = true;
    void api.list(workspaceId, filter, 0).then((loaded) => {
      if (!current) return;
      setEntries(loaded);
      setPage(0);
      setHasMore(loaded.length === PAGE);
      setSelected((now) => new Set([...now].filter((id) => loaded.some((entry) => entry.id === id))));
    });
    return () => {
      current = false;
    };
  }, [api, workspaceId, filter, refreshKey, version]);
  const reload = (): void => {
    setVersion((now) => now + 1);
  };
  const remove = (ids: readonly string[]): void => {
    void api.remove(ids).then(reload);
  };
  return [
    { form, entries, hasMore, selected, comparison, confirmingClear },
    {
      setForm: setFormState,
      more: () => {
        void api.list(workspaceId, filter, page + 1).then((loaded) => {
          setEntries((now) => [...now, ...loaded]);
          setPage(page + 1);
          setHasMore(loaded.length === PAGE);
        });
      },
      toggle: (id) => {
        setSelected((now) => {
          const next = new Set(now);
          if (!next.delete(id)) next.add(id);
          return next;
        });
      },
      removeOne: (id) => {
        remove([id]);
      },
      removeSelected: () => {
        remove([...selected]);
      },
      clear: () => {
        askClear(false);
        void api.clear(workspaceId).then(reload);
      },
      askClear,
      compare: () => {
        const [left, right] = [...selected];
        // The Compare button is enabled only when exactly two entries are selected.
        void api.compare(String(left), String(right)).then(setComparison);
      },
      closeComparison: () => {
        setComparison(undefined);
      },
    },
  ];
}
