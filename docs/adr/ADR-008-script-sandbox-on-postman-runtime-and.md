# ADR-008: Script sandbox on postman-runtime and postman-sandbox

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

Postman scripts run unchanged for compatibility; the sandbox runs in a utility process with no filesystem access.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
