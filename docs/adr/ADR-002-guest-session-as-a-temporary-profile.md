# ADR-002: Guest session as a temporary profile in the same SQLite file, with secure delete and startup cleanup

Status: Accepted (owner, 2026-11-28)
Date: 2026-11-28

## Context

Guests must work without an account and leave no data behind. See docs/architecture.md section 21 and the sections it links to.

## Decision

Guest session as a temporary profile in the same SQLite file, with secure delete and startup cleanup.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
