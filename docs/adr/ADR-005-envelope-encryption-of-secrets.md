# ADR-005: Envelope encryption of secrets

Status: Accepted
Date: 2026-11-28

## Context

See docs/architecture.md for the full architecture this decision belongs to.

## Decision

A key derived from the profile password wraps a data key; secrets are never written in clear text.

## Consequences

The decision is enforced by the gates of `make verify`; changing it needs a new ADR that supersedes this one.
