# ADR-011: CLI distribution format

Status: Accepted (spike S-06 done): standalone binary plus native sidecar
Date: 2026-11-28

## Context

The command line must install on every supported platform. See docs/architecture.md section 21 and the sections it links to.

## Decision

CLI distribution format.

## Outcome of the spike (2026-11-28)

A standalone CLI was built with Node 26.13.1 (`node --build-sea`, ESM main) from the bundled CLI, with better-sqlite3 supplied as a sidecar folder `node_modules/better-sqlite3` next to the binary (a single executable cannot embed a native addon). `apiclient --version` and `apiclient db info` ran correctly on all six targets in CI: Linux x64 and arm64, macOS x64 and arm64, Windows x64 and arm64. The binary is about 144 MB (the Node runtime) and the sidecar about 17 MB before pruning.

Decision: the CLI is distributed as an npm package and as a per-target archive with the binary and the sidecar folder; the container image uses the npm package. Signing and notarization of the binaries belong to the release stories (P19).

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
