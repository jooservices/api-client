# API Client: guidance for every AI and developer

Read `docs/business-requirements.md`, `docs/architecture.md` and `plan/README.md` before changing anything. Every change serves exactly one item of `plan/` (one Jira issue of project `APIC`) and follows its acceptance criteria.

- Branch from `develop`; one pull request per Story or Task; each Sub-task is one commit; the commit header is `type(scope): Subject (APIC-123)`.
- Commits carry no AI attribution; the author is the project identity in `.ai/project.json`.
- Hard gates (never suppressed): cyclomatic complexity 10, no duplication of 100 tokens, no unused code, no suppression comments, architecture rules R1-R8, 100 percent line and branch coverage of every file written or changed, every test passing.
- Run `make precheck` before a pull request; CI runs `make verify` on Windows, macOS and Linux.
- Never print or commit a secret.
- The plan is generated: edit `plan/source/*.py` and run `python3 plan/tools/generate.py`; never edit generated files.
