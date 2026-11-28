# Developer guide

## Setup

1. Install Node.js 24.22.3 (see `.node-version`).
2. Run `npx -y pnpm@12.23.0 install --frozen-lockfile`.

## Gates

- `make precheck`: runs every static gate and prints one digest listing each failure: exact versions, suppression comments, Prettier, markdownlint, Gitleaks, jscpd (100 tokens), knip, and, once TypeScript exists, `tsc`, ESLint (complexity 10, strict type-checked) and dependency-cruiser (rules R1-R8).
- `make parity`: fails when a CI workflow calls a gate tool directly or a make target that does not exist.
- `make commitlint`: checks commit messages against the conventional format (base from `COMMIT_BASE`).
- `make coverage`: tests with 100 percent line, branch and function coverage.
- `make verify`: precheck, parity and coverage; prints OK. CI runs the same targets.

The targets `test-integration`, `smoke`, `e2e`, `sonar` and `codegen` are added by the stories that introduce those stages.

## Versions

`versions.json` is the single source of runtime and tool versions. Every dependency in every `package.json` is an exact version; `tools/check-exact-versions.mjs` fails the build otherwise.

## Branches and commits

- Branch: `APIC-<n>-short-description`, one pull request per Story or Task; sub-tasks are commits.
- Commit header: `type(scope): Subject (APIC-<n>)`.
- No suppression comments, no unused code, no duplication.

## Continuous integration

`.github/workflows/ci.yml` calls only make targets (`make parity` enforces it).

- Every pull request and push: `precheck` (Linux), `verify` on Windows, macOS and Linux with Node 24 LTS, and on Linux with Node 26 LTS for the command-line tool; the `gate` job succeeds only when all of them did.
- Every push to `develop` or `main`: the same tests on arm64 for Linux, Windows and macOS.
- Versions of Node and tools come from `versions.json`; actions are pinned to commit SHAs.
- The default branch requires the `gate` check and the pull request guard before merging.

## Database migrations

Migrations are numbered SQL strings owned by the package that needs the tables. Platform migrations use versions 1 to 99; each module takes a block of 100 (profiles 100 to 199, the next module 200 to 299, and so on). The composition root passes the platform migrations and every module's migrations to `migrate` in that order; applied migrations are never edited (the checksum is verified).
