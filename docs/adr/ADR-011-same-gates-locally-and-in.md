# ADR-011: Same gates locally and in CI

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

make precheck and make verify are the only entry points; CI calls them on a matrix of operating systems.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
