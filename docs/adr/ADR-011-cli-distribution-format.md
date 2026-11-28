# ADR-011: CLI distribution format

Status: Proposed (S-06)
Date: 2026-11-28

## Context

The command line must install on every supported platform. See docs/architecture.md section 21 and the sections it links to.

## Decision

CLI distribution format.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
