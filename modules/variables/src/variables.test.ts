import { describe, expect, it } from 'vitest';
import {
  InvalidVariableError,
  MAX_DEPTH,
  PRECEDENCE,
  ScopeChain,
  Variables,
  isValidVariableName,
  newVariable,
  resolveText,
  resolveTree,
  valueToExport,
  valueToSend,
  type ScopeRef,
  type ScopeVariableStore,
  type Variable,
} from './index.js';

const variable = (name: string, value: string, extra: Partial<Variable> = {}): Variable => ({
  ...newVariable(name, value),
  ...extra,
});

describe('variable', () => {
  it('Given a new variable, when read, then the initial and the current value are equal and it is enabled', () => {
    expect(newVariable('host', 'a.test', 'the host')).toEqual({
      name: 'host',
      initialValue: 'a.test',
      currentValue: 'a.test',
      enabled: true,
      description: 'the host',
      type: 'default',
    });
  });

  it('Given initial and current values that differ, when sending and exporting, then sending uses the current and exports use the initial value', () => {
    const v = variable('token', 'x', { initialValue: 'shared', currentValue: 'mine' });
    expect(valueToSend(v)).toBe('mine');
    expect(valueToExport(v)).toBe('shared');
  });

  it('Given names, when validated, then braces and white space are refused', () => {
    expect(['host', 'a.b-c_1', '$guid'].every(isValidVariableName)).toBe(true);
    expect(['', 'a b', '{{a}}', 'a{', 'a\tb'].some(isValidVariableName)).toBe(false);
  });
});

describe('scope chain', () => {
  it('Given the same name in every scope, when resolved, then Local > Data > Environment > Collection > Global', () => {
    const scopes = Object.fromEntries(PRECEDENCE.map((scope) => [scope, [variable('n', scope)]]));
    const chain = new ScopeChain(scopes);
    expect(chain.find('n')).toMatchObject({ scope: 'local' });
    for (const [index, scope] of PRECEDENCE.entries()) {
      const rest = Object.fromEntries(PRECEDENCE.slice(index).map((s) => [s, [variable('n', s)]]));
      expect(new ScopeChain(rest).find('n')).toMatchObject({ scope, variable: { currentValue: scope } });
    }
  });

  it('Given a disabled variable in a strong scope, when resolved, then it is ignored and a weaker scope answers', () => {
    const chain = new ScopeChain({
      local: [variable('n', 'off', { enabled: false })],
      global: [variable('n', 'on')],
    });
    expect(chain.find('n')).toMatchObject({ scope: 'global' });
  });

  it('Given a repeated name in one scope, when resolved, then the first enabled one wins; an unknown name is not found', () => {
    const chain = new ScopeChain({ collection: [variable('n', 'first'), variable('n', 'second')] });
    expect(chain.find('n')?.variable.currentValue).toBe('first');
    expect(chain.find('missing')).toBeUndefined();
  });
});

describe('resolver', () => {
  const chain = new ScopeChain({
    global: [variable('host', 'api.test'), variable('base', 'https://{{host}}'), variable('empty', '')],
    environment: [variable('token', 'abc')],
  });

  it('Given references with and without spaces, when resolved, then each is replaced', () => {
    expect(resolveText('{{base}}/x?t={{ token }}&e={{empty}}', chain).value).toBe('https://api.test/x?t=abc&e=');
  });

  it('Given a value that holds another reference, when resolved, then it resolves recursively', () => {
    expect(resolveText('{{base}}', chain)).toEqual({
      value: 'https://api.test',
      report: { undefinedNames: [], cycles: [] },
    });
  });

  it('Given an unresolved variable, when resolved, then it stays as written and is reported once', () => {
    const resolved = resolveText('{{nope}} {{nope}} {{host}}', chain);
    expect(resolved.value).toBe('{{nope}} {{nope}} api.test');
    expect(resolved.report.undefinedNames).toEqual(['nope']);
  });

  it('Given an undefined name inside a variable value, when resolved, then it is reported and kept', () => {
    const inner = new ScopeChain({ global: [variable('a', 'x{{b}}')] });
    expect(resolveText('{{a}}', inner)).toEqual({ value: 'x{{b}}', report: { undefinedNames: ['b'], cycles: [] } });
  });

  it('Given variables that refer to each other, when resolved, then the cycle is reported instead of looping', () => {
    const cyclic = new ScopeChain({ global: [variable('a', '{{b}}'), variable('b', '{{a}}'), variable('c', '{{c}}')] });
    expect(resolveText('{{a}}', cyclic)).toEqual({ value: '{{a}}', report: { undefinedNames: [], cycles: ['a'] } });
    expect(resolveText('{{c}}', cyclic).report.cycles).toEqual(['c']);
  });

  it('Given a chain deeper than the limit, when resolved, then it stops and reports the name instead of recursing for ever', () => {
    const names = Array.from({ length: MAX_DEPTH + 3 }, (_, i) => `v${String(i)}`);
    const deep = new ScopeChain({
      global: names.map((name, i) => variable(name, i === names.length - 1 ? 'end' : `{{${String(names[i + 1])}}}`)),
    });
    const resolved = resolveText('{{v0}}', deep);
    expect(resolved.report.cycles).toHaveLength(1);
    expect(resolved.value).toContain('{{');
  });

  it('Given dynamic variables, when resolved, then they are left as written and are not reported', () => {
    expect(resolveText('{{$guid}} {{host}}', chain)).toEqual({
      value: '{{$guid}} api.test',
      report: { undefinedNames: [], cycles: [] },
    });
  });

  it('Given text without references, when resolved, then it comes back unchanged', () => {
    expect(resolveText('plain { text }', chain).value).toBe('plain { text }');
  });
});

describe('resolving a request', () => {
  const chain = new ScopeChain({ global: [variable('h', 'api.test'), variable('p', '/tmp/a.bin')] });

  it('Given {{name}} in the URL, headers, body fields and file paths, when resolved, then every string is substituted', () => {
    const request = {
      requestId: 'r1',
      url: 'https://{{h}}/x',
      headers: [{ name: 'X-{{h}}', value: '{{h}}' }],
      body: { mode: 'binary', path: '{{p}}', parts: [{ key: 'a', value: ['{{h}}', 3, true, null] }] },
      timeoutMs: 5,
      verifyTls: true,
    };
    const resolved = resolveTree(request, chain);
    expect(resolved.value).toEqual({
      requestId: 'r1',
      url: 'https://api.test/x',
      headers: [{ name: 'X-api.test', value: 'api.test' }],
      body: { mode: 'binary', path: '/tmp/a.bin', parts: [{ key: 'a', value: ['api.test', 3, true, null] }] },
      timeoutMs: 5,
      verifyTls: true,
    });
    expect(resolved.report.undefinedNames).toEqual([]);
  });

  it('Given undefined names anywhere in a request, when resolved, then they are all reported and stay literal', () => {
    const resolved = resolveTree(
      { url: '{{a}}', headers: [{ name: 'x', value: '{{b}}{{a}}' }], none: undefined },
      chain,
    );
    expect(resolved.value.url).toBe('{{a}}');
    expect(resolved.report.undefinedNames).toEqual(['a', 'b']);
  });

  it('Given a request with 1,000 references to 1,000 variables, when resolved, then it stays within the 10 ms budget', () => {
    const variables = Array.from({ length: 1000 }, (_, i) => variable(`v${String(i)}`, `value-${String(i)}`));
    const big = new ScopeChain({ environment: variables });
    const text = variables.map((v) => `{{${v.name}}}`).join('&');
    resolveText(text, big);
    const started = performance.now();
    const resolved = resolveText(text, big);
    expect(performance.now() - started).toBeLessThan(10);
    expect(resolved.value.startsWith('value-0&value-1&')).toBe(true);
  });
});

class MemoryStore implements ScopeVariableStore {
  public readonly scopes = new Map<string, Variable[]>();
  public list(scope: ScopeRef): Variable[] {
    return [...(this.scopes.get(JSON.stringify(scope)) ?? [])];
  }
  public save(scope: ScopeRef, variables: readonly Variable[]): void {
    this.scopes.set(JSON.stringify(scope), [...variables]);
  }
}

describe('variables use cases', () => {
  const global: ScopeRef = { kind: 'global', workspaceId: 'w1' };
  const collection: ScopeRef = { kind: 'collection', collectionId: 'c1' };

  it('Given values in the stored scopes and the context, when a request is resolved, then precedence is applied across all of them', () => {
    const store = new MemoryStore();
    store.save(global, [variable('n', 'global')]);
    store.save(collection, [variable('n', 'collection'), variable('only-c', 'c')]);

    const variables = new Variables(store);
    const ids = { workspaceId: 'w1', collectionId: 'c1', environment: [variable('n', 'environment')] };
    expect(variables.resolveText('{{n}}', ids).value).toBe('environment');
    expect(variables.resolveText('{{n}}', { ...ids, data: [variable('n', 'data')] }).value).toBe('data');
    expect(
      variables.resolveText('{{n}}', { ...ids, data: [variable('n', 'data')], local: [variable('n', 'local')] }).value,
    ).toBe('local');
    expect(variables.resolveText('{{n}} {{only-c}}', { workspaceId: 'w1', collectionId: 'c1' }).value).toBe(
      'collection c',
    );
    expect(variables.resolveRequest({ url: '{{n}}' }, { workspaceId: 'w1' }).value).toEqual({ url: 'global' });
  });

  it('Given a secret variable, when a request is resolved with a mask, then the secret gives the mask and the others their values', () => {
    const store = new MemoryStore();
    store.save(global, [variable('token', 'abc123', { type: 'secret' }), variable('host', 'a.test')]);
    const variables = new Variables(store);
    const request = { url: 'https://{{host}}/?t={{token}}' };
    expect(variables.resolveRequestMasked(request, { workspaceId: 'w1' }, '********').value).toEqual({
      url: 'https://a.test/?t=********',
    });
    expect(variables.resolveRequest(request, { workspaceId: 'w1' }).value).toEqual({ url: 'https://a.test/?t=abc123' });
  });

  it('Given a context without ids, when resolved, then the stored scopes are empty', () => {
    expect(new Variables(new MemoryStore()).resolveText('{{n}}', {}).report.undefinedNames).toEqual(['n']);
  });

  it('Given texts, when asked which names are undefined, then each name is listed once in order of appearance', () => {
    const store = new MemoryStore();
    store.save(global, [variable('known', 'x')]);
    const variables = new Variables(store);
    expect(variables.undefinedIn(['{{b}} {{known}}', '{{a}}{{b}}', 'plain'], { workspaceId: 'w1' })).toEqual([
      'b',
      'a',
    ]);
  });

  it('Given a valid name, when a variable is created, then it is stored in the scope with equal initial and current values', () => {
    const store = new MemoryStore();
    const variables = new Variables(store);
    const created = variables.create(collection, 'token', 'abc', 'the token');
    expect(created).toMatchObject({
      name: 'token',
      initialValue: 'abc',
      currentValue: 'abc',
      description: 'the token',
    });
    expect(variables.list(collection)).toEqual([created]);
    expect(variables.list(global)).toEqual([]);
  });

  it('Given an invalid or an existing name, when a variable is created, then it is refused with the reason', () => {
    const variables = new Variables(new MemoryStore());
    variables.create(global, 'a', '1');
    const refusal = (name: string): string | undefined => {
      try {
        variables.create(global, name, '2');
      } catch (error) {
        if (error instanceof InvalidVariableError) return error.problem;
      }
      return undefined;
    };
    expect(refusal('has space')).toBe('NAME_INVALID');
    expect(refusal('a')).toBe('NAME_TAKEN');
    expect(variables.list(global)).toHaveLength(1);
  });
});
