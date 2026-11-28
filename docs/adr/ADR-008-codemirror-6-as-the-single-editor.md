# ADR-008: CodeMirror 6 as the single editor component

Status: Proposed (S-05)
Date: 2026-11-28

## Context

Every editor in the app needs one consistent component. See docs/architecture.md section 21 and the sections it links to.

## Decision

CodeMirror 6 as the single editor component.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
