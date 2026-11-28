# ADR-009: Exact version pins and a single versions file

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

Every dependency is pinned to an exact version; runtimes and tools are read from versions.json (version policy V1-V6).

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
