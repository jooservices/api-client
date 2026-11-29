import { useEffect, useState, type ReactNode } from 'react';
import type { VariablesApi, Where } from './api.js';

/** How long the request has to stay unchanged before it is checked again. */
const CHECK_DELAY_MS = 300;

export interface UndefinedVariablesProps {
  readonly api: VariablesApi;
  readonly where: Where;
  /** The strings of the request that may hold `{{names}}`. */
  readonly texts: readonly string[];
  /** Changes when a variable was created, so the check runs again. */
  readonly refreshKey: number;
  readonly onCreate: (name: string) => void;
}

/** A notice under the URL bar for every `{{name}}` that no scope defines; the request is still sent as written. */
export function UndefinedVariables({ api, where, texts, refreshKey, onCreate }: UndefinedVariablesProps): ReactNode {
  const [names, setNames] = useState<readonly string[]>([]);
  const key = JSON.stringify(texts);
  const { workspaceId, elementId } = where;
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      void api.undefinedIn({ workspaceId, elementId }, JSON.parse(key) as string[]).then((found) => {
        if (current) setNames(found);
      });
    }, CHECK_DELAY_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [api, workspaceId, elementId, key, refreshKey]);
  if (names.length === 0) return null;
  return (
    <section aria-label="Undefined variables" role="status">
      {names.map((name) => (
        <p key={name}>
          <span>{`{{${name}}} has no value and is sent as written.`}</span>{' '}
          <button
            type="button"
            aria-label={`Create variable ${name}`}
            onClick={() => {
              onCreate(name);
            }}
          >
            Create
          </button>
        </p>
      ))}
    </section>
  );
}
