# Developer guide

## Setup

1. Install Node.js 24.22.3 (see `.node-version`).
2. Run `npx -y pnpm@12.23.0 install --frozen-lockfile`.

## Gates

- `make precheck`: exact versions and secret scan. Fast; run before every commit.
- `make verify`: precheck plus tests with 100 percent line, branch and function coverage.

CI runs the same targets; there is no CI-only check.

## Versions

`versions.json` is the single source of runtime and tool versions. Every dependency in every `package.json` is an exact version; `tools/check-exact-versions.mjs` fails the build otherwise.

## Branches and commits

- Branch: `APIC-<n>-short-description`, one pull request per Story or Task; sub-tasks are commits.
- Commit header: `type(scope): Subject (APIC-<n>)`.
- No suppression comments, no unused code, no duplication.
