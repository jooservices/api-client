# ADR-007: Envelope encryption of secrets with a per-profile data key; KDF choice

Status: Accepted (spike S-04 done, corrected by APIC-23): scrypt by default, Argon2id when asked for
Date: 2026-11-28

## Context

Secrets must never be stored in clear text. See docs/architecture.md section 21 and the sections it links to.

## Decision

Envelope encryption of secrets with a per-profile data key; KDF choice.

## Outcome of the spike (2026-11-28)

`crypto.argon2Sync` is available in Node 24.22.3 on all six targets and inside the Electron 45.5.0 utility process (Node 24.22.3). Time for one derivation on shared CI machines (4 cores), Argon2id with 64 MiB memory and 4 lanes:

| Target | passes for about 0.5 s | measured |
|---|---|---|
| macOS arm64 | 32 | 657 ms |
| Windows x64 | 48 | 644 ms |
| macOS x64 | 24 | 580 ms |
| Linux arm64 | 48 | 586 ms |
| Linux x64 | 32 | 574 ms |
| Windows arm64 | 48 | 616 ms |

scrypt reached 0.5 s or more at N = 262144 (r = 8, p = 1) on Linux and macOS (510 to 862 ms) and at N = 524288 on Windows (863 and 946 ms).

Decision: new wraps use Argon2id with 64 MiB, 4 lanes and 32 passes (about 0.6 s on these machines; a faster laptop will be quicker); the scrypt fallback uses N = 262144. The parameters are stored with every wrap, so tuning later never breaks existing wraps. A reference laptop was not available; the figures above are CI machines.

Correction (APIC-23): Electron's crypto is BoringSSL. In the Electron 45.5.0 main process `crypto.argon2Sync` is a function but a call throws "Argon2 algorithm not supported", so the availability check above was incomplete. The desktop app and the CLI share one database and must derive the same key, so new wraps use scrypt (N = 262144, r = 8, p = 1, about 0.5 to 0.9 s on the measured machines) everywhere. Argon2id stays supported for stored parameters and is selected only on request (`defaultParams(salt, true)`); the stored parameters decide how a wrap is opened.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
