# ADR-004: Multi-process model (renderer, main, utility processes, CLI daemon)

Status: Proposed
Date: 2026-11-28

## Context

The user interface must stay responsive while requests, scripts and mocks run. See docs/architecture.md section 21 and the sections it links to.

## Decision

Multi-process model (renderer, main, utility processes, CLI daemon).

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
