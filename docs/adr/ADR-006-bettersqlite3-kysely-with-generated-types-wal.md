# ADR-006: better-sqlite3 + Kysely with generated types; WAL; forward-only migrations with backup

Status: Proposed (S-03)
Date: 2026-11-28

## Context

One file holds all local data; upgrades must be safe. See docs/architecture.md section 21 and the sections it links to.

## Decision

better-sqlite3 + Kysely with generated types; WAL; forward-only migrations with backup.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
