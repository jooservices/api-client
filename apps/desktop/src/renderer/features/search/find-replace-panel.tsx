import { Dialog, useI18n } from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { FindPreview, FindReplaced, FindSelection, FindSpecView, SearchApi } from './api.js';
import { fieldTitleKey } from './search-model.js';
import {
  emptyForm,
  FIELD_CHOICES,
  groupByElement,
  KIND_CHOICES,
  matchKey,
  selectionOf,
  specOf,
  toggled,
  type FindForm,
} from './find-model.js';

export interface ScopeOption {
  readonly id: string;
  readonly label: string;
}

export interface FindReplacePanelProps {
  readonly api: SearchApi;
  readonly workspaceId: string;
  /** The collections and folders the search can be limited to. */
  readonly scopes: readonly ScopeOption[];
  /** The elements with unsaved edits: they are listed and left alone. */
  readonly unsaved: readonly string[];
  /** Called after a replace or an undo, so that the window shows what is saved now. */
  readonly onChanged: () => void;
  readonly onClose: () => void;
}

interface Preview {
  readonly preview: FindPreview | undefined;
  readonly problem: string;
}

const NOTHING: Preview = { preview: undefined, problem: '' };

/** The matches of the spec, read again whenever the spec, the unsaved elements or `refresh` change. */
function usePreview(
  api: SearchApi,
  workspaceId: string,
  spec: FindSpecView,
  unsaved: readonly string[],
  refresh: number,
): Preview {
  const [state, setState] = useState(NOTHING);
  const key = unsaved.join('\n');
  useEffect(() => {
    if (spec.find === '') return undefined;
    let current = true;
    void api.preview(workspaceId, spec, key === '' ? [] : key.split('\n')).then((result) => {
      if (!current) return;
      setState(result.ok ? { preview: result.value, problem: '' } : { preview: undefined, problem: result.message });
    });
    return () => {
      current = false;
    };
  }, [api, workspaceId, spec, key, refresh]);
  return spec.find === '' ? NOTHING : state;
}

function Checks<T extends string>({
  label,
  choices,
  chosen,
  onToggle,
}: {
  readonly label: string;
  readonly choices: readonly { readonly id: T; readonly label: string }[];
  readonly chosen: readonly T[];
  readonly onToggle: (id: T) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <fieldset>
      <legend>{label}</legend>
      {choices.map((choice) => (
        <label key={choice.id}>
          <input
            type="checkbox"
            checked={chosen.includes(choice.id)}
            onChange={() => {
              onToggle(choice.id);
            }}
          />
          {t(choice.label)}
        </label>
      ))}
    </fieldset>
  );
}

function Options({
  form,
  scopes,
  onChange,
}: {
  readonly form: FindForm;
  readonly scopes: readonly ScopeOption[];
  readonly onChange: (form: FindForm) => void;
}): ReactNode {
  const { t } = useI18n();
  const flag = (key: 'regex' | 'caseSensitive' | 'wholeWord', label: string): ReactNode => (
    <label>
      <input
        type="checkbox"
        checked={form[key]}
        onChange={(event) => {
          onChange({ ...form, [key]: event.target.checked });
        }}
      />
      {label}
    </label>
  );
  return (
    <>
      <div role="group" aria-label={t('findReplace.options')}>
        {flag('regex', t('findReplace.regex'))}
        {flag('caseSensitive', t('findReplace.matchCase'))}
        {flag('wholeWord', t('findReplace.wholeWord'))}
      </div>
      <label>
        {t('findReplace.scope')}
        <select
          aria-label={t('findReplace.scope')}
          value={form.scopeId}
          onChange={(event) => {
            onChange({ ...form, scopeId: event.target.value });
          }}
        >
          <option value="">{t('findReplace.wholeWorkspace')}</option>
          {scopes.map((scope) => (
            <option key={scope.id} value={scope.id}>
              {scope.label}
            </option>
          ))}
        </select>
      </label>
      <Checks
        label={t('findReplace.fieldsLegend')}
        choices={FIELD_CHOICES}
        chosen={form.fields}
        onToggle={(id) => {
          onChange({ ...form, fields: toggled(form.fields, id) });
        }}
      />
      <Checks
        label={t('findReplace.kindsLegend')}
        choices={KIND_CHOICES}
        chosen={form.kinds}
        onToggle={(id) => {
          onChange({ ...form, kinds: toggled(form.kinds, id) });
        }}
      />
    </>
  );
}

function Matches({
  preview,
  unticked,
  onToggle,
}: {
  readonly preview: FindPreview;
  readonly unticked: ReadonlySet<string>;
  readonly onToggle: (key: string) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t('findReplace.preview')}>
      {groupByElement(preview.matches).map((group) => (
        <section key={group.elementId} aria-label={group.name}>
          <h3>{group.name}</h3>
          {group.matches.map((match) => (
            <label key={matchKey(match)} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={!unticked.has(matchKey(match))}
                aria-label={t('findReplace.replaceIn', { name: group.name, field: t(fieldTitleKey(match.field)) })}
                onChange={() => {
                  onToggle(matchKey(match));
                }}
              />
              {t('findReplace.matchLine', { field: t(fieldTitleKey(match.field)), count: String(match.count) })}{' '}
              <del>{match.before}</del> <ins>{match.after}</ins>
            </label>
          ))}
        </section>
      ))}
      {preview.skipped.length === 0 ? null : (
        <p role="note">
          {t('findReplace.skipped', { names: preview.skipped.map((element) => element.name).join(', ') })}
        </p>
      )}
    </div>
  );
}

function Actions({
  preview,
  unticked,
  onReplace,
}: {
  readonly preview: FindPreview;
  readonly unticked: ReadonlySet<string>;
  readonly onReplace: (selection: FindSelection | undefined) => void;
}): ReactNode {
  const { t } = useI18n();
  const selection = selectionOf(preview.matches, unticked);
  return (
    <>
      <button
        type="button"
        disabled={selection.length === 0}
        onClick={() => {
          onReplace(selection);
        }}
      >
        {t('findReplace.replaceSelected')}
      </button>
      <button
        type="button"
        onClick={() => {
          onReplace(undefined);
        }}
      >
        {t('findReplace.replaceAll')}
      </button>
    </>
  );
}

function Done({
  done,
  undone,
  onUndo,
}: {
  readonly done: FindReplaced;
  readonly undone: boolean;
  readonly onUndo: (entryIds: readonly string[]) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <p role="status">
      {undone
        ? t('findReplace.undone')
        : t('findReplace.replaced', { replaced: String(done.replaced), elements: String(done.elements) })}{' '}
      {undone ? null : (
        <button
          type="button"
          onClick={() => {
            onUndo(done.entryIds);
          }}
        >
          {t('findReplace.undo')}
        </button>
      )}
    </p>
  );
}

/** The state of the panel and what its buttons do. */
function usePanel(props: FindReplacePanelProps): {
  readonly form: FindForm;
  readonly setForm: (form: FindForm) => void;
  readonly shown: Preview;
  readonly unticked: ReadonlySet<string>;
  readonly toggleMatch: (key: string) => void;
  readonly done: FindReplaced | undefined;
  readonly undone: boolean;
  readonly problem: string;
  readonly replace: (selection: FindSelection | undefined) => void;
  readonly undo: (entryIds: readonly string[]) => void;
} {
  const { api, workspaceId, unsaved, onChanged } = props;
  const [form, setForm] = useState(emptyForm);
  const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<FindReplaced | undefined>(undefined);
  const [undone, setUndone] = useState(false);
  const [problem, setProblem] = useState('');
  const [refresh, setRefresh] = useState(0);
  const spec = useMemo(() => specOf(form), [form]);
  const shown = usePreview(api, workspaceId, spec, unsaved, refresh);
  const changed = (): void => {
    onChanged();
    setRefresh((count) => count + 1);
  };
  return {
    form,
    setForm: (next) => {
      setForm(next);
      setUnticked(new Set());
      setDone(undefined);
    },
    shown,
    unticked,
    toggleMatch: (key) => {
      setUnticked((current) => new Set(toggled([...current], key)));
    },
    done,
    undone,
    problem,
    replace: (selection) => {
      void api.replace(workspaceId, spec, unsaved, selection).then((result) => {
        setProblem(result.ok ? '' : result.message);
        if (!result.ok) return;
        setDone(result.value);
        setUndone(false);
        changed();
      });
    },
    undo: (entryIds) => {
      void api.undo(entryIds).then((result) => {
        setProblem(result.ok ? '' : result.message);
        if (!result.ok) return;
        setUndone(true);
        changed();
      });
    },
  };
}

/**
 * Find and replace over every request of the workspace: the matches are previewed grouped by element and field, the
 * user unticks the ones to keep, and the replace is one change that Undo takes back. Elements with unsaved edits are
 * listed and left alone.
 */
export function FindReplacePanel(props: FindReplacePanelProps): ReactNode {
  const { t } = useI18n();
  const panel = usePanel(props);
  const { form, shown } = panel;
  const preview = shown.preview;
  return (
    <Dialog title={t('findReplace.title')} onEscape={props.onClose}>
      <input
        aria-label={t('findReplace.find')}
        value={form.find}
        data-autofocus
        onChange={(event) => {
          panel.setForm({ ...form, find: event.target.value });
        }}
      />
      <input
        aria-label={t('findReplace.replaceWith')}
        value={form.replace}
        onChange={(event) => {
          panel.setForm({ ...form, replace: event.target.value });
        }}
      />
      <Options form={form} scopes={props.scopes} onChange={panel.setForm} />
      {shown.problem === '' ? null : <p role="alert">{shown.problem}</p>}
      {panel.problem === '' ? null : <p role="alert">{panel.problem}</p>}
      {preview === undefined ? null : (
        <p role="status">
          {t('findReplace.summary', { total: String(preview.total), elements: String(preview.elements) })}
        </p>
      )}
      {preview === undefined ? null : (
        <Matches preview={preview} unticked={panel.unticked} onToggle={panel.toggleMatch} />
      )}
      {preview === undefined || preview.total === 0 ? null : (
        <Actions preview={preview} unticked={panel.unticked} onReplace={panel.replace} />
      )}
      {panel.done === undefined ? null : <Done done={panel.done} undone={panel.undone} onUndo={panel.undo} />}
      <button type="button" onClick={props.onClose}>
        {t('findReplace.close')}
      </button>
    </Dialog>
  );
}
