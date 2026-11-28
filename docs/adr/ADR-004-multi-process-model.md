# ADR-004: Multi-process model

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

The main process owns storage; the renderer is sandboxed; the executor, sandbox, mock, capture, performance and indexer run as utility processes.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
