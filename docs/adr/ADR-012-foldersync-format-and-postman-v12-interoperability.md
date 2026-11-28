# ADR-012: Folder-sync format and Postman v12 interoperability

Status: Proposed (S-10)
Date: 2026-11-28

## Context

Folder sync must interoperate with Postman v12 and Git. See docs/architecture.md section 21 and the sections it links to.

## Decision

Folder-sync format and Postman v12 interoperability.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
