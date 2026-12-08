import { describe, expect, it } from 'vitest';
import {
  ScopeChain,
  UnknownVariableError,
  Variables,
  describeName,
  newVariable,
  overviewOf,
  referencesIn,
  updateCurrentValue,
  withCurrentValue,
  withoutReference,
  type ScopeRef,
  type ScopeVariableStore,
  type Variable,
} from './index.js';

const variable = (name: string, value: string, extra: Partial<Variable> = {}): Variable => ({
  ...newVariable(name, value),
  ...extra,
});

function memoryStore(): ScopeVariableStore {
  const held = new Map<string, readonly Variable[]>();
  const key = (scope: ScopeRef): string =>
    scope.kind === 'global' ? `g:${scope.workspaceId}` : `c:${scope.collectionId}`;
  return {
    list: (scope) => [...(held.get(key(scope)) ?? [])],
    save: (scope, variables) => {
      held.set(key(scope), variables);
    },
  };
}

describe('references in texts', () => {
  it('Given texts with repeated, spaced and dynamic references, when listed, then each name appears once in order of first use', () => {
    expect(referencesIn(['{{host}}/a/{{ id }}', '{{host}} {{$guid}}', 'plain'])).toEqual(['host', 'id', '$guid']);
  });

  it('Given no references, when listed, then the list is empty', () => {
    expect(referencesIn(['', 'no braces', '{{}}'])).toEqual([]);
  });
});

describe('removing a reference', () => {
  it('Given a URL with a name used twice, spaced and with other names, when it is removed, then only that name goes', () => {
    expect(withoutReference('https://{{host}}/{{ host }}/{{id}}?q={{$guid}}', 'host')).toBe(
      'https:////{{id}}?q={{$guid}}',
    );
  });

  it('Given a text without the name, when it is removed, then the text is unchanged', () => {
    expect(withoutReference('https://x.test/{{id}}', 'other')).toBe('https://x.test/{{id}}');
  });
});

describe('what a name stands for', () => {
  const chain = new ScopeChain({
    global: [variable('empty', ''), variable('host', 'a.test'), variable('key', 'hidden', { type: 'secret' })],
    environment: [variable('host', 'b.test')],
  });

  it('Given a name with a value, when described, then it is resolved with the strongest scope and its value', () => {
    expect(describeName('host', chain)).toEqual({
      name: 'host',
      scope: 'environment',
      state: 'resolved',
      value: 'b.test',
      secret: false,
    });
  });

  it('Given a name defined without a value, when described, then it is empty', () => {
    expect(describeName('empty', chain)).toMatchObject({ scope: 'global', state: 'empty', value: '' });
  });

  it('Given a name no scope defines, when described, then it is undefined', () => {
    expect(describeName('missing', chain)).toEqual({
      name: 'missing',
      scope: undefined,
      state: 'undefined',
      value: '',
      secret: false,
    });
  });

  it('Given a secret, when described, then its value is not carried', () => {
    expect(describeName('key', chain)).toMatchObject({ state: 'resolved', value: '', secret: true });
  });

  it('Given a dynamic name, when described, then it is resolved with the dynamic scope and no stored value', () => {
    expect(describeName('$guid', chain)).toEqual({
      name: '$guid',
      scope: 'dynamic',
      state: 'resolved',
      value: '',
      secret: false,
    });
  });
});

describe('effective variables of a chain', () => {
  it('Given a name in two scopes and a disabled one, when listed, then each enabled name appears once with its winning scope', () => {
    const chain = new ScopeChain({
      global: [variable('a', 'g'), variable('b', 'g'), variable('off', 'g', { enabled: false })],
      collection: [variable('a', 'c')],
    });
    expect(chain.effective().map((found) => [found.variable.name, found.scope, found.variable.currentValue])).toEqual([
      ['a', 'collection', 'c'],
      ['b', 'global', 'g'],
    ]);
  });
});

describe('overview of the variables of a request', () => {
  it('Given stored and carried scopes, when summarised, then non-empty scopes come in order of precedence and every name has one winning value', () => {
    const variables = new Variables(memoryStore());
    variables.create({ kind: 'global', workspaceId: 'w' }, 'host', 'global.test');
    variables.create({ kind: 'collection', collectionId: 'c' }, 'host', 'collection.test');
    variables.create({ kind: 'collection', collectionId: 'c' }, 'id', '7');
    const overview = overviewOf(variables, {
      workspaceId: 'w',
      collectionId: 'c',
      environment: [variable('token', 't')],
    });
    expect(overview.scopes.map((listing) => listing.scope)).toEqual(['environment', 'collection', 'global']);
    expect(overview.effective.map((info) => [info.name, info.scope, info.value])).toEqual([
      ['token', 'environment', 't'],
      ['host', 'collection', 'collection.test'],
      ['id', 'collection', '7'],
    ]);
  });

  it('Given a request without a workspace or collection, when summarised, then nothing is listed', () => {
    expect(overviewOf(new Variables(memoryStore()), {})).toEqual({ effective: [], scopes: [] });
  });
});

describe('changing a current value', () => {
  it('Given a variable, when its current value changes, then the initial value is kept', () => {
    const changed = withCurrentValue([variable('a', 'one')], 'a', 'two');
    expect(changed).toEqual([{ ...variable('a', 'one'), currentValue: 'two' }]);
  });

  it('Given a disabled variable and an enabled one with the same name, when the value changes, then the enabled one changes', () => {
    const disabled = variable('a', 'x', { enabled: false });
    const changed = withCurrentValue([disabled, variable('a', 'y')], 'a', 'z');
    expect(changed).toEqual([disabled, { ...variable('a', 'y'), currentValue: 'z' }]);
  });

  it('Given an unknown or disabled variable, when its value changes, then nothing is returned', () => {
    expect(withCurrentValue([variable('a', 'x', { enabled: false })], 'a', 'y')).toBeUndefined();
    expect(withCurrentValue([], 'a', 'y')).toBeUndefined();
  });

  it('Given a stored scope, when a value is updated, then the scope holds it; an unknown name is refused', () => {
    const variables = new Variables(memoryStore());
    const scope: ScopeRef = { kind: 'global', workspaceId: 'w' };
    variables.create(scope, 'token', 'initial');
    updateCurrentValue(variables, scope, 'token', 'changed');
    expect(variables.list(scope)).toEqual([{ ...variable('token', 'initial'), currentValue: 'changed' }]);
    expect(() => updateCurrentValue(variables, scope, 'nope', 'x')).toThrow(UnknownVariableError);
  });
});
