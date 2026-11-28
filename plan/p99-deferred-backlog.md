# P99 — Deferred backlog

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Keep every deferred BR requirement visible and traceable. Nothing here is scheduled; an item moves into a real epic only by an owner decision (BR GR-30). |
| Visible and usable at the end | Nothing is built. This page lists every deferred feature and every deferred requirement of in-scope features. |
| Real test that closes the phase | None until the owner schedules an item. |
| Depends on | — |
| Stories and tasks | 23 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P99-S01 — Cloud accounts, sync and two-factor authentication
- Story P99-S02 — Team, partner and public workspaces
- Story P99-S03 — Guided Auth for public APIs
- Story P99-S04 — AI requests
- Story P99-S05 — Shared variable values
- Story P99-S06 — Shared vault
- Story P99-S07 — Fork, pull request, merge, dependencies
- Story P99-S08 — Hosted mock servers
- Story P99-S09 — MCP toolsets
- Story P99-S10 — Published documentation, custom domains, run button, Fern
- Story P99-S11 — Cloud-only CLI commands
- Story P99-S12 — Platform REST API
- Story P99-S13 — Collaboration: sharing, comments, live sessions, version control, updates, teams, networks, public elements
- Story P99-S14 — AI: Agent Mode, cloud automations, Context Graph, coding-agent plugin, MCP server, AI gateway, other AI-assisted features
- Story P99-S15 — Monitors
- Story P99-S16 — API Catalog, governance groups, scorecards
- Story P99-S17 — Insights
- Story P99-S18 — Reports
- Story P99-S19 — SDK generator and CLI generator
- Story P99-S20 — Administration, security and enterprise
- Story P99-S21 — Third-party integrations
- Story P99-S22 — Billing and plans (not applicable: API Client is free)
- Story P99-S23 — Deferred parts of in-scope features

---

## Story P99-S01 — Cloud accounts, sync and two-factor authentication

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-ACC-06 Cloud accounts, sync across devices, two-factor authentication

**Functional requirements covered:**

- FR-ACC-06-1: Account with email, password, email verification, password reset by email, change email.
- FR-ACC-06-2: Sign up and sign in with Google, GitHub, SAML SSO.
- FR-ACC-06-3: Two-factor authentication (authenticator app), turn on/off, recovery codes.
- FR-ACC-06-4: Sync states per element: synced, syncing, offline, conflict; ability to turn sync off.
- FR-ACC-06-5: Notification preferences (email, in-app).
- FR-ACC-06-6: Active sessions list with remote sign-out.

**User stories (from the BR):**

- US-ACC-06-1: As a user with two computers, I want my work synced between them automatically.
- US-ACC-06-2: As a security-conscious user, I want two-factor authentication on my account.
- US-ACC-06-3: As a user, I want to sign up with Google, GitHub or my company SSO.

**Use cases (from the BR):** UC-ACC-06

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S02 — Team, partner and public workspaces

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-WS-02 Team, partner and public workspaces

**Functional requirements covered:**

- FR-WS-02-1: Workspace visibility: personal, private, team, partner, public; change visibility.
- FR-WS-02-2: Workspace roles: Admin, Editor, Viewer; element roles (collection, environment, mock, monitor, flow).
- FR-WS-02-3: Invite by email or link; request access; approve or deny.
- FR-WS-02-4: Workspace updates (announcements) with replies.
- FR-WS-02-5: Partner workspaces: invite partners, multi-partner mode, partner roles, partner notifications.
- FR-WS-02-6: Public workspaces: public team profile, convert workspace to public, fork from public.
- FR-WS-02-7: Teams: find, join, switch, leave teams.

**User stories (from the BR):**

- US-WS-02-1: As a team lead, I want a shared workspace where my team edits the same collections.
- US-WS-02-2: As an API provider, I want a partner workspace where a customer's developers can try our API.
- US-WS-02-3: As an API provider, I want a public workspace that anyone can fork.

**Use cases (from the BR):** UC-WS-02

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S03 — Guided Auth for public APIs

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-AUTH-14 Guided Auth for public APIs

**Functional requirements covered:**

- FR-AUTH-14-1: Publisher defines auth setup (API key or OAuth 2.0) for a public workspace with domain verification.
- FR-AUTH-14-2: Consumer follows a step-by-step wizard and the token is stored in their environment.

**User stories (from the BR):**

- US-AUTH-14-1: As an API consumer, I want a guided flow that gets me a working token for a public API without reading its auth documentation.

**Use cases (from the BR):** UC-AUTH-14

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S04 — AI requests

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-PROT-12 AI requests

**Functional requirements covered:**

- FR-PROT-12-1: Choose provider and model; authorization with the user's own API key.
- FR-PROT-12-2: Prompt composer, system prompt, conversation history, streaming answers.
- FR-PROT-12-3: Settings: temperature, max tokens, top-p and model-specific parameters.
- FR-PROT-12-4: Add MCP servers to the request.
- FR-PROT-12-5: Manage conversations: new, rename, delete.
- FR-PROT-12-6: Save AI requests in collections.

**User stories (from the BR):**

- US-PROT-12-1: As an AI application developer, I want to send a prompt to a chosen model with parameters and see the answer.
- US-PROT-12-2: As a developer, I want to attach an MCP server so that the model can call its tools during the conversation.
- US-PROT-12-3: As a developer, I want to keep, rename, delete and start conversations.

**Use cases (from the BR):** UC-PROT-12

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S05 — Shared variable values

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-VAR-09 Shared values

**Functional requirements covered:**

- FR-VAR-09-1: Create, update, stop sharing a shared value, including secure values;
- FR-VAR-09-2: show who shared and when.

**User stories (from the BR):**

- US-VAR-09-1: As a teammate, I want to share my working token value with a colleague temporarily without changing the initial value.

**Use cases (from the BR):** UC-VAR-09

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S06 — Shared vault

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-VLT-05 Shared vault

**Functional requirements covered:**

- FR-VLT-05-1: Shared vault secret: key, value, allowed domains, access scope (workspace, selected users + workspace, entire team).
- FR-VLT-05-2: Share, request access, approve or deny, view value, edit, delete.
- FR-VLT-05-3: Team-wide vault settings; external vault connections (Azure Key Vault, HashiCorp Vault) with authentication methods, linked keys, reachability check, sign in/out per device.

**User stories (from the BR):**

- US-VLT-05-1: As a team admin, I want a shared secret available to all members of one workspace without anyone seeing its value.

**Use cases (from the BR):** UC-VLT-05

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S07 — Fork, pull request, merge, dependencies

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-COL-07 Fork, pull request, merge, dependencies

**Functional requirements covered:**

- FR-COL-07-1: Fork with label, view fork information, pull updates from parent, merge.
- FR-COL-07-2: Pull request: create with title, description, reviewers; settings; review with diff, comment, approve, decline, edit, merge; watch notifications.
- FR-COL-07-3: Dependencies: add a collection from its source workspace, list, update, remove.

**User stories (from the BR):**

- US-COL-07-1: As a contributor, I want to fork a collection, change it, and propose the change through a pull request.

**Use cases (from the BR):** UC-COL-07

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S08 — Hosted mock servers

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-MOCK-07 Hosted mock servers

**Functional requirements covered:**

- FR-MOCK-07-1: Deploy a mock with a unique URL (3–32 lowercase characters);
- FR-MOCK-07-2: Allow public access;
- FR-MOCK-07-3: Enable sessions;
- FR-MOCK-07-4: Auto deploy when the mock changes;
- FR-MOCK-07-5: Redeploy; inspect logs; usage limits by plan.

**User stories (from the BR):**

- US-MOCK-07-1: As an API provider, I want a public mock URL my partner can call from their network.

**Use cases (from the BR):** UC-MOCK-07

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S09 — MCP toolsets

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-DES-09 MCP toolsets

**Functional requirements covered:**

- FR-DES-09-1: Toolset structure and tool design;
- FR-DES-09-2: generate tools with AI;
- FR-DES-09-3: review and refine a tool; test tool behaviour in a harness;
- FR-DES-09-4: connect a repository and generate a server implementation; register the server; audit existing tools.

**User stories (from the BR):**

- US-DES-09-1: As an MCP server developer, I want to design and test tool definitions before writing the server.

**Use cases (from the BR):** UC-DES-09

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S10 — Published documentation, custom domains, run button, Fern

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-DOC-04 Published documentation, custom domains, Run button, Fern

**Functional requirements covered:**

- FR-DOC-04-1: Make documentation public; update and change publication settings; share; unpublish.
- FR-DOC-04-2: Custom domain: add, verify by DNS, troubleshoot DNS, publish to the domain.
- FR-DOC-04-3: "Run in API Client" button: create, customise with environments (create, edit, replace, remove), pass sign-in credentials, multiple buttons on one page.
- FR-DOC-04-4: Documentation site generation with a third-party documentation service (Fern): claim a site, publish a collection, manage, edit published documentation.

**User stories (from the BR):**

- US-DOC-04-1: As an API provider, I want public documentation on my own domain with a button that imports the collection.

**Use cases (from the BR):** UC-DOC-04

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S11 — Cloud-only CLI commands

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-CLI-15 Cloud-only CLI commands

**Functional requirements covered:**

- FR-CLI-15-1: `workspace push|pull`, `team list|use`, `search`, `monitor run|list|get`, `api publish`, `sdk generate`, `webhook list|create|delete`, `dependency add|list|get|install|update|remove`, `collection publish|share`, `environ

**User stories (from the BR):**

- US-CLI-15-1: As a DevOps engineer, I want to push the repository's workspace to the team cloud on merge.

**Use cases (from the BR):** UC-CLI-15

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S12 — Platform REST API

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-PAPI-01 Programmatic API to the API Client data

**Functional requirements covered:**

- FR-PAPI-01-1: A REST API with API keys and service accounts covering every element type, run results and administration; rate limits; webhooks.

**User stories (from the BR):**

- US-PAPI-01-1: As a platform engineer, I want to create and update collections and environments from my own tools through a REST API.

**Use cases (from the BR):** UC-PAPI-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S13 — Collaboration: sharing, comments, live sessions, version control, updates, teams, networks, public elements

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-COLLAB-01 Share elements with people, F-COLLAB-02 Share a request with its response, F-COLLAB-03 Comments, F-COLLAB-04 Live sessions, F-COLLAB-05 Version control between users (fork, pull request, watch), F-COLLAB-06 Workspace updates and notifications, F-COLLAB-07 Teams and organisations, F-COLLAB-08 Private API Network, F-COLLAB-09 Public elements management, F-COLLAB-10 Public API Network

**Functional requirements covered:**

- FR-COLLAB-01-1: Share an element with specific users, groups or the whole team; roles Viewer and Editor; link sharing.
- FR-COLLAB-01-2: Share with Guests (non-team users) under the documented rules; change guest access.
- FR-COLLAB-01-3: Request Editor access; approve or deny; manage team access through shared resources.
- FR-COLLAB-02-1: Share a request together with a response; view a shared request and response; manage (unshare) shared requests. Local equivalent: export the request with its response as an example (F-EX-01).
- FR-COLLAB-03-1: Global comments on collections, folders, requests, examples, specifications, pull requests, with Markdown formatting and @mentions.
- FR-COLLAB-03-2: Inline comments on part of a request, example or script.
- FR-COLLAB-03-3: Share a link to a comment; reply; resolve; edit; delete.
- FR-COLLAB-03-4: Commenting best practices shown in help.
- FR-COLLAB-04-1: Start a live session on an element; collaborators see each other's edits and responses in real time; share a session link; end or leave a session.
- FR-COLLAB-05-1: Fork, pull request (create, review with diff, comment, approve, decline, merge), watch and dependency management as specified in FR-COL-07-1 to FR-COL-07-3, applied to collections, environments, specifications and flows.
- FR-COLLAB-06-1: Post, edit, delete workspace updates; respond.
- FR-COLLAB-06-2: In-app notification centre (mentions, access requests, pull requests, monitor failures); notification badge on the app icon.
- FR-COLLAB-07-1: Create a team; invite members; join requests; groups; team profile; leave a team; switch teams.
- FR-COLLAB-07-2: Organisations containing several teams; migrate a team into an organisation; merge teams.
- FR-COLLAB-08-1: Search and browse the network; request to add a workspace; manage team and organisation workspaces in the network; migrate the network.
- FR-COLLAB-09-1: List and manage everything a team has made public; revoke collection access keys and JSON links.
- FR-COLLAB-10-1: Explore and search public APIs, collections, workspaces and teams.
- FR-COLLAB-10-2: Publisher showcase: team profile, verification, listing, categories, analytics.
- FR-COLLAB-10-3: Fork public collections into a workspace.

**User stories (from the BR):**

- US-COLLAB-01-1: As a team lead, I want to share a collection with a teammate as Editor and with a stakeholder as Viewer. US-COLLAB-01-2: As a user without access, I want to request Editor access and be approved.
- US-COLLAB-02-1: As a developer asking for help, I want to share a link showing my request and its response.
- US-COLLAB-03-1: As a reviewer, I want to comment on a specific header of a request and mention its author.
- US-COLLAB-04-1: As two developers debugging together remotely, we want to see each other's edits live.
- US-COLLAB-05-1: As a contributor, I want my changes reviewed before they reach the team's collection.
- US-COLLAB-06-1: As an API owner, I want to announce a breaking change to everyone using my workspace.
- US-COLLAB-07-1: As an admin, I want to invite people to a team and organise them in groups.
- US-COLLAB-08-1: As a developer in a large company, I want to find which team owns an internal API.
- US-COLLAB-09-1: As an admin, I want a list of everything my team made public and to revoke a link.
- US-COLLAB-10-1: As a developer, I want to find a public API's ready-made collection and fork it.

**Use cases (from the BR):** UC-COLLAB-01, UC-COLLAB-02, UC-COLLAB-03, UC-COLLAB-04, UC-COLLAB-05, UC-COLLAB-06, UC-COLLAB-07, UC-COLLAB-08, UC-COLLAB-09, UC-COLLAB-10

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S14 — AI: Agent Mode, cloud automations, Context Graph, coding-agent plugin, MCP server, AI gateway, other AI-assisted features

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-AI-01 Agent Mode, F-AI-02 Agent Mode on cloud and automations, F-AI-03 Context Graph, F-AI-04 Plugin for coding agents, F-AI-05 Postman MCP server equivalent, F-AI-06 AI gateway and identity for agents, F-AI-07 Other AI-assisted features

**Functional requirements covered:**

- FR-AI-01-1: Chat panel (right sidebar "AI" and Home) with suggestions for blank conversations, "@" to pick context (collections, requests, environments, specifications, files), natural-language tasks.
- FR-AI-01-2: Options: model selection, web search on/off, show AI suggestions in the status bar, show error diagnosis next to errors, code autocomplete in script editors.
- FR-AI-01-3: Changes proposed by the assistant are shown as diffs and applied only after approval.
- FR-AI-01-4: Recipes (prepared multi-step prompts) and skills (automated tasks).
- FR-AI-01-5: MCP servers as tools for the assistant, including servers not listed by default.
- FR-AI-01-6: Use your own API key: add, use, control costs, replace, remove; data handling statement.
- FR-AI-01-7: Enterprise controls: fine-grained user access, security guardrails, MCP governance; usage reports.
- FR-AI-01-8: Troubleshooting help.
- FR-AI-02-1: Invoke from chat tools after authorising them and a Git host.
- FR-AI-02-2: Automations: create from a template, triggers, delivery targets, manage.
- FR-AI-02-3: Run securely in isolation; discover APIs.
- FR-AI-03-1: Data model of services, APIs, operations and their relations; ingest from Git and workspaces; query by natural language from the CLI and through an MCP toolset; status of asks; telemetry statement.
- FR-AI-04-1: Install skills into detected agents, from the app or for a specific agent; load skills with `init`; skill list; work-with-the-client guides (build and test APIs, migrate load tests, simulate dependencies, investigate dep
- FR-AI-04-2: `describe` output and per-page Markdown help for agents.
- FR-AI-05-1: An MCP server, local, exposing read and write tools over the profile's data, with explicit per-tool permission.
- FR-AI-06-1: Gateway for routing and observing AI model traffic.
- FR-AI-06-2: Agent identity and credential brokering so agents call APIs without seeing raw secrets.

**User stories (from the BR):**

- US-AI-01-1: As a developer, I want to ask "write tests for every request in this collection" and review the changes before they apply.
- US-AI-01-2: As a developer, I want the assistant to explain a failing response and propose a fix.
- US-AI-01-3: As a user, I want to use my own model API key and see my usage.
- US-AI-02-1: As a developer, I want to ask the assistant from Slack to check whether an endpoint is healthy.
- US-AI-03-1: As an architect, I want to ask which services call the payments API.
- US-AI-04-1: As a developer using a coding agent, I want the agent to create and run API tests through API Client.
- US-AI-05-1: As a developer, I want my AI assistant to read my collections through MCP.
- US-AI-06-1: As a security lead, I want agents to call APIs through a gateway that holds the credentials.
- US-AI-07-1: As a user, I want AI help in the places I already work (scripts, errors, mocks, datasets) rather than only in a chat.

**Use cases (from the BR):** UC-AI-01, UC-AI-02, UC-AI-03, UC-AI-04, UC-AI-05, UC-AI-06, UC-AI-07

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S15 — Monitors

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-MON-01 Monitors

**Functional requirements covered:**

- FR-MON-01-1: Create a monitor for a collection or specification: name, environment, schedule, regions, runners, run now on create.
- FR-MON-01-2: Advanced: retry on failure, request timeout, delay before requests, follow redirects, SSL validation.
- FR-MON-01-3: Choose which requests run, use the latest collection, customise run order, review collection changes (banner, run order tab, email).
- FR-MON-01-4: Notifications: email; integrations Slack, Microsoft Teams, PagerDuty, Splunk On-Call, Splunk, Datadog, New Relic, Jira Cloud.
- FR-MON-01-5: Results: statuses, summary, filters, time traverse, test results (passed, failed, errors), console log, history, details.
- FR-MON-01-6: Work with monitors: run, share, pause, rename, edit, run with the CLI, connect integrations, roles, delete.
- FR-MON-01-7: Private API monitoring runners in restricted networks: configure, set up with the CLI, proxy (external or built-in), custom CA certificates, scale and autoscale, reset runner key, troubleshoot.
- FR-MON-01-8: Data files and datasets for monitors with iteration strategies; static IPs (US and EU); monitor reports (publish, update, unpublish, review requests); usage, overages, monitoring blocks.

**User stories (from the BR):**

- US-MON-01-1: As an SRE, I want my health-check collection run every 5 minutes from three regions and to be paged when it fails. US-MON-01-2: As an SRE, I want to monitor internal APIs from a runner inside my network.

**Use cases (from the BR):** UC-MON-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S16 — API Catalog, governance groups, scorecards

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-GOV-01 API Catalog, governance groups and scorecards

**Functional requirements covered:**

- FR-GOV-01-1: Connect AWS, Google Cloud, Azure, IBM API Connect gateways; GitHub, GitLab, Bitbucket, Azure DevOps repositories; Insights agent discovery; Cluster Watcher.
- FR-GOV-01-2: Explore services: summary stats, pinned scorecards, search, filter, service details.
- FR-GOV-01-3: Governance groups with multiple rulesets; built-in and custom rulesets and functions; validate rulesets; governance reports with filters.
- FR-GOV-01-4: Custom scorecards filtered by environment.
- FR-GOV-01-5: Security findings from Wiz.
- FR-GOV-01-6: CLI reporting of lint and run results into the catalog.

**User stories (from the BR):**

- US-GOV-01-1: As a platform lead, I want all APIs discovered from our gateways and scored against our rules.

**Use cases (from the BR):** UC-GOV-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S17 — Insights

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-INS-01 Insights (traffic observability)

**Functional requirements covered:**

- FR-INS-01-1: Agent installation on the listed platforms; project creation; onboarding of services.
- FR-INS-01-2: Endpoint discovery, error and latency metrics, customised views, debugging, Repro Mode, data handling and redaction, uninstall.

**User stories (from the BR):**

- US-INS-01-1: As an SRE, I want to see real error rates per endpoint and reproduce a failing call.

**Use cases (from the BR):** UC-INS-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S18 — Reports

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-REP-01 Reports

**Functional requirements covered:**

- FR-REP-01-1: Report dashboards with permissions and filters for each report type listed in the reference.

**User stories (from the BR):**

- US-REP-01-1: As an engineering manager, I want a report of API testing activity across teams.

**Use cases (from the BR):** UC-REP-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S19 — SDK generator and CLI generator

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-PUB-01 SDK generator, F-PUB-02 CLI generator

**Functional requirements covered:**

- FR-PUB-01-1: Generate SDKs in TypeScript, Python, Java, Go, Kotlin, PHP, Ruby (the languages named on Postman's overview) from collections and specifications; configure naming, authentication, retries, pagination.
- FR-PUB-01-2: Regenerate from the CLI; local generation synced with GitHub.
- FR-PUB-01-3: Publish to registries; usage guides; troubleshooting.
- FR-PUB-02-1: Generate a CLI; installation, help files, authentication, configuration, command usage, naming; AI agent skills file for the generated CLI.

**User stories (from the BR):**

- US-PUB-01-1: As an API provider, I want a Python SDK generated from my specification and published to PyPI.
- US-PUB-02-1: As an API provider, I want a CLI for my API generated so customers can script it.

**Use cases (from the BR):** UC-PUB-01, UC-PUB-02

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S20 — Administration, security and enterprise

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-ADM-01 Administration, security and enterprise

**Functional requirements covered:**

- FR-ADM-01-1: Roles at organisation, team, workspace and element level (collection, environment, mock server, monitor, flow).
- FR-ADM-01-2: SAML SSO with the listed identity providers; SCIM provisioning.
- FR-ADM-01-3: Domain verification and capture; account discovery and control.
- FR-ADM-01-4: Audit log; token scanning; public element management.
- FR-ADM-01-5: Service accounts with API keys for automation.
- FR-ADM-01-6: Enterprise deployment (managed installer, version pinning), sandbox team, EU data residency, private cloud.

**User stories (from the BR):**

- US-ADM-01-1: As an IT admin, I want users provisioned from our identity provider with SSO.

**Use cases (from the BR):** UC-ADM-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S21 — Third-party integrations

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-INT-01 Third-party integrations

**Functional requirements covered:**

- FR-INT-01-1: Integration catalogue with installed apps; configure each integration with its credentials.
- FR-INT-01-2: Slack and Microsoft Teams apps and notifications; PagerDuty and Splunk On-Call incidents; Datadog, New Relic, Splunk metrics; Statuspage updates; Jira issue creation and viewing from a request or failed run; OpenAPI sync
- FR-INT-01-3: Outgoing webhooks for events.

**User stories (from the BR):**

- US-INT-01-1: As an SRE, I want failed checks posted to Slack and opened as PagerDuty incidents.

**Use cases (from the BR):** UC-INT-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S22 — Billing and plans (not applicable: API Client is free)

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-BILL-01 Billing and plans

**Functional requirements covered:**

- FR-BILL-01-1: API Client has no plans, quotas, seats, trials or billing; every Postman resource limit (monitor calls, mock calls, collection runs, imports per minute, Flows credits, AI credits) is absent locally. If cloud or AI servic

**User stories (from the BR):**

- US-BILL-01-1: As a user, I want every feature without a plan, quota or payment.

**Use cases (from the BR):** UC-BILL-01

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P99-S23 — Deferred parts of in-scope features

**Jira type:** Story (parent: Epic P99)

**Business requirement:** Deferred by the BR (status Deferred (cloud), Deferred (AI) or Not applicable). The full requirement text is in the BR; the architecture states where it would attach (architecture Section 15.3).

**BR features:** F-AUTH-08 OAuth 2.0, F-CAP-03 Embedded browser tool, F-CAP-04 Request agents (where requests are sent from), F-CLI-14 Flows, flows runs and application tests in the CLI, F-COL-01 Create and configure a collection, F-COL-05 Tags and status, F-DES-01 Specification editor, F-EX-01 Examples, F-FLOW-01 Flow editor and local execution, F-INT-02 Code editor extension, F-MOCK-01 Collection-based mock server, F-PERF-01 Performance tests, F-PROT-10 Webhook listener, F-PROT-11 MCP requests, F-RUN-02 Run results and history, F-RUN-05 Scheduled runs, F-SEC-01 Secret scanning, F-VAR-02 Environments

**Functional requirements covered:**

- FR-AUTH-08-6: Auto-refresh token toggle; Share token (Deferred (cloud)).
- FR-PROT-10-5: A webhook that triggers a collection run with the event body available to scripts (Postman "collection webhooks") — local listener in scope; hosted URL Deferred (cloud).
- FR-PROT-11-3: Interact with capabilities: tools/call, prompts/get, resources/read; elicitation; sampling (answer manually, Deferred (AI) to route to a model); MCP Apps rendering.
- FR-EX-01-6: Share an example link and add comments: Deferred (cloud).
- FR-VAR-02-7: Share, fork, pull request, viewer/editor roles on environments: Deferred (cloud).
- FR-COL-01-3: Collection context menu: Run, Share/Export, Rename, Duplicate, Delete, Add request, Add folder, Generate specification, Create mock server, View documentation, Monitor (Deferred), Fork (Deferred), Pin environment.
- FR-COL-05-3: Watch a collection with notifications: Deferred (cloud).
- FR-RUN-02-6: Share a run and comment: Deferred (cloud).
- FR-RUN-05-4: Email notifications to recipients: Deferred (cloud); local notifications and optional notification to a webhook URL are in scope.
- FR-PERF-01-1: Where to run: App (local) and CLI (local or CI); Cloud: Deferred (cloud).
- FR-MOCK-01-8: Private mocks requiring an API key header, and hosted public URLs: Deferred (cloud). Locally, an optional access token header protects the mock.
- FR-DES-01-6: Specification changelog (F-COL-04 style); tags; comments (Deferred (cloud)); share (Deferred (cloud)).
- FR-CAP-03-4: Agent Mode uses (generate Playwright tests, API tests, documentation from user flows, debug, explore dashboards): Deferred (AI).
- FR-CAP-04-3: Cloud agent: Deferred (cloud).
- FR-FLOW-01-2: Trigger blocks: Start, Schedule, Request (incoming request when deployed — deployment Deferred (cloud)).
- FR-FLOW-01-8: AI blocks: AI Agent, AI Media, Create with AI, AI Request; evals: Deferred (AI).
- FR-FLOW-01-12: Analyze: visualize data, run analytics, slides (present results); credits report: Deferred (cloud).
- FR-FLOW-01-15: Deploy, trigger by URL, share and embed flows: Deferred (cloud).
- FR-FLOW-01-18: MCP server flows (expose a flow as an MCP server): Deferred (AI).
- FR-CLI-14-1: `flows list|run|list-runs|get-run` locally; `flows create|update|delete` on the local database; `flows deploy|trigger`: Deferred (cloud).
- FR-CLI-14-2: `app test`, `app setup-capture`, `app init` (Application Inventory): Deferred (cloud).
- FR-SEC-01-4: Team reports and custom alerts: Deferred (cloud).
- FR-INT-02-6: MCP server integration: Deferred (AI).

**User stories (from the BR):**

- US-AUTH-08-1: As a developer, I want to get a token with the authorization code flow and PKCE by logging in through my browser.
- US-AUTH-08-2: As a developer, I want the token refreshed automatically when it expires.
- US-AUTH-08-3: As a developer, I want to manage the tokens I obtained (use, delete, see expiry).
- US-CAP-03-1: As a front-end developer, I want to open my web app inside API Client and turn any of its network calls into a request.
- US-CAP-04-1: As a user, I want requests sent directly from the desktop app with no browser CORS limit.
- US-CLI-14-1: As an integration engineer, I want a cron job to run a flow locally.
- US-COL-01-1: As a developer, I want one collection per API with its auth, variables and scripts defined once.
- US-COL-01-2: As a tester, I want collection-level tests that run after every request.
- US-COL-05-1: As a user, I want to filter collections by tag.
- US-COL-05-2: As an API owner, I want to mark a collection as deprecated.
- US-DES-01-1: As an API designer, I want to write an OpenAPI 3.1 specification with navigation, snippets and validation.
- US-DES-01-2: As a designer, I want a specification split into several files with references.
- US-DES-01-3: As a designer, I want to generate a JSON Schema from a sample JSON body.
- US-EX-01-1: As a developer, I want to save a real response as an example of the request.
- US-EX-01-2: As a designer, I want to write an example by hand before the API exists, so that a mock can return it.
- US-EX-01-3: As a writer, I want examples to appear in the documentation.
- US-FLOW-01-1: As an integration engineer, I want to chain requests visually, passing data from one response into the next.
- US-FLOW-01-2: As a tester, I want loops over a list, pagination and polling without code.
- US-FLOW-01-3: As an analyst, I want to visualise the result of a flow as a table or chart.
- US-FLOW-01-4: As a user, I want to run a flow on a schedule.
- US-INT-02-1: As a developer, I want to send a request from my collection inside VS Code. US-INT-02-2: As a developer, I want to edit a request's script as a JavaScript file in my editor.
- US-MOCK-01-1: As a front-end developer, I want a local URL that returns the examples of a collection.
- US-MOCK-01-2: As a designer, I want a fixed network delay on the mock to see how my UI handles slowness.
- US-MOCK-01-3: As a developer, I want the mock URL saved as an environment variable automatically.
- US-PERF-01-1: As a QA engineer, I want to run my collection with 100 virtual users for 10 minutes with a ramp-up and see p95 latency and error rate.
- US-PERF-01-2: As a QA engineer, I want the test to pass or fail against thresholds, so that CI can gate on it.
- US-PERF-01-3: As a QA engineer, I want to compare two runs.
- US-PERF-01-4: As a QA engineer, I want to import my JMeter test plan.
- US-PROT-10-1: As a developer, I want a listener URL that records every incoming event with headers and body.
- US-PROT-10-2: As a developer, I want to forward events to my local service and replay an event later.
- US-PROT-10-3: As a developer, I want to verify an HMAC signature on incoming events with a script.
- US-PROT-11-1: As an MCP server developer, I want to connect over STDIO or streamable HTTP and list tools, prompts, resources and resource templates.
- US-PROT-11-2: As a developer, I want to call a tool with arguments built from its JSON schema and see the result.
- US-PROT-11-3: As a developer, I want to debug the OAuth 2.1 flow of my MCP server step by step.
- US-PROT-11-4: As a tester, I want scripts and tests on MCP connections and calls, runnable in the Collection Runner and CLI.
- US-RUN-02-1: As a tester, I want to filter a run's results to failed tests and open the failing request.
- US-RUN-02-2: As a tester, I want to export results for a report.
- US-RUN-05-1: As a tester, I want my smoke collection to run every hour and tell me when it fails.
- US-SEC-01-1: As a developer, I want a warning when I paste something that looks like a secret into a non-secret field, with a one-click move to the vault.
- US-VAR-02-1: As a developer, I want to create Local, Staging and Production environments and switch with one click.
- US-VAR-02-2: As a developer, I want production coloured red so that I notice I am using it.
- US-VAR-02-3: As a developer, I want a collection to always use a specific environment.

**Use cases (from the BR):** UC-AUTH-08, UC-CAP-03, UC-CAP-04, UC-CLI-14, UC-COL-01, UC-COL-05, UC-DES-01, UC-EX-01, UC-FLOW-01, UC-INT-02, UC-MOCK-01, UC-PERF-01, UC-PROT-10, UC-PROT-11, UC-RUN-02, UC-RUN-05, UC-SEC-01, UC-VAR-02

**Dependencies:** none beyond the epic dependencies

**Out of scope:** Everything, until the owner schedules it.

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

