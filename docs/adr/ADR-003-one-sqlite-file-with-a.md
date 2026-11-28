# ADR-003: One SQLite file with a guest session as a temporary profile

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

All data of all local profiles lives in one file; WAL and secure delete are on; the main process is the single writer.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
