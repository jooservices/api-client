# ADR-002: Modular monolith with hexagonal modules

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

Each module has domain, application and adapters; modules talk only through public interfaces (rules R1-R8 enforced by dependency-cruiser).

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
