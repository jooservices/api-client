# ADR-006: Request pipeline of ten stages behind a protocol port

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

Every protocol adapter implements the same port and passes the shared contract tests.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
