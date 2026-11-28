/** The one table of exit codes; documentation is generated from it (F-CLI-01-4). */
export const EXIT = {
  ok: 0,
  failure: 1,
  usage: 2,
  databaseUnavailable: 3,
} as const;

export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

export const EXIT_DESCRIPTIONS: Readonly<Record<ExitCode, string>> = {
  0: 'The command succeeded.',
  1: 'The command ran and failed.',
  2: 'The command line was wrong.',
  3: 'The database could not be opened or has a newer schema.',
};
