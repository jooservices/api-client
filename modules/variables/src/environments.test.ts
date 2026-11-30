import { describe, expect, it } from 'vitest';
import {
  ENVIRONMENT_COLORS,
  Environments,
  InvalidEnvironmentError,
  InvalidVariableError,
  MAX_ENVIRONMENT_NAME,
  Variables,
  copyName,
  isValidEnvironmentName,
  newVariable,
  persistAll,
  problemOf,
  resetAll,
  type Environment,
  type EnvironmentStore,
  type Pin,
  type ScopeRef,
  type ScopeVariableStore,
  type Variable,
} from './index.js';

class MemoryEnvironments implements EnvironmentStore {
  public readonly byId = new Map<string, Environment>();
  public readonly pins = new Map<string, Pin>();

  public list(workspaceId: string): Environment[] {
    return [...this.byId.values()].filter((environment) => environment.workspaceId === workspaceId);
  }

  public get(id: string): Environment | undefined {
    return this.byId.get(id);
  }

  public save(environment: Environment): void {
    this.byId.set(environment.id, environment);
  }

  public remove(id: string): void {
    this.byId.delete(id);
    for (const [collectionId, pin] of this.pins) if (pin.environmentId === id) this.pins.delete(collectionId);
  }

  public pinOf(collectionId: string): Pin | undefined {
    return this.pins.get(collectionId);
  }

  public setPin(collectionId: string, pin: Pin | undefined): void {
    if (pin === undefined) this.pins.delete(collectionId);
    else this.pins.set(collectionId, pin);
  }
}

function rig(): { environments: Environments; store: MemoryEnvironments } {
  let n = 0;
  const store = new MemoryEnvironments();
  return { environments: new Environments({ store, newId: () => `e${String((n += 1))}` }), store };
}

const problem = (action: () => unknown): string | undefined => {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidEnvironmentError) return error.problem;
    throw error;
  }
  return undefined;
};

const withValues = (name: string, initial: string, current: string): Variable => ({
  ...newVariable(name, initial),
  currentValue: current,
});

describe('environment names', () => {
  it('Given names, when validated, then empty and too long names are refused and spaces around do not count', () => {
    expect(isValidEnvironmentName('  Staging ')).toBe(true);
    expect(isValidEnvironmentName('   ')).toBe(false);
    expect(isValidEnvironmentName('x'.repeat(MAX_ENVIRONMENT_NAME + 1))).toBe(false);
    expect(isValidEnvironmentName('x'.repeat(MAX_ENVIRONMENT_NAME))).toBe(true);
  });

  it('Given a name and the taken ones, when a copy is named, then the first free "copy" name is used', () => {
    expect(copyName('Staging', new Set())).toBe('Staging copy');
    expect(copyName('Staging', new Set(['staging copy']))).toBe('Staging copy 2');
    expect(copyName('Staging', new Set(['staging copy', 'staging copy 2']))).toBe('Staging copy 3');
  });
});

describe('persist all and reset all', () => {
  it('Given variables whose current value differs, when persisted, then the initial value takes the current value', () => {
    const [a, b] = persistAll([withValues('a', 'x', 'y'), withValues('b', 'p', 'p')]);
    expect(a).toMatchObject({ initialValue: 'y', currentValue: 'y' });
    expect(b).toMatchObject({ initialValue: 'p', currentValue: 'p' });
  });

  it('Given variables whose current value differs, when reset, then the current value goes back to the initial value', () => {
    const [a] = resetAll([withValues('a', 'x', 'y')]);
    expect(a).toMatchObject({ initialValue: 'x', currentValue: 'x' });
  });

  it('Given a table, when checked, then a bad name and a repeated name are the problems found', () => {
    expect(problemOf([newVariable('a', '1'), newVariable('b', '2')])).toBeUndefined();
    expect(problemOf([newVariable('a b', '1')])).toBe('NAME_INVALID');
    expect(problemOf([newVariable('a', '1'), newVariable('a', '2')])).toBe('NAME_TAKEN');
  });
});

describe('environments', () => {
  it('Given a new environment, when listed, then it has the trimmed name, the colour and no variables', () => {
    const { environments } = rig();
    const created = environments.create('w1', '  Staging ', 'green');
    expect(created).toEqual({
      id: 'e1',
      workspaceId: 'w1',
      name: 'Staging',
      color: 'green',
      protected: false,
      variables: [],
    });
    expect(environments.list('w1')).toEqual([created]);
    expect(environments.list('w2')).toEqual([]);
    expect(environments.get('e1')).toEqual(created);
    expect(environments.create('w1', 'Plain').color).toBe('none');
  });

  it('Given a bad or taken name, when creating or renaming, then it is refused; the same name in another workspace or letter case of itself is fine', () => {
    const { environments } = rig();
    environments.create('w1', 'Staging');
    const other = environments.create('w1', 'Prod');
    expect(problem(() => environments.create('w1', ' '))).toBe('NAME_INVALID');
    expect(problem(() => environments.create('w1', 'staging'))).toBe('NAME_TAKEN');
    expect(problem(() => environments.rename(other.id, 'STAGING'))).toBe('NAME_TAKEN');
    expect(environments.create('w2', 'Staging').workspaceId).toBe('w2');
    expect(environments.rename(other.id, 'PROD').name).toBe('PROD');
  });

  it('Given an environment, when renamed and recoloured, then the change is stored; an unknown colour or id is refused', () => {
    const { environments } = rig();
    const created = environments.create('w1', 'A');
    expect(environments.rename(created.id, 'B').name).toBe('B');
    expect(environments.setColor(created.id, 'red').color).toBe('red');
    expect(ENVIRONMENT_COLORS).toContain('red');
    expect(problem(() => environments.setColor(created.id, 'teal'))).toBe('COLOR_INVALID');
    expect(problem(() => environments.rename('nope', 'X'))).toBe('NOT_FOUND');
  });

  it('Given an environment, when it is marked protected and unmarked, then the flag is stored; a copy keeps it; an unknown id is refused', () => {
    const { environments } = rig();
    const created = environments.create('w1', 'Prod');
    expect(created.protected).toBe(false);
    expect(environments.setProtected(created.id, true).protected).toBe(true);
    expect(environments.get(created.id)?.protected).toBe(true);
    expect(environments.duplicate(created.id).protected).toBe(true);
    expect(environments.setProtected(created.id, false).protected).toBe(false);
    expect(problem(() => environments.setProtected('nope', true))).toBe('NOT_FOUND');
  });

  it('Given an environment with variables, when duplicated, then the copy has the same colour and variables and a free name', () => {
    const { environments } = rig();
    const created = environments.create('w1', 'Staging', 'blue');
    environments.saveVariables(created.id, [newVariable('host', 'a.test')]);
    const copy = environments.duplicate(created.id);
    expect(copy).toMatchObject({ name: 'Staging copy', color: 'blue', variables: [{ name: 'host' }] });
    expect(copy.id).not.toBe(created.id);
    expect(environments.duplicate(created.id).name).toBe('Staging copy 2');
  });

  it('Given an environment that is pinned, when it is deleted, then it and its pins are gone; an unknown id is refused', () => {
    const { environments, store } = rig();
    const created = environments.create('w1', 'A');
    environments.pin('c1', created.id);
    expect(environments.remove(created.id)).toEqual(created);
    expect(environments.get(created.id)).toBeUndefined();
    expect(store.pins.size).toBe(0);
    expect(problem(() => environments.remove(created.id))).toBe('NOT_FOUND');
  });

  it('Given a table of variables, when saved, then valid rows are kept and invalid names or repeated names are refused', () => {
    const { environments } = rig();
    const created = environments.create('w1', 'A');
    expect(environments.saveVariables(created.id, [newVariable('a', '1')]).variables).toHaveLength(1);
    expect(problem(() => environments.saveVariables(created.id, [newVariable('a b', '1')]))).toBe('NAME_INVALID');
    expect(problem(() => environments.saveVariables(created.id, [newVariable('a', '1'), newVariable('a', '2')]))).toBe(
      'NAME_TAKEN',
    );
    expect(environments.get(created.id)?.variables).toHaveLength(1);
  });

  it('Given variables whose current value differs, when persisting and resetting all, then the stored values follow the semantics', () => {
    const { environments } = rig();
    const created = environments.create('w1', 'A');
    environments.saveVariables(created.id, [withValues('a', 'x', 'y')]);
    expect(environments.persistAll(created.id).variables[0]).toMatchObject({ initialValue: 'y', currentValue: 'y' });
    environments.saveVariables(created.id, [withValues('a', 'x', 'y')]);
    expect(environments.resetAll(created.id).variables[0]).toMatchObject({ initialValue: 'x', currentValue: 'x' });
  });
});

describe('pinning', () => {
  it('Given a pinned environment, when the effective one is asked, then it wins over the selector for that collection only', () => {
    const { environments } = rig();
    const staging = environments.create('w1', 'Staging');
    const prod = environments.create('w1', 'Prod');
    environments.pin('c1', staging.id, true);
    expect(environments.pinOf('c1')).toEqual({ environmentId: staging.id, isDefault: true });
    expect(environments.effective(prod.id, 'c1')?.id).toBe(staging.id);
    expect(environments.effective(prod.id, 'c2')?.id).toBe(prod.id);
    expect(environments.effective(prod.id, undefined)?.id).toBe(prod.id);
    expect(environments.effective(undefined, 'c2')).toBeUndefined();
    expect(environments.effective(undefined, undefined)).toBeUndefined();
  });

  it('Given a pin, when it is removed or the environment is unknown, then the selector applies again and an unknown environment is refused', () => {
    const { environments } = rig();
    const staging = environments.create('w1', 'Staging');
    const prod = environments.create('w1', 'Prod');
    environments.pin('c1', staging.id);
    expect(environments.pin('c1', undefined)).toBeUndefined();
    expect(environments.effective(prod.id, 'c1')?.id).toBe(prod.id);
    expect(problem(() => environments.pin('c1', 'nope'))).toBe('NOT_FOUND');
    expect(environments.pin('c1', prod.id)).toEqual({ environmentId: prod.id, isDefault: false });
  });
});

class MemoryScopes implements ScopeVariableStore {
  public readonly saved = new Map<string, Variable[]>();

  public list(scope: ScopeRef): Variable[] {
    return this.saved.get(JSON.stringify(scope)) ?? [];
  }

  public save(scope: ScopeRef, variables: readonly Variable[]): void {
    this.saved.set(JSON.stringify(scope), [...variables]);
  }
}

describe('variables of a scope', () => {
  const scope: ScopeRef = { kind: 'global', workspaceId: 'w1' };

  it('Given a table, when replaced, then it is stored; bad names are refused and nothing changes', () => {
    const variables = new Variables(new MemoryScopes());
    expect(variables.replace(scope, [newVariable('a', '1')])).toHaveLength(1);
    expect(() => variables.replace(scope, [newVariable('a b', '1')])).toThrow(InvalidVariableError);
    expect(variables.list(scope)).toHaveLength(1);
  });

  it('Given a scope with a current value that differs, when persisting and resetting all, then the scope follows the semantics', () => {
    const variables = new Variables(new MemoryScopes());
    variables.replace(scope, [withValues('a', 'x', 'y')]);
    expect(variables.persistAll(scope)[0]).toMatchObject({ initialValue: 'y', currentValue: 'y' });
    variables.replace(scope, [withValues('a', 'x', 'y')]);
    expect(variables.resetAll(scope)[0]).toMatchObject({ initialValue: 'x', currentValue: 'x' });
  });
});
