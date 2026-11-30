import { CommandResults, Dialog, matchCommands, moveSelection, useI18n, type PaletteCommand } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { SearchApi, SearchGroup, SearchHit, SearchScope } from './api.js';
import { commandText, fieldTitleKey, flattenHits, groupsOf, groupTitleKey } from './search-model.js';

export interface SearchBoxProps {
  readonly api: SearchApi;
  readonly workspaceId: string;
  /** The commands the box lists after a greater-than sign. */
  readonly commands: readonly PaletteCommand[];
  readonly onOpen: (hit: SearchHit) => void;
  readonly onClose: () => void;
}

const NO_GROUPS: readonly SearchGroup[] = [];

function Hit({
  hit,
  selected,
  onChoose,
}: {
  readonly hit: SearchHit;
  readonly selected: boolean;
  readonly onChoose: (hit: SearchHit) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => {
        onChoose(hit);
      }}
    >
      <strong>
        {hit.method === undefined ? '' : `${hit.method} `}
        {hit.name}
      </strong>
      {hit.path.length === 0 ? null : (
        <>
          {' '}
          <span>{hit.path.join(' / ')}</span>
        </>
      )}
      {hit.field === 'name' ? null : (
        <>
          {' '}
          <em>
            {t(fieldTitleKey(hit.field))}: {hit.snippet}
          </em>
        </>
      )}
    </button>
  );
}

function Results({
  groups,
  selectedId,
  onChoose,
}: {
  readonly groups: readonly SearchGroup[];
  readonly selectedId: string | undefined;
  readonly onChoose: (hit: SearchHit) => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <div>
      {groups.map((group) => (
        <div key={group.kind} role="group" aria-label={t(groupTitleKey(group.kind))}>
          <h3>{t(groupTitleKey(group.kind))}</h3>
          <div role="listbox" aria-label={t(groupTitleKey(group.kind))}>
            {group.hits.map((hit) => (
              <Hit key={`${hit.id}:${hit.field}`} hit={hit} selected={hit.id === selectedId} onChoose={onChoose} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ScopeToggles({
  scope,
  onChange,
}: {
  readonly scope: SearchScope;
  readonly onChange: (scope: SearchScope) => void;
}): ReactNode {
  const { t } = useI18n();
  const toggle = (key: keyof SearchScope, label: string): ReactNode => (
    <label>
      <input
        type="checkbox"
        checked={scope[key]}
        onChange={(event) => {
          onChange({ ...scope, [key]: event.target.checked });
        }}
      />
      {label}
    </label>
  );
  return (
    <div role="group" aria-label={t('search.scope')}>
      {toggle('bodies', t('search.bodies'))}
      {toggle('headers', t('search.headers'))}
      {toggle('scripts', t('search.scripts'))}
    </div>
  );
}

/** The results of a text: queried while it is typed, and read again when the scope changes. */
function useResults(
  api: SearchApi,
  workspaceId: string,
  text: string,
  scope: SearchScope,
  searching: boolean,
): readonly SearchGroup[] {
  const [groups, setGroups] = useState(NO_GROUPS);
  const { bodies, headers, scripts } = scope;
  useEffect(() => {
    if (!searching) return undefined;
    let current = true;
    void api.query(workspaceId, text, { bodies, headers, scripts }).then((answer) => {
      if (current) setGroups(groupsOf(answer));
    });
    return () => {
      current = false;
    };
  }, [api, workspaceId, text, bodies, headers, scripts, searching]);
  return searching ? groups : NO_GROUPS;
}

/**
 * The search box (Ctrl or Cmd and K): results grouped by kind of element, arrows to move, Enter to open. A text that
 * starts with a greater-than sign lists the commands instead.
 */
export function SearchBox({ api, workspaceId, commands, onOpen, onClose }: SearchBoxProps): ReactNode {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const [scope, setScope] = useState<SearchScope>({ bodies: false, headers: false, scripts: false });
  const [selected, setSelected] = useState(0);
  const typedCommand = commandText(text);
  const searching = typedCommand === undefined && text.trim() !== '';
  const groups = useResults(api, workspaceId, text, scope, searching);
  const hits = flattenHits(groups);
  const found = typedCommand === undefined ? [] : matchCommands(commands, typedCommand);
  const length = typedCommand === undefined ? hits.length : found.length;
  const open = (hit: SearchHit | undefined): void => {
    if (hit === undefined) return;
    onClose();
    onOpen(hit);
  };
  const run = (command: PaletteCommand | undefined): void => {
    if (command === undefined) return;
    onClose();
    command.run();
  };
  return (
    <Dialog title={t('search.title')} onEscape={onClose}>
      <input
        type="search"
        aria-label={t('search.input')}
        placeholder={t('search.placeholder')}
        value={text}
        data-autofocus
        onChange={(event) => {
          setText(event.target.value);
          setSelected(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setSelected(moveSelection(selected, event.key, length));
          } else if (event.key === 'Enter') {
            if (typedCommand === undefined) open(hits[selected]);
            else run(found[selected]);
          }
        }}
      />
      {typedCommand === undefined ? (
        <>
          <ScopeToggles scope={scope} onChange={setScope} />
          <Results groups={groups} selectedId={hits[selected]?.id} onChoose={open} />
          {searching && hits.length === 0 ? <p role="status">{t('search.empty')}</p> : null}
        </>
      ) : (
        <CommandResults commands={found} selected={selected} onChoose={run} />
      )}
    </Dialog>
  );
}
