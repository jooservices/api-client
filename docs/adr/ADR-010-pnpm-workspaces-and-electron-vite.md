# ADR-010: pnpm workspaces and electron-vite

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

One lockfile, strict peer dependencies, workspace links; electron-vite builds main, preload and renderer.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
