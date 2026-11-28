# ADR-006: better-sqlite3 + Kysely with generated types; WAL; forward-only migrations with backup

Status: Accepted (spike S-03 done): better-sqlite3
Date: 2026-11-28

## Context

One file holds all local data; upgrades must be safe. See docs/architecture.md section 21 and the sections it links to.

## Decision

better-sqlite3 + Kysely with generated types; WAL; forward-only migrations with backup.

## Outcome of the spike (2026-11-28)

better-sqlite3 13.2.0 and `node:sqlite` (Node 24.22.3, also available in the Electron-bundled Node) were measured with 100,000 inserts in one transaction, a full read and a backup, in CI on six targets (milliseconds, better-sqlite3 / node:sqlite):

| Target | open | write 100k | read 100k | backup |
|---|---|---|---|---|
| macOS arm64 | 13 / 39 | 74 / 54 | 23 / 44 | 12 / 11 |
| macOS x64 | 19 / 2 | 223 / 176 | 73 / 162 | 23 / 37 |
| Linux x64 | 2 / 5 | 127 / 87 | 43 / 76 | 14 / 12 |
| Linux arm64 | 1 / 3 | 93 / 64 | 36 / 70 | 12 / 10 |
| Windows x64 | 11 / 26 | 77 / 76 | 22 / 47 | 53 / 53 |
| Windows arm64 | 4 / 1 | 128 / 89 | 42 / 102 | 180 / 52 |

Reads are 1.5 to 3.7 times faster with better-sqlite3 on every target except macOS x64 open; writes are slightly faster with `node:sqlite`. The `node:sqlite` backup in this measurement used `VACUUM INTO` because it is the only portable path. better-sqlite3 gives the online backup API required by GR-18, prebuilt binaries, and has been packaged and run in the Electron app on three operating systems (P00-S05) and in the standalone CLI on six targets (ADR-011).

Decision: keep better-sqlite3 as the driver. `node:sqlite` stays an alternative behind the storage package interface.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
