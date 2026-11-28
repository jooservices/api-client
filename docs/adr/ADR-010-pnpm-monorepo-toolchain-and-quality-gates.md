# ADR-010: pnpm monorepo, toolchain and quality gates of Section 18; TypeScript 6.0.3 constraint; version policy V1–V6

Status: Proposed
Date: 2026-11-28

## Context

Local and CI gates must be identical and strict. See docs/architecture.md section 21 and the sections it links to.

## Decision

pnpm monorepo, toolchain and quality gates of Section 18; TypeScript 6.0.3 constraint; version policy V1–V6.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
