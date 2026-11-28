# P16 — Traffic capture

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users capture the real API traffic of apps and browsers, including HTTPS, and turn it into requests and cookies. |
| Visible and usable at the end | Capture proxy sessions with filters and results; HTTPS root certificate with per-OS installation guides; browser extension with native bridge and cookie sync; embedded browser tool with network panel and interaction log. |
| Real test that closes the phase | The owner captures an iPhone app's HTTPS calls through the proxy, saves three into a collection, captures a logged-in website with the browser extension and syncs its cookies, and opens a web page in the embedded browser to turn a network call into a request. |
| Depends on | P15 |
| Stories and tasks | 3 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P16-S01 — Capture proxy
- Story P16-S02 — Browser capture extension and cookie sync
- Story P16-S03 — Embedded browser tool

---

## Story P16-S01 — Capture proxy

**Jira type:** Story (parent: Epic P16)

**BR features:** F-CAP-01 Built-in capture proxy

**Functional requirements covered:**

- FR-CAP-01-1: Proxy session: start, pause, stop; port; capture requests and/or responses; capture cookies into the cookie jar ("Add to Cookie Jar").
- FR-CAP-01-2: Filters during capture: URL must contain / must not contain (text or regex), methods, status codes, content types, exclude images/JS/CSS resources.
- FR-CAP-01-3: Session results: table of requests (time, method, URL, status, type, size, duration), group by domain or endpoint, search; open a request; save selected to a collection or history; export session.
- FR-CAP-01-4: HTTPS: generate a root certificate on first use (stored in the profile's proxy folder per OS); installation instructions for Windows (including OpenSSL), macOS, CentOS/RHEL, Ubuntu (system, Chrome, Firefox), iOS, Android
- FR-CAP-01-5: Previous sessions listed and reopenable.

**Non-functional requirements:** NFR-SEC-07 The capture proxy root certificate is unique per installation and never shared.

**User stories (from the BR):**

- US-CAP-01-1: As a mobile developer, I want to point my phone's proxy at API Client and capture the app's API calls, including HTTPS.
- US-CAP-01-2: As a tester, I want to filter captured traffic by host, method, status and type, and save selected requests into a collection.

**Use cases (from the BR):** UC-CAP-01

**Acceptance criteria:**

1. AC-P16-S01-01: [e2e] Given Footer > Capture > Proxy, then a session starts on port 5559 (changeable), targets history or a collection, optionally captures cookies into the jar, and can be paused and stopped.
2. AC-P16-S01-02: [e2e] Given filters (URL must/must not contain with text or regex, methods, status codes, content types, exclude images/JS/CSS), then only matching traffic is captured.
3. AC-P16-S01-03: [e2e] Given session results, then the table (time, method, URL, status, type, size, duration) groups by domain or endpoint, searches, opens a request, saves selected items to a collection or history, and exports the session; previous sessions reopen.
4. AC-P16-S01-04: Given HTTPS, then a root CA unique to the installation is generated on first use and stored in the profile data folder; with the CA trusted, HTTPS traffic is decrypted; guides exist for Windows (including OpenSSL), macOS, CentOS/RHEL, Ubuntu (system, Chrome, Firefox), iOS and Android, plus troubleshooting.
5. AC-P16-S01-05: Given the listener, then it binds to localhost unless the user explicitly allows other interfaces, which is shown with an indicator.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P16-S01-01 | e2e | Verifies AC-P16-S01-01. [e2e] Given Footer > Capture > Proxy, then a session starts on port 5559 (changeable), targets history or a collection, optionally captures cookies into the jar, and can be paused and stopped. |
| TC-P16-S01-02 | e2e | Verifies AC-P16-S01-02. [e2e] Given filters (URL must/must not contain with text or regex, methods, status codes, content types, exclude images/JS/CSS), then only matching traffic is captured. |
| TC-P16-S01-03 | e2e | Verifies AC-P16-S01-03. [e2e] Given session results, then the table (time, method, URL, status, type, size, duration) groups by domain or endpoint, searches, opens a request, saves selected items to a collection or history, and exports the session; previous sessions reopen. |
| TC-P16-S01-04 | integration | Verifies AC-P16-S01-04. Given HTTPS, then a root CA unique to the installation is generated on first use and stored in the profile data folder; with the CA trusted, HTTPS traffic is decrypted; guides exist for Windows (including OpenSSL), macOS, CentOS/RHEL, Ubuntu (system, Chrome, Firefox), iOS and Android, plus troubleshooting. |
| TC-P16-S01-05 | security | Verifies AC-P16-S01-05. Given the listener, then it binds to localhost unless the user explicitly allows other interfaces, which is shown with an indicator. |
| TC-P16-S01-06 | contract | Capture proxy passes the listener contract. |
| TC-P16-S01-07 | security | CA private key encrypted with the profile key; never exported. |

**Code structure:**

- `modules/capture`: CaptureSession, Filter predicates, mockttp 4.7.0 proxy in the capture process, CA generation with node-forge 1.4.4 (BSD-3-Clause option).
- Renderer: capture views and guides.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P16-S01-T01 | Proxy session lifecycle in the capture process. |  |
| P16-S01-T02 | Filters. |  |
| P16-S01-T03 | Results views and save. |  |
| P16-S01-T04 | CA generation and storage. |  |
| P16-S01-T05 | Installation guides per platform. |  |
| P16-S01-T06 | Tests. |  |

**Dependencies:** P04-S08

**Risks and spikes:** S-08.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P16-S02 — Browser capture extension and cookie sync

**Jira type:** Story (parent: Epic P16)

**BR features:** F-CAP-02 Browser capture extension (Interceptor), F-NET-01 Cookie manager

**Functional requirements covered:**

- FR-CAP-02-1: A browser extension for Google Chrome, Microsoft Edge, Mozilla Firefox and Apple Safari (the browsers Postman Interceptor lists), plus a native bridge to the desktop app.
- FR-CAP-02-2: Capture session with filters (methods, domains and URL patterns), results in the app, save to collection.
- FR-CAP-02-3: Cookie sync: choose domains; cookies flow from the browser into the cookie jar continuously during the session.
- FR-CAP-02-4: Install guide for the extension and the bridge per operating system.
- FR-NET-01-5: Cookie sync from a browser via the capture extension (F-CAP-02).

**User stories (from the BR):**

- US-CAP-02-1: As a front-end developer, I want to capture the requests of a site I am logged into and replay them in API Client with my session cookies.
- US-NET-01-1: As a developer, I want cookies set by the server stored and sent back automatically.
- US-NET-01-2: As a developer, I want to add, edit and delete cookies per domain.
- US-NET-01-3: As a developer, I want to allow scripts to access cookies only for domains I approve.

**Use cases (from the BR):** UC-CAP-02, UC-NET-01

**Acceptance criteria:**

1. AC-P16-S02-01: [e2e] Given the extension for Chrome, Edge, Firefox and Safari and the native bridge installed with the per-OS guide, then the app shows the extension as connected.
2. AC-P16-S02-02: [e2e] Given an interceptor session with method and domain/URL filters, then browser requests appear in the app and can be saved to a collection.
3. AC-P16-S02-03: Given cookie sync for selected domains, then browser cookies flow into the cookie jar continuously during the session.
4. AC-P16-S02-04: [e2e] Given the extension connected, then "send through the browser" is available on requests (P04-S13).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P16-S02-01 | e2e | Verifies AC-P16-S02-01. [e2e] Given the extension for Chrome, Edge, Firefox and Safari and the native bridge installed with the per-OS guide, then the app shows the extension as connected. |
| TC-P16-S02-02 | e2e | Verifies AC-P16-S02-02. [e2e] Given an interceptor session with method and domain/URL filters, then browser requests appear in the app and can be saved to a collection. |
| TC-P16-S02-03 | integration | Verifies AC-P16-S02-03. Given cookie sync for selected domains, then browser cookies flow into the cookie jar continuously during the session. |
| TC-P16-S02-04 | e2e | Verifies AC-P16-S02-04. [e2e] Given the extension connected, then "send through the browser" is available on requests (P04-S13). |
| TC-P16-S02-05 | security | Native messaging host accepts messages only from the signed extension ids. |

**Code structure:**

- Browser extension package (Manifest V3); native-messaging host forwarding to the capture process; `modules/network` cookie sync consumer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P16-S02-T01 | Extension for four browsers. |  |
| P16-S02-T02 | Native messaging host and installers. |  |
| P16-S02-T03 | Capture session over the bridge. |  |
| P16-S02-T04 | Cookie sync. |  |
| P16-S02-T05 | Send-through-browser option. |  |
| P16-S02-T06 | Tests. |  |

**Dependencies:** P16-S01

**Risks and spikes:** S-09.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P16-S03 — Embedded browser tool

**Jira type:** Story (parent: Epic P16)

**BR features:** F-CAP-03 Embedded browser tool

**Functional requirements covered:**

- FR-CAP-03-1: Open a URL in an embedded browser; network panel lists requests; open any as a request; save to collection.
- FR-CAP-03-2: Interaction log: source (user or agent), action (navigated, clicked), locator (Playwright-style), time since previous.
- FR-CAP-03-3: Developer tools for the embedded page.

**User stories (from the BR):**

- US-CAP-03-1: As a front-end developer, I want to open my web app inside API Client and turn any of its network calls into a request.

**Use cases (from the BR):** UC-CAP-03

**Acceptance criteria:**

1. AC-P16-S03-01: [e2e] Given a URL opened in the embedded browser, then its network panel lists requests, each can be opened as a request and saved.
2. AC-P16-S03-02: [e2e] Given interactions, then the log shows source (user), action (navigated, clicked), Playwright-style locator and time since the previous one.
3. AC-P16-S03-03: [e2e] Given developer tools, then they open for the embedded page.
4. AC-P16-S03-04: Given the embedded page, then it runs in its own session partition with no preload and no IPC access.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P16-S03-01 | e2e | Verifies AC-P16-S03-01. [e2e] Given a URL opened in the embedded browser, then its network panel lists requests, each can be opened as a request and saved. |
| TC-P16-S03-02 | e2e | Verifies AC-P16-S03-02. [e2e] Given interactions, then the log shows source (user), action (navigated, clicked), Playwright-style locator and time since the previous one. |
| TC-P16-S03-03 | e2e | Verifies AC-P16-S03-03. [e2e] Given developer tools, then they open for the embedded page. |
| TC-P16-S03-04 | security | Verifies AC-P16-S03-04. Given the embedded page, then it runs in its own session partition with no preload and no IPC access. |
| TC-P16-S03-05 | unit | Locator generation for common elements. |

**Code structure:**

- Electron WebContentsView host in the main process with an isolated session; network events forwarded to `modules/capture`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P16-S03-T01 | Embedded browser view and isolation. |  |
| P16-S03-T02 | Network panel. |  |
| P16-S03-T03 | Interaction log. |  |
| P16-S03-T04 | Tests. |  |

**Dependencies:** P16-S01

**Out of scope:** Agent Mode driving the browser (P99).

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

