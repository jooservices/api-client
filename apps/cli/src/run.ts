import { Command, CommanderError } from 'commander';
import { defaultDatabasePath, type PathEnvironment } from '@api-client/storage';
import { readDatabaseInfo } from './db-info.js';
import { EXIT, type ExitCode } from './exit-codes.js';
import { formatRecord } from './format.js';
import { toGlobalOptions } from './global-options.js';

export interface Runtime extends PathEnvironment {
  readonly version: string;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
  readonly isTty: boolean;
}

function buildProgram(runtime: Runtime, exit: { code: ExitCode }): Command {
  const program = new Command('apiclient')
    .version(runtime.version, '-V, --version')
    .option('--json', 'print machine-readable JSON')
    .option('-y, --yes', 'answer yes to every prompt')
    .option('--db <path>', 'database file')
    .option('--profile <name>', 'profile to use')
    .option('--guest', 'use a temporary guest profile')
    .option('--no-color', 'disable colors')
    .option('--quiet', 'print only errors')
    .option('--verbose', 'print diagnostic details')
    .configureOutput({ writeOut: runtime.stdout, writeErr: runtime.stderr })
    .exitOverride();
  program
    .command('db')
    .description('database commands')
    .command('info')
    .description('print the database path, schema version and size')
    .action(() => {
      const options = toGlobalOptions(program.opts(), !runtime.isTty);
      const path = options.db ?? defaultDatabasePath(runtime);
      const info = readDatabaseInfo(path);
      if (info === undefined) {
        runtime.stderr(`No database at ${path}\n`);
        exit.code = EXIT.databaseUnavailable;
        return;
      }
      runtime.stdout(`${formatRecord(info, options.json)}\n`);
    });
  return program;
}

/** Runs one command line and returns the exit code; nothing here touches the process. */
export async function run(argv: readonly string[], runtime: Runtime): Promise<ExitCode> {
  const exit: { code: ExitCode } = { code: EXIT.ok };
  try {
    await buildProgram(runtime, exit).parseAsync(argv, { from: 'user' });
  } catch (error) {
    if (!(error instanceof CommanderError)) throw error;
    return error.exitCode === 0 ? EXIT.ok : EXIT.usage;
  }
  return exit.code;
}
