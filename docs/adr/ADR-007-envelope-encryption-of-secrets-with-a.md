# ADR-007: Envelope encryption of secrets with a per-profile data key; KDF choice

Status: Proposed (S-04)
Date: 2026-11-28

## Context

Secrets must never be stored in clear text. See docs/architecture.md section 21 and the sections it links to.

## Decision

Envelope encryption of secrets with a per-profile data key; KDF choice.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
