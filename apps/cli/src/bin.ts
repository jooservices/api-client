// Composition root of the command line: wires the process to `run`.
import { homedir } from 'node:os';
import pkg from '../package.json' with { type: 'json' };
import { normalizePlatform } from '@api-client/storage';
import { run } from './run.js';

process.exitCode = await run(process.argv.slice(2), {
  version: pkg.version,
  platform: normalizePlatform(process.platform),
  home: homedir(),
  env: process.env,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  isTty: process.stdout.isTTY,
});
