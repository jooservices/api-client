export interface ContractCase<T> {
  readonly name: string;
  readonly run: (subject: T) => void | Promise<void>;
}

/**
 * Runs the same cases against every implementation of a port. A new adapter passes the contract or it is not an
 * implementation of the port (architecture section 6).
 */
export async function runContract<T>(
  implementations: Readonly<Record<string, () => T | Promise<T>>>,
  cases: readonly ContractCase<T>[],
): Promise<string[]> {
  const failures: string[] = [];
  for (const [implementation, create] of Object.entries(implementations)) {
    for (const contractCase of cases) {
      try {
        await contractCase.run(await create());
      } catch (error) {
        failures.push(`${implementation}: ${contractCase.name}: ${String(error)}`);
      }
    }
  }
  return failures;
}
