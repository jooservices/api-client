# ADR-005: postman-runtime for HTTP execution and auth helpers; postman-sandbox for scripts; anti-corruption adapters

Status: Proposed (S-02)
Date: 2026-11-28

## Context

Postman scripts and authentication must behave as in Postman. See docs/architecture.md section 21 and the sections it links to.

## Decision

postman-runtime for HTTP execution and auth helpers; postman-sandbox for scripts; anti-corruption adapters.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
