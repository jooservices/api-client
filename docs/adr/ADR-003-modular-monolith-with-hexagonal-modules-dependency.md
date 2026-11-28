# ADR-003: Modular monolith with hexagonal modules; dependency rules R1–R8

Status: Proposed
Date: 2026-11-28

## Context

Twenty-five modules must stay independent and testable. See docs/architecture.md section 21 and the sections it links to.

## Decision

Modular monolith with hexagonal modules; dependency rules R1–R8.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
