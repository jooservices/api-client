# ADR-001: Electron with TypeScript for the desktop shell

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

One language and one runtime for the app, the command line and the editor extension; the largest ecosystem for the embedded script runtime (postman-runtime) and for the UI editor components.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
