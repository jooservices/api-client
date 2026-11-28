# ADR-007: Kysely over better-sqlite3 with generated types

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

Typed SQL without an object-relational layer; migrations are forward only and checksummed.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
