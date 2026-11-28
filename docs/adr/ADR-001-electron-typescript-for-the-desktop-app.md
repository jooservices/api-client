# ADR-001: Electron + TypeScript for the desktop app

Status: Accepted (owner, 2026-11-28)
Date: 2026-11-28

## Context

The app, the command line and the editor extension share one language and runtime. See docs/architecture.md section 21 and the sections it links to.

## Decision

Electron + TypeScript for the desktop app.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
