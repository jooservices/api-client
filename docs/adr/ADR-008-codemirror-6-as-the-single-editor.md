# ADR-008: CodeMirror 6 as the single editor component

Status: Accepted (spike S-05 done): CodeMirror 6
Date: 2026-11-28

## Context

Every editor in the app needs one consistent component. See docs/architecture.md section 21 and the sections it links to.

## Decision

CodeMirror 6 as the single editor component.

## Outcome of the spike (2026-11-28)

CodeMirror 6 (basic setup, JSON language, search; 417 KB, 135 KB gzip) and Monaco 0.58.0 (core, JSON language and worker, folding and find; 5.15 MB, 1.33 MB gzip) were measured in Chromium (Playwright) on a 15.8 MB JSON document with 1,190,006 lines:

| Measure | CodeMirror 6 | Monaco |
|---|---|---|
| Open | 512 to 608 ms | 393 to 2283 ms |
| Scroll through the document in 100 steps | 1.65 s, worst frame 20 to 22 ms | 1.98 to 2.14 s, worst frame 355 to 387 ms |
| Find the last match | 5.8 s (found correctly) | 0.21 to 0.24 s (found correctly) |
| JS heap after the run | 73 to 93 MB | 58 to 104 MB |
| ARIA roles found | textbox | code, textbox, presentation, alert |

Not reliably measured: fold-all (the folded height was not observed to change within 30 s on either editor in the harness), and accessibility with assistive technology (only the exposed roles were read).

Decision: CodeMirror 6 stays the single editor (smaller by a factor of 10, smooth scrolling on very large documents). Its search on a document of this size is slow; the response viewer therefore searches through the search module index for large bodies and keeps the editor search for ordinary sizes. Monaco remains the fallback for script editing only, as stated in the architecture.

## Consequences

Enforced by the gates of `make verify` where it can be checked mechanically. A change needs a new ADR that supersedes this one. Proposed decisions are confirmed or changed by the spike named in their status before the first code that depends on them.
