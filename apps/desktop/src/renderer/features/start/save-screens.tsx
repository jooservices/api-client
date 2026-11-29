import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { ProfileSummary } from '../profiles/api.js';
import { ProfileList } from '../profiles/profile-list.js';
import type { MoveTarget, Resolution, SaveChoices, SaveOverview, SessionConflict } from './api.js';

/** Which profile receives the guest session. */
export function SaveProfilePicker({
  profiles,
  onChoose,
  onBack,
}: {
  readonly profiles: readonly ProfileSummary[];
  readonly onChoose: (profileId: string) => void;
  readonly onBack: () => void;
}): ReactNode {
  const { t } = useI18n();
  const [selected, setSelected] = useState(profiles.find((profile) => profile.isDefault === true)?.id);
  const choose =
    selected === undefined
      ? undefined
      : (): void => {
          onChoose(selected);
        };
  return (
    <main
      aria-labelledby="save-pick-title"
      style={{ maxWidth: 560, margin: '10vh auto', display: 'grid', gap: 'var(--space-3)' }}
    >
      <h1 id="save-pick-title">{t('saveSession.pickTitle')}</h1>
      {profiles.length === 0 ? <p>{t('saveSession.noProfiles')}</p> : null}
      <ProfileList profiles={profiles} selected={selected} onSelect={setSelected} />
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button type="button" disabled={choose === undefined} onClick={choose}>
          {t('action.continue')}
        </button>
        <button type="button" onClick={onBack}>
          {t('action.back')}
        </button>
      </div>
    </main>
  );
}

const LABELS: readonly (readonly [keyof SaveOverview['summary'], string])[] = [
  ['workspaces', 'workspaces'],
  ['collections', 'collections'],
  ['folders', 'folders'],
  ['requests', 'requests'],
  ['documents', 'documents'],
  ['elements', 'other elements'],
  ['headerPresets', 'header presets'],
];

const CHOICES: readonly (readonly [Resolution, string])[] = [
  ['keep-both', 'Keep both'],
  ['replace', 'Replace'],
  ['skip', 'Skip'],
];

function ResolutionSelect({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: Resolution;
  readonly onChange: (value: Resolution) => void;
}): ReactNode {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value as Resolution);
      }}
    >
      {CHOICES.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  );
}

export interface SaveReviewProps {
  readonly overview: SaveOverview;
  readonly failure: string;
  readonly loadConflicts: (target: MoveTarget) => Promise<readonly SessionConflict[]>;
  readonly onSave: (choices: SaveChoices) => void;
  readonly onBack: () => void;
}

/** What the guest session holds, where it goes (an existing workspace or a new one) and what to do with each clash. */
export function SaveReview({ overview, failure, loadConflicts, onSave, onBack }: SaveReviewProps): ReactNode {
  const { t } = useI18n();
  const [existingId, setExistingId] = useState<string | undefined>(undefined);
  const [fallback, setFallback] = useState<Resolution>('keep-both');
  const [chosen, setChosen] = useState<Readonly<Record<string, Resolution>>>({});
  const [conflicts, setConflicts] = useState<readonly SessionConflict[]>([]);
  const target = targetOf(existingId, overview.newWorkspaceName);
  useEffect(() => {
    let current = true;
    void loadConflicts(targetOf(existingId, overview.newWorkspaceName)).then((found) => {
      if (current) setConflicts(found);
    });
    return () => {
      current = false;
    };
  }, [loadConflicts, existingId, overview.newWorkspaceName]);
  return (
    <main
      aria-labelledby="save-review-title"
      style={{ maxWidth: 640, margin: '6vh auto', display: 'grid', gap: 'var(--space-3)' }}
    >
      <h1 id="save-review-title">{t('saveSession.title')}</h1>
      {failure === '' ? null : <p role="alert">{failure}</p>}
      <ul aria-label={t('saveSession.whatSaved')}>
        {LABELS.map(([key, text]) => (
          <li key={key}>{`${String(overview.summary[key])} ${text}`}</li>
        ))}
      </ul>
      <fieldset>
        <legend>{t('saveSession.whereGo')}</legend>
        <label>
          <input
            type="radio"
            name="target"
            checked={existingId === undefined}
            onChange={() => {
              setExistingId(undefined);
            }}
          />
          {t('saveSession.newWorkspace', { name: overview.newWorkspaceName })}
        </label>
        {overview.workspaces.map((workspace) => (
          <label key={workspace.id}>
            <input
              type="radio"
              name="target"
              checked={existingId === workspace.id}
              onChange={() => {
                setExistingId(workspace.id);
              }}
            />
            {workspace.name}
          </label>
        ))}
      </fieldset>
      {conflicts.length === 0 ? null : (
        <section aria-label={t('tabs.conflictLabel')}>
          <p>
            {conflicts.length === 1
              ? t('saveSession.conflictSingle', { count: conflicts.length })
              : t('saveSession.conflictPlural', { count: conflicts.length })}
          </p>
          <label>
            {t('saveSession.applyAll')}{' '}
            <ResolutionSelect
              label={t('saveSession.applyAll')}
              value={fallback}
              onChange={(value) => {
                setFallback(value);
                setChosen({});
              }}
            />
          </label>
          <ul>
            {conflicts.map((entry) => (
              <li key={entry.id}>
                {`${entry.kind} "${entry.name}" `}
                <ResolutionSelect
                  label={t('saveSession.conflictChoiceFor', { kind: entry.kind, name: entry.name })}
                  value={chosen[entry.id] ?? fallback}
                  onChange={(value) => {
                    setChosen({ ...chosen, [entry.id]: value });
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          onClick={() => {
            onSave({ target, resolutions: chosen, fallback });
          }}
        >
          {t('action.save')}
        </button>
        <button type="button" onClick={onBack}>
          {t('action.cancel')}
        </button>
      </div>
    </main>
  );
}

/** An existing workspace when one is chosen, else a new workspace with the proposed name. */
function targetOf(existingId: string | undefined, newName: string): MoveTarget {
  return existingId === undefined ? { kind: 'new', name: newName } : { kind: 'existing', workspaceId: existingId };
}
