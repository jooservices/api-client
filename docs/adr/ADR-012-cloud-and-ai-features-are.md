# ADR-012: Cloud and AI features are documented as Deferred

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

They stay in the requirements with a Deferred status and have no code until the owner schedules them.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
