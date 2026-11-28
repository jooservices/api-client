# ADR-005: postman-runtime for HTTP execution and auth helpers; postman-sandbox for scripts; anti-corruption adapters

Status: Accepted (spike S-02 done)
Date: 2026-11-28

## Context

Postman scripts and authentication must behave as in Postman. See docs/architecture.md section 21 and the sections it links to.

## Decision

postman-runtime for HTTP execution and auth helpers; postman-sandbox for scripts; anti-corruption adapters.

## Outcome of the spike (2026-11-28)

The compatibility corpus seed (`platform/testing/src/corpus`: 15 cases, one per `pm` API group and for a pre-request script and a redirect, plus 9 authorization types: noauth, basic, bearer, API key in header and query, OAuth 1.0, Hawk, AWS Signature v4 and digest) runs through postman-runtime 7.57.0 and postman-sandbox 6.9.0 against a local HTTP server.

- In Node: every assertion passes with no script or request error (vitest, 3 corpus tests).
- Inside an Electron 45.5.0 utility process (Node 24.22.3), measured on Linux x64: 24 cases and 48 assertions, all passing; 9.6 s in total, median 391 ms per case; the process grew by 58 MB resident memory; an abort issued before the request was sent ended the run after 358 ms.
- Cancellation finding: `run.abort()` does not interrupt a request that is already in flight. In a probe against a server that answers after 3 s, the abort at 650 ms was followed by `done` at 3.46 s and the server saw the connection close only when it had answered. The executor therefore cancels in-flight requests itself (the pipeline passes an AbortSignal to the protocol adapter; a script that never ends is stopped by terminating the sandbox process) and does not rely on `run.abort()`. A corpus test pins this behaviour so a runtime upgrade that changes it is noticed.
- Each run boots a fresh script sandbox, which costs a few hundred milliseconds per run. This is acceptable for interactive sends and collection runs and confirms the need for a lighter fast path for performance runs (spike S-12).
- Not covered by the seed: NTLM (needs a challenge exchange), OAuth 2.0 token acquisition and the remaining signature schemes; they are added with the authorization stories (P05).
- Other operating systems were not measured for S-02; the corpus runs in CI on all three through the unit tests.

## Decision of the execution core (APIC-278)

The HTTP adapter of the request pipeline is written on Node's own `http` and `https` modules (`modules/protocols/src/http`), not on postman-runtime. postman-runtime boots a script sandbox for each run (median 391 ms in the spike), which cannot meet the 10 ms overhead before the socket write, and its `run.abort()` does not stop a request in flight, which the cancel control needs. The adapter streams the body to a file with backpressure (a 200 MB response keeps memory under 150 MB), reports typed errors (dns, refused, timeout, tls, network) and masks credential headers in its events. postman-runtime stays the engine for scripts and authorization, which are added by the script and authorization stories. Every adapter must pass the shared protocol contract (`@api-client/execution/contract`).

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
