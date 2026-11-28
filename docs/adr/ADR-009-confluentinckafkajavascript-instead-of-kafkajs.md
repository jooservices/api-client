# ADR-009: @confluentinc/kafka-javascript instead of kafkajs

Status: Proposed (S-07)
Date: 2026-11-28

## Context

Kafka support needs a maintained client. See docs/architecture.md section 21 and the sections it links to.

## Decision

@confluentinc/kafka-javascript instead of kafkajs.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
