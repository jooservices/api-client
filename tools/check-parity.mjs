// CI parity: every workflow command is a make target (or plain setup), never a gate tool called directly.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GATE_TOOLS = /\b(eslint|prettier|tsc|vitest|depcruise|knip|jscpd|markdownlint|commitlint|node --test)\b/;
const GITLEAKS_SCAN = /\bgitleaks (git|dir|detect)\b/;

export function makeTargets(makefile) {
  return new Set([...makefile.matchAll(/^([A-Za-z][\w-]*):/gm)].map((m) => m[1]));
}

const indentOf = (line) => line.length - line.trimStart().length;

export function runCommands(workflow) {
  const lines = workflow.split('\n');
  const commands = [];
  lines.forEach((line, index) => {
    const m = /^\s*(?:- )?run:\s*(.*)$/.exec(line);
    if (!m) return;
    if (m[1] !== '|') return commands.push({ line: index + 1, text: m[1] });
    const block = lines.slice(index + 1);
    const indent = indentOf(block[0] ?? '');
    const length = block.findIndex((l) => l.trim() !== '' && indentOf(l) < indent);
    block
      .slice(0, length === -1 ? block.length : length)
      .forEach((l, i) => commands.push({ line: index + 2 + i, text: l.trim() }));
  });
  return commands.filter((c) => c.text !== '');
}

export function checkParity(workflow, makefile, file = 'workflow') {
  const targets = makeTargets(makefile);
  const problems = [];
  for (const { line, text } of runCommands(workflow)) {
    const make = /\bmake\s+([\w-]+)/.exec(text);
    if (make && !targets.has(make[1])) problems.push(`${file}:${line}: make target "${make[1]}" does not exist`);
    if (!make && (GATE_TOOLS.test(text) || GITLEAKS_SCAN.test(text))) {
      problems.push(`${file}:${line}: "${text}" calls a gate directly; call a make target`);
    }
  }
  return problems;
}

export function run(root) {
  const dir = join(root, '.github', 'workflows');
  const makefile = readFileSync(join(root, 'Makefile'), 'utf8');
  return readdirSync(dir)
    .filter((f) => f.endsWith('.yml'))
    .flatMap((f) => checkParity(readFileSync(join(dir, f), 'utf8'), makefile, `.github/workflows/${f}`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = run(process.argv[2] ?? process.cwd());
  for (const p of problems) console.error(p);
  console.log(problems.length === 0 ? 'parity ok' : `${problems.length} parity problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
