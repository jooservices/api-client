# P02 — Profiles, workspaces and collections

| Item | Value |
|---|---|
| Jira type | Epic |
| Goal | Users keep their work: local profiles with passwords, the guest session saved into a profile, workspaces, collections with folders, saved requests, examples, trash and changelog, and a Home page. |
| Visible and usable at the end | Create profile, sign in, sign out, switch profile; "save my guest work" on sign-in; workspaces menu; Collections sidebar with folders, drag and drop; Save/Save As; examples; collection overview, tags and status; changelog and revert; trash; Home with recent work. |
| Real test that closes the phase | The owner works as a guest, creates a profile and sees every request and the history moved into it; creates a second profile and verifies it cannot see the first one's data; builds a collection with folders and examples, deletes it and recovers it from Trash, reverts a change from the changelog. |
| Depends on | P01 |
| Stories and tasks | 12 |

Read the plan rules in `README.md` first. The Definition of Done of `README.md` Section 4 applies to every item below in addition to its own criteria.

## Contents

- Story P02-S01 — Create a profile
- Story P02-S02 — Sign in, sign out, switch profile, lock
- Story P02-S03 — Save the guest session into a profile
- Story P02-S04 — Local workspaces
- Story P02-S05 — Save, organise and reuse requests
- Story P02-S06 — Collections and folders
- Story P02-S07 — Examples
- Story P02-S08 — Changelog, revert, trash and recovery
- Story P02-S09 — Tags and status of collections
- Story P02-S10 — Home and recent work
- Story P02-S11 — Manage a profile
- Story P02-S12 — Undo after delete

---

## Story P02-S01 — Create a profile

**Jira type:** Story (parent: Epic P02)

**BR features:** F-ACC-02 Create a profile, F-APP-01 Start screen and entry modes

**Functional requirements covered:**

- FR-ACC-02-1: Username unique (case-insensitive) within the database.
- FR-ACC-02-2: Password minimum length 8 and a strength indicator; no maximum below 128 characters.
- FR-ACC-02-3: A recovery key is generated and shown once at creation; it can reset the password (because the password protects encrypted data, GR-13, there is no other recovery).
- FR-ACC-02-4: The first profile created becomes the default selection on the start screen.
- FR-APP-01-1: The start screen must list existing local profiles with avatar and display name.
- FR-APP-01-4: The option "Stay signed in on this computer" must exist at sign-in; when off, the app returns to the start screen at next launch.

**Global rules applied:** GR-10 A profile is a local user account stored in the API Client database. No server is involved; profiles never leave the machine unless the user; GR-11 All profiles live in the same SQLite database file. The data of each profile is separated: a signed-in user sees and changes only their own ; GR-12 Each profile has a display name, a unique username within the database, an optional avatar image, and a password. The password is stored onl; GR-13 Sensitive data of a profile (vault secrets, secure variable values, stored OAuth tokens, client certificate passphrases) is encrypted at res

**Non-functional requirements:** NFR-SEC-01 Passwords stored as slow salted hashes; secrets encrypted at rest with keys derived from the profile password (GR-12, GR-13).

**User stories (from the BR):**

- US-ACC-02-1: As a user, I want to create a profile with a name and password, so that my work is saved and private on this computer.
- US-APP-01-1: As a first-time user, I want to start sending requests without creating anything, so that I can evaluate the tool immediately.
- US-APP-01-2: As a returning user, I want to sign in to my profile, so that my saved work is available.
- US-APP-01-3: As a new user who wants to keep my work, I want to create a profile from the start screen.

**Use cases (from the BR):** UC-ACC-02, UC-APP-01

**Acceptance criteria:**

1. AC-P02-S01-01: [e2e] Given the start screen, then it lists existing profiles with avatar and display name, and Create profile opens a form with display name, username, password, confirmation and optional avatar.
2. AC-P02-S01-02: [e2e] Given a username that exists (case-insensitive) or a password under 8 characters, then the field shows the reason; the strength indicator updates while typing; passwords up to at least 128 characters are accepted.
3. AC-P02-S01-03: [e2e] Given a valid form, when submitted, then the profile is created and signed in, and a recovery key is shown once with copy and a confirmation that it was saved.
4. AC-P02-S01-04: Given the new profile, then the password is stored only as a slow salted hash, a random data key exists wrapped by the password-derived key and by the recovery key, and no plaintext key is on disk.
5. AC-P02-S01-05: [e2e] Given it is the first profile, then it becomes the default selection on the start screen; the option "Stay signed in on this computer" exists.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S01-01 | e2e | Verifies AC-P02-S01-01. [e2e] Given the start screen, then it lists existing profiles with avatar and display name, and Create profile opens a form with display name, username, password, confirmation and optional avatar. |
| TC-P02-S01-02 | e2e | Verifies AC-P02-S01-02. [e2e] Given a username that exists (case-insensitive) or a password under 8 characters, then the field shows the reason; the strength indicator updates while typing; passwords up to at least 128 characters are accepted. |
| TC-P02-S01-03 | e2e | Verifies AC-P02-S01-03. [e2e] Given a valid form, when submitted, then the profile is created and signed in, and a recovery key is shown once with copy and a confirmation that it was saved. |
| TC-P02-S01-04 | integration | Verifies AC-P02-S01-04. Given the new profile, then the password is stored only as a slow salted hash, a random data key exists wrapped by the password-derived key and by the recovery key, and no plaintext key is on disk. |
| TC-P02-S01-05 | e2e | Verifies AC-P02-S01-05. [e2e] Given it is the first profile, then it becomes the default selection on the start screen; the option "Stay signed in on this computer" exists. |
| TC-P02-S01-06 | unit | Username normalisation and uniqueness rule. |
| TC-P02-S01-07 | unit | Password policy and strength scoring. |
| TC-P02-S01-08 | unit | Key wrapping with password and recovery key; unwrap failure on wrong secret. |

**Code structure:**

- `modules/profiles/domain`: Profile (display name, username, avatar), Credential, ProfileKeys (wrapped data keys).
- `modules/profiles/application`: CreateProfile use case; ports PasswordHasher, KeyWrapper, ProfileRepository.
- `platform/crypto` used through the KeyWrapper adapter.
- Renderer: start screen profile list, create-profile form (XState flow), recovery key dialog.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S01-T01 | Domain and validation rules. |  |
| P02-S01-T02 | Migration for credential and key columns; repository. |  |
| P02-S01-T03 | CreateProfile use case with hashing and key wrapping. |  |
| P02-S01-T04 | UI | profile list and create flow with recovery key. |
| P02-S01-T05 | Tests. |  |

**Dependencies:** P01-S01

**Risks and spikes:** OD-02 (recovery key) — the plan follows the BR text; change if the owner decides otherwise.

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S02 — Sign in, sign out, switch profile, lock

**Jira type:** Story (parent: Epic P02)

**BR features:** F-ACC-03 Sign in, sign out, switch profile

**Functional requirements covered:**

- FR-ACC-03-1: Sign out returns to the start screen; unsaved tabs are handled as in PR-05.
- FR-ACC-03-2: Switch profile = sign out + sign in, from the profile menu.
- FR-ACC-03-3: Optional automatic lock after N minutes of inactivity (off by default); unlocking needs the password.
- FR-ACC-03-4: Option to use the operating system keychain to remember the profile key for "Stay signed in".

**Global rules applied:** GR-14 Only one profile is signed in per running app window. Switching profile signs out the current one; unsaved changes are handled as in PR-05.

**User stories (from the BR):**

- US-ACC-03-1: As a user, I want to sign in to my profile with my password.
- US-ACC-03-2: As a user sharing a computer, I want to sign out so that others cannot see my work.
- US-ACC-03-3: As a user with two profiles, I want to switch between them quickly.

**Use cases (from the BR):** UC-ACC-03

**Acceptance criteria:**

1. AC-P02-S02-01: [e2e] Given a profile, when the correct password is entered, then the main window opens with that profile's last workspace and tabs.
2. AC-P02-S02-02: [e2e] Given five wrong passwords in a row, then each further attempt is delayed with an increasing delay shown to the user.
3. AC-P02-S02-03: [e2e] Given "Use recovery key", when the recovery key and a new password are entered, then the password is reset and the profile opens.
4. AC-P02-S02-04: [e2e] Given Sign out, then unsaved tabs are handled (save, discard, cancel) and the start screen appears; Switch profile signs out then signs in another.
5. AC-P02-S02-05: [e2e] Given "Stay signed in" is chosen, then the next start opens the profile directly using the OS keychain (Electron safeStorage); turning it off removes the keychain entry.
6. AC-P02-S02-06: [e2e] Given automatic lock after N minutes is on, when idle for N minutes, then the profile locks and needs the password; it is off by default.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S02-01 | e2e | Verifies AC-P02-S02-01. [e2e] Given a profile, when the correct password is entered, then the main window opens with that profile's last workspace and tabs. |
| TC-P02-S02-02 | e2e | Verifies AC-P02-S02-02. [e2e] Given five wrong passwords in a row, then each further attempt is delayed with an increasing delay shown to the user. |
| TC-P02-S02-03 | e2e | Verifies AC-P02-S02-03. [e2e] Given "Use recovery key", when the recovery key and a new password are entered, then the password is reset and the profile opens. |
| TC-P02-S02-04 | e2e | Verifies AC-P02-S02-04. [e2e] Given Sign out, then unsaved tabs are handled (save, discard, cancel) and the start screen appears; Switch profile signs out then signs in another. |
| TC-P02-S02-05 | e2e | Verifies AC-P02-S02-05. [e2e] Given "Stay signed in" is chosen, then the next start opens the profile directly using the OS keychain (Electron safeStorage); turning it off removes the keychain entry. |
| TC-P02-S02-06 | e2e | Verifies AC-P02-S02-06. [e2e] Given automatic lock after N minutes is on, when idle for N minutes, then the profile locks and needs the password; it is off by default. |
| TC-P02-S02-07 | unit | Backoff schedule for failed attempts. |
| TC-P02-S02-08 | unit | Session state machine transitions for sign-in, lock, unlock, sign-out. |
| TC-P02-S02-09 | integration | Keychain wrap stored and removed. |

**Code structure:**

- `modules/profiles/application`: SignIn, SignOut, SwitchProfile, LockProfile, UnlockProfile, ResetPasswordWithRecoveryKey; port KeychainStore (Electron safeStorage adapter).
- Main process holds unwrapped data keys only while signed in; zeroed on lock and sign-out.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S02-T01 | Sign-in with backoff. |  |
| P02-S02-T02 | Recovery-key reset. |  |
| P02-S02-T03 | Sign out and switch with unsaved-tab handling. |  |
| P02-S02-T04 | Stay signed in via safeStorage. |  |
| P02-S02-T05 | Inactivity lock. |  |
| P02-S02-T06 | Tests. |  |

**Dependencies:** P02-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S03 — Save the guest session into a profile

**Jira type:** Story (parent: Epic P02)

**BR features:** F-ACC-04 Save the guest session into a profile

**Functional requirements covered:**

- FR-ACC-04-1: Saving into a new profile re-assigns the temporary profile's data to the new profile in one transaction; saving into an existing profile moves the data into it with the conflict handling of GR-07. Vault secrets and other
- FR-ACC-04-2: Conflict detection by element identifier, then by name within the same parent.
- FR-ACC-04-3: A summary is shown after the copy (counts, conflicts resolved).

**Global rules applied:** GR-07 When a guest signs in or creates a profile, the whole guest session (every element, history, open tabs, settings changed in the session) is ; GR-09 Settings changed by a guest apply to the guest session and are offered to be kept when the guest signs in.; GR-02 In a guest session the user can use every in-scope feature: create workspaces, collections, folders, requests, environments, globals, vault 

**User stories (from the BR):**

- US-ACC-04-1: As a guest who decides to keep my work, I want everything in my session saved into my profile when I sign in.
- US-ACC-04-2: As a user signing into an existing profile, I want to choose what happens when my session has an element with the same name as one in my profile.

**Use cases (from the BR):** UC-ACC-04

**Acceptance criteria:**

1. AC-P02-S03-01: [e2e] Given a guest session with requests, history and open tabs, when the guest creates a profile, then everything appears in the new profile in one step (re-assigned in one transaction) and the guest session is gone.
2. AC-P02-S03-02: [e2e] Given a guest session and an existing profile, when the guest signs in, then a summary of counts per element type is shown, the user chooses the target workspace (existing or new, named after the session date) and resolves each conflict with keep both, replace or skip, or applies one choice to all.
3. AC-P02-S03-03: Given the move fails midway, then nothing is written, the guest session is kept and the error is shown.
4. AC-P02-S03-04: Given guest secrets, then after the move they are re-encrypted with the target profile key.
5. AC-P02-S03-05: [e2e] Given settings changed during the guest session, then the user is offered to keep them in the profile.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S03-01 | e2e | Verifies AC-P02-S03-01. [e2e] Given a guest session with requests, history and open tabs, when the guest creates a profile, then everything appears in the new profile in one step (re-assigned in one transaction) and the guest session is gone. |
| TC-P02-S03-02 | e2e | Verifies AC-P02-S03-02. [e2e] Given a guest session and an existing profile, when the guest signs in, then a summary of counts per element type is shown, the user chooses the target workspace (existing or new, named after the session date) and resolves each conflict with keep both, replace or skip, or applies one choice to all. |
| TC-P02-S03-03 | integration | Verifies AC-P02-S03-03. Given the move fails midway, then nothing is written, the guest session is kept and the error is shown. |
| TC-P02-S03-04 | integration | Verifies AC-P02-S03-04. Given guest secrets, then after the move they are re-encrypted with the target profile key. |
| TC-P02-S03-05 | e2e | Verifies AC-P02-S03-05. [e2e] Given settings changed during the guest session, then the user is offered to keep them in the profile. |
| TC-P02-S03-06 | unit | Conflict detection by element id then by name within the same parent. |
| TC-P02-S03-07 | unit | Re-assignment plan covers every profile-scoped table (contract test enumerates the schema). |

**Code structure:**

- `modules/profiles/application`: SaveGuestSession use case orchestrating `modules/workspaces` MoveElements and `modules/vault` re-encryption through their public interfaces.
- Renderer: save-session flow (XState) with summary and conflict list.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S03-T01 | Schema-driven list of profile-scoped tables with a contract test. |  |
| P02-S03-T02 | Move plan and conflict detection. |  |
| P02-S03-T03 | Transactional re-assignment and re-encryption. |  |
| P02-S03-T04 | Settings carry-over. |  |
| P02-S03-T05 | UI flow. |  |
| P02-S03-T06 | Tests. |  |

**Dependencies:** P02-S02, P02-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S04 — Local workspaces

**Jira type:** Story (parent: Epic P02)

**BR features:** F-WS-01 Local workspaces

**Functional requirements covered:**

- FR-WS-01-1: Create, rename, edit description, duplicate, delete (with confirmation and typed name), favourite, tag a workspace.
- FR-WS-01-2: Workspace overview page: name, description, readme document (Markdown), pinned document, element counts, recent activity in the workspace.
- FR-WS-01-3: Workspace documents: Markdown documents stored in the workspace, one can be pinned as the overview (Postman "workspace documents").
- FR-WS-01-4: Workspace settings: default environment, theme colours (FR-APP-06-4), folder sync connection (F-IO-04).
- FR-WS-01-5: Move or copy elements between workspaces.
- FR-WS-01-6: Workspace templates as starting points.

**Global rules applied:** GR-22 Work is organised in workspaces. A profile or a guest session has at least one workspace ("My Workspace") that cannot be deleted while it is; GR-23 Every element has a unique identifier, a name, an optional Markdown description, a creation time and a last-modified time.

**User stories (from the BR):**

- US-WS-01-1: As a consultant with several clients, I want one workspace per client, so that I never call the wrong client's API.
- US-WS-01-2: As a user, I want a workspace overview with a readme, so that I remember what the workspace is for.

**Use cases (from the BR):** UC-WS-01

**Acceptance criteria:**

1. AC-P02-S04-01: [e2e] Given the Workspaces menu, then it lists recent and all workspaces with a filter, and Create workspace asks for name, optional description and a template (blank, API testing, API design, mock-first).
2. AC-P02-S04-02: [e2e] Given a workspace, then rename, edit description, duplicate, delete (typing the name to confirm; refused when it is the only one), favourite and tag work.
3. AC-P02-S04-03: [e2e] Given the workspace overview, then it shows name, description, a pinned readme document, element counts and recent activity; workspace documents can be created and one pinned.
4. AC-P02-S04-04: [e2e] Given workspace settings, then default environment and theme colours can be set (folder sync connection is added in P07).
5. AC-P02-S04-05: [e2e] Given elements, then they can be moved or copied to another workspace.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S04-01 | e2e | Verifies AC-P02-S04-01. [e2e] Given the Workspaces menu, then it lists recent and all workspaces with a filter, and Create workspace asks for name, optional description and a template (blank, API testing, API design, mock-first). |
| TC-P02-S04-02 | e2e | Verifies AC-P02-S04-02. [e2e] Given a workspace, then rename, edit description, duplicate, delete (typing the name to confirm; refused when it is the only one), favourite and tag work. |
| TC-P02-S04-03 | e2e | Verifies AC-P02-S04-03. [e2e] Given the workspace overview, then it shows name, description, a pinned readme document, element counts and recent activity; workspace documents can be created and one pinned. |
| TC-P02-S04-04 | e2e | Verifies AC-P02-S04-04. [e2e] Given workspace settings, then default environment and theme colours can be set (folder sync connection is added in P07). |
| TC-P02-S04-05 | e2e | Verifies AC-P02-S04-05. [e2e] Given elements, then they can be moved or copied to another workspace. |
| TC-P02-S04-06 | unit | Workspace invariants: at least one per profile; unique names per profile. |
| TC-P02-S04-07 | unit | Template contents. |

**Code structure:**

- `modules/workspaces/domain`: Workspace, WorkspaceDocument; `application`: Create/Rename/Duplicate/Delete/Favourite/Tag/MoveElements/CopyElements.
- Renderer: workspaces menu, overview page, documents editor (Markdown with preview in an untrusted view).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S04-T01 | Workspace domain and repository. |  |
| P02-S04-T02 | Use cases including move/copy elements. |  |
| P02-S04-T03 | Templates. |  |
| P02-S04-T04 | Menu, overview and documents UI. |  |
| P02-S04-T05 | Tests. |  |

**Dependencies:** P02-S01

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S05 — Save, organise and reuse requests

**Jira type:** Story (parent: Epic P02)

**BR features:** F-REQ-01 Create a request and choose its protocol, F-REQ-08 Save, organise and reuse requests

**Functional requirements covered:**

- FR-REQ-08-1: Save, Save As (copy to another location with a new name).
- FR-REQ-08-2: Autosave setting (FR-APP-07-6).
- FR-REQ-08-3: Copy, Paste, Paste as copy; Ctrl/Cmd+Drag to copy instead of move; Duplicate.
- FR-REQ-08-4: Rename inline (double-click), delete (with undo), move by drag and drop.
- FR-REQ-08-5: Request documentation pane (Markdown description) accessible from the request.
- FR-REQ-08-6: Request info: ID, created, last modified, created by (profile).
- FR-REQ-01-2: "Add request" inside a collection or folder (context menu and hover +).

**Global rules applied:** GR-24 Elements can be renamed, duplicated, moved and deleted; deleted collections go to a Trash from which they can be recovered or permanently de; GR-25 Unsaved changes in an open tab are shown with a marker; autosave (Settings) saves them automatically.

**Non-functional requirements:** NFR-REL-01 No data loss on crash: saved elements are durable (GR-17); unsaved tab content is recoverable after a crash for profiles.

**User stories (from the BR):**

- US-REQ-01-1: As a developer, I want to open a new HTTP request in one click.
- US-REQ-01-2: As a developer of event-driven systems, I want to create WebSocket, Socket.IO, MQTT, Kafka or gRPC requests from the same dialog.
- US-REQ-01-3: As a user, I want to change the type of a request I have not saved yet.
- US-REQ-08-1: As a user, I want to save a request with a name and description into a collection or folder.
- US-REQ-08-2: As a user, I want to copy a request to another collection and paste it.
- US-REQ-08-3: As a user, I want changes saved automatically.

**Use cases (from the BR):** UC-REQ-01, UC-REQ-08

**Acceptance criteria:**

1. AC-P02-S05-01: [e2e] Given an unsaved request, when Ctrl/Cmd+S is pressed, then a dialog asks for name, description and a target in a searchable collection/folder tree with "New collection" and "New folder"; after saving, the tab and sidebar show the breadcrumb.
2. AC-P02-S05-02: [e2e] Given a saved request, then Save As copies it to another place with a new name; Copy, Paste, Paste as copy, Duplicate, Ctrl/Cmd+Drag to copy, rename inline and delete with undo work.
3. AC-P02-S05-03: [e2e] Given "Add request" on a collection or folder, then a request is created inside it.
4. AC-P02-S05-04: [e2e] Given a request, then its documentation pane edits a Markdown description and its Info shows ID, created, last modified, created by.
5. AC-P02-S05-05: Given autosave on, then edits are saved automatically; given it off, the unsaved marker stays until saved.
6. AC-P02-S05-06: Given unsaved tab content of a profile, when the app crashes, then the content is restored on next start (journaled every few seconds and on blur).

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S05-01 | e2e | Verifies AC-P02-S05-01. [e2e] Given an unsaved request, when Ctrl/Cmd+S is pressed, then a dialog asks for name, description and a target in a searchable collection/folder tree with "New collection" and "New folder"; after saving, the tab and sidebar show the breadcrumb. |
| TC-P02-S05-02 | e2e | Verifies AC-P02-S05-02. [e2e] Given a saved request, then Save As copies it to another place with a new name; Copy, Paste, Paste as copy, Duplicate, Ctrl/Cmd+Drag to copy, rename inline and delete with undo work. |
| TC-P02-S05-03 | e2e | Verifies AC-P02-S05-03. [e2e] Given "Add request" on a collection or folder, then a request is created inside it. |
| TC-P02-S05-04 | e2e | Verifies AC-P02-S05-04. [e2e] Given a request, then its documentation pane edits a Markdown description and its Info shows ID, created, last modified, created by. |
| TC-P02-S05-05 | integration | Verifies AC-P02-S05-05. Given autosave on, then edits are saved automatically; given it off, the unsaved marker stays until saved. |
| TC-P02-S05-06 | integration | Verifies AC-P02-S05-06. Given unsaved tab content of a profile, when the app crashes, then the content is restored on next start (journaled every few seconds and on blur). |
| TC-P02-S05-07 | unit | Save target validation and ordering. |
| TC-P02-S05-08 | unit | Undo of delete restores order and children. |
| TC-P02-S05-09 | integration | Journal restore after simulated crash. |

**Code structure:**

- `modules/workspaces/application`: SaveRequest, SaveRequestAs, CopyElements, PasteElements, DeleteElement (with undo record), RenameElement.
- `modules/requests/application`: DraftJournal (periodic persistence of unsaved drafts per profile).
- Renderer: save dialog, sidebar context menus, documentation and info panels.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S05-T01 | Save and Save As with target tree. |  |
| P02-S05-T02 | Clipboard operations and drag copy. |  |
| P02-S05-T03 | Delete with undo. |  |
| P02-S05-T04 | Draft journal and crash restore. |  |
| P02-S05-T05 | Documentation and info panels. |  |
| P02-S05-T06 | Tests. |  |

**Dependencies:** P02-S04, P02-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S06 — Collections and folders

**Jira type:** Story (parent: Epic P02)

**BR features:** F-COL-01 Create and configure a collection, F-COL-02 Folders and organisation, F-COL-03 Collection overview

**Functional requirements covered:**

- FR-COL-01-1: Collection tabs: Overview (description, details, tags, status), Authorization (F-AUTH-01), Scripts (F-SCR-01), Variables (F-VAR-04), Runs (F-RUN-03), Settings (default behaviours inherited by requests).
- FR-COL-01-2: Empty collection hint with "Add a request".
- FR-COL-01-3: Collection context menu: Run, Share/Export, Rename, Duplicate, Delete, Add request, Add folder, Generate specification, Create mock server, View documentation, Monitor (Deferred), Fork (Deferred), Pin environment.
- FR-COL-02-1: Folders nested to any depth with Overview (description), Authorization, Scripts.
- FR-COL-02-2: Drag and drop requests and folders within and across collections; keyboard move.
- FR-COL-02-3: Sort children (manual order, name A–Z, method), collapse/expand all.
- FR-COL-02-4: Move an existing request to a different collection; save a history entry into a folder.
- FR-COL-02-5: Sidebar shows method badge per request and protocol icon for non-HTTP.
- FR-COL-03-1: Overview tab: editable description (Markdown), "View complete documentation" link, details (created, last modified, number of requests, ID), tags and status, recent runs with result, linked specification and mocks.

**Global rules applied:** GR-23 Every element has a unique identifier, a name, an optional Markdown description, a creation time and a last-modified time.

**Non-functional requirements:** NFR-PERF-01 Cold start to a usable window in under 3 seconds on a typical developer laptop with a database of 10,000 requests.; NFR-PERF-02 Opening a request tab, switching tabs and switching environments respond in under 100 ms.

**User stories (from the BR):**

- US-COL-01-1: As a developer, I want one collection per API with its auth, variables and scripts defined once.
- US-COL-01-2: As a tester, I want collection-level tests that run after every request.
- US-COL-02-1: As a developer, I want folders per resource so that a large API stays navigable.
- US-COL-02-2: As a developer, I want to drag requests between folders.
- US-COL-03-1: As a new team member, I want the collection overview to explain the API and show its recent runs.

**Use cases (from the BR):** UC-COL-01, UC-COL-02, UC-COL-03

**Acceptance criteria:**

1. AC-P02-S06-01: [e2e] Given New > Collection, then a collection is created with an inline name and opens with tabs Overview, Authorization, Scripts, Variables, Runs, Settings (tabs that belong to later epics show their empty state until then); an empty collection shows "Add a request".
2. AC-P02-S06-02: [e2e] Given a collection, then the context menu offers Run, Share/Export, Rename, Duplicate, Delete, Add request, Add folder, Generate specification, Create mock server, View documentation, Pin environment (actions of later epics are hidden until delivered, GR-30 style).
3. AC-P02-S06-03: [e2e] Given folders, then they nest to any depth with Overview, Authorization and Scripts; drag and drop moves requests and folders within and across collections; keyboard move works; sort by manual order, name or method; collapse/expand all; method badges per request and protocol icons.
4. AC-P02-S06-04: [e2e] Given the Overview tab, then it shows editable description, "View complete documentation", details (created, modified, request count, ID), tags and status, recent runs and linked specification and mocks (when they exist).
5. AC-P02-S06-05: Given a database with 10,000 requests in 200 collections, then the app starts to a usable window in under 3 seconds and expanding a collection of 1,000 requests renders in under 100 ms.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S06-01 | e2e | Verifies AC-P02-S06-01. [e2e] Given New > Collection, then a collection is created with an inline name and opens with tabs Overview, Authorization, Scripts, Variables, Runs, Settings (tabs that belong to later epics show their empty state until then); an empty collection shows "Add a request". |
| TC-P02-S06-02 | e2e | Verifies AC-P02-S06-02. [e2e] Given a collection, then the context menu offers Run, Share/Export, Rename, Duplicate, Delete, Add request, Add folder, Generate specification, Create mock server, View documentation, Pin environment (actions of later epics are hidden until delivered, GR-30 style). |
| TC-P02-S06-03 | e2e | Verifies AC-P02-S06-03. [e2e] Given folders, then they nest to any depth with Overview, Authorization and Scripts; drag and drop moves requests and folders within and across collections; keyboard move works; sort by manual order, name or method; collapse/expand all; method badges per request and protocol icons. |
| TC-P02-S06-04 | e2e | Verifies AC-P02-S06-04. [e2e] Given the Overview tab, then it shows editable description, "View complete documentation", details (created, modified, request count, ID), tags and status, recent runs and linked specification and mocks (when they exist). |
| TC-P02-S06-05 | perf | Verifies AC-P02-S06-05. Given a database with 10,000 requests in 200 collections, then the app starts to a usable window in under 3 seconds and expanding a collection of 1,000 requests renders in under 100 ms. |
| TC-P02-S06-06 | unit | Tree invariants: no cycles, explicit order, move between collections keeps ids. |
| TC-P02-S06-07 | integration | Element order table updates in one transaction for drag and drop. |

**Code structure:**

- `modules/workspaces/domain`: Collection, Folder, ElementTree with ordering; `application`: CreateCollection, AddFolder, MoveNode, SortChildren.
- Renderer: Collections sidebar (virtualised tree), collection tabs container, overview page.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S06-T01 | Collection and folder domain with tree invariants. |  |
| P02-S06-T02 | Migration and repositories with order table. |  |
| P02-S06-T03 | Use cases for tree operations. |  |
| P02-S06-T04 | Sidebar tree with drag and drop and keyboard moves. |  |
| P02-S06-T05 | Collection tabs and overview. |  |
| P02-S06-T06 | Startup and tree performance benchmark with seeded database. |  |
| P02-S06-T07 | Tests. |  |

**Dependencies:** P02-S04

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S07 — Examples

**Jira type:** Story (parent: Epic P02)

**BR features:** F-EX-01 Examples, F-RES-05 Save and clear responses

**Functional requirements covered:**

- FR-EX-01-1: Create from a response or from scratch; edit, rename, duplicate, delete.
- FR-EX-01-2: "Try" an example: open its request in a new tab and send it.
- FR-EX-01-3: Example response: status code, headers, body with format selector; example request: full request fields.
- FR-EX-01-4: Examples are shown in documentation (F-DOC-01) and used by mock servers (F-MOCK-01, F-MOCK-02).
- FR-EX-01-5: Example-specific documentation (description per example).
- FR-RES-05-1: Save Response > Save as example (F-EX-01).

**User stories (from the BR):**

- US-EX-01-1: As a developer, I want to save a real response as an example of the request.
- US-EX-01-2: As a designer, I want to write an example by hand before the API exists, so that a mock can return it.
- US-EX-01-3: As a writer, I want examples to appear in the documentation.
- US-RES-05-1: As a developer, I want to save a response as an example.
- US-RES-05-2: As a developer, I want to save a binary response to a file.

**Use cases (from the BR):** UC-EX-01, UC-RES-05

**Acceptance criteria:**

1. AC-P02-S07-01: [e2e] Given a response, when Save Response > Save as example is chosen, then an example with the request and response is created under the request.
2. AC-P02-S07-02: [e2e] Given "Add example", then an example opens with the request data; the user edits the example request (URL, params, headers, body) and response (status code, headers, body with format selector), names and saves it.
3. AC-P02-S07-03: [e2e] Given an example, then edit, rename, duplicate, delete and Try (open its request in a new tab and send) work; an example has its own description.
4. AC-P02-S07-04: Given examples, then documentation (P14) and mock servers (P13) can read them through the public interface.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S07-01 | e2e | Verifies AC-P02-S07-01. [e2e] Given a response, when Save Response > Save as example is chosen, then an example with the request and response is created under the request. |
| TC-P02-S07-02 | e2e | Verifies AC-P02-S07-02. [e2e] Given "Add example", then an example opens with the request data; the user edits the example request (URL, params, headers, body) and response (status code, headers, body with format selector), names and saves it. |
| TC-P02-S07-03 | e2e | Verifies AC-P02-S07-03. [e2e] Given an example, then edit, rename, duplicate, delete and Try (open its request in a new tab and send) work; an example has its own description. |
| TC-P02-S07-04 | integration | Verifies AC-P02-S07-04. Given examples, then documentation (P14) and mock servers (P13) can read them through the public interface. |
| TC-P02-S07-05 | unit | Example model validation (status code range, headers). |

**Code structure:**

- `modules/workspaces/domain`: Example; `application`: CreateExample, CreateExampleFromResponse, TryExample.
- Renderer: example editor.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S07-T01 | Example domain and storage. |  |
| P02-S07-T02 | Save from response and create from scratch. |  |
| P02-S07-T03 | Example editor and Try. |  |
| P02-S07-T04 | Tests. |  |

**Dependencies:** P02-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S08 — Changelog, revert, trash and recovery

**Jira type:** Story (parent: Epic P02)

**BR features:** F-COL-04 Changelog, revert, trash and recovery

**Functional requirements covered:**

- FR-COL-04-1: Changelog: each save recorded with time, profile, element changed, diff (hideable).
- FR-COL-04-2: Revert collection to a changelog point (creates a new change).
- FR-COL-04-3: Trash: deleted collections (and other elements) listed with deletion date; recover; permanently delete; retention period setting (default 30 days).

**Global rules applied:** GR-24 Elements can be renamed, duplicated, moved and deleted; deleted collections go to a Trash from which they can be recovered or permanently de; GR-17 Element changes are written transactionally: a crash never leaves a half-written element.

**User stories (from the BR):**

- US-COL-04-1: As a user, I want to see the history of changes to a collection with diffs.
- US-COL-04-2: As a user, I want to restore the collection to an earlier state.
- US-COL-04-3: As a user, I want to recover a collection I deleted last week.

**Use cases (from the BR):** UC-COL-04

**Acceptance criteria:**

1. AC-P02-S08-01: [e2e] Given changes to a collection, then the Changelog lists each save with time, profile, element and a hideable diff.
2. AC-P02-S08-02: [e2e] Given a changelog entry, when Revert to here is chosen, then the collection returns to that state as a new change.
3. AC-P02-S08-03: [e2e] Given a deleted collection, then Trash lists it with the deletion date; Recover restores it; Permanently delete removes it; items older than the retention period (default 30 days, setting) are purged.
4. AC-P02-S08-04: Given any command, then its changelog entry, undo record and change notice are written in the same transaction as the change.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S08-01 | e2e | Verifies AC-P02-S08-01. [e2e] Given changes to a collection, then the Changelog lists each save with time, profile, element and a hideable diff. |
| TC-P02-S08-02 | e2e | Verifies AC-P02-S08-02. [e2e] Given a changelog entry, when Revert to here is chosen, then the collection returns to that state as a new change. |
| TC-P02-S08-03 | e2e | Verifies AC-P02-S08-03. [e2e] Given a deleted collection, then Trash lists it with the deletion date; Recover restores it; Permanently delete removes it; items older than the retention period (default 30 days, setting) are purged. |
| TC-P02-S08-04 | integration | Verifies AC-P02-S08-04. Given any command, then its changelog entry, undo record and change notice are written in the same transaction as the change. |
| TC-P02-S08-05 | unit | Diff generation for element JSON. |
| TC-P02-S08-06 | unit | Revert produces the expected tree. |
| TC-P02-S08-07 | unit | Retention purge. |

**Code structure:**

- `modules/workspaces/application`: command handler wrapper writing ChangelogEntry and UndoRecord via the unit of work; Revert, Recover, PurgeTrash.
- Renderer: changelog panel (right sidebar), Trash view (footer).

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S08-T01 | Changelog and undo records in the unit of work. |  |
| P02-S08-T02 | Diff and revert. |  |
| P02-S08-T03 | Trash with recovery and retention. |  |
| P02-S08-T04 | UI. |  |
| P02-S08-T05 | Tests. |  |

**Dependencies:** P02-S06

**Risks and spikes:** OD-10 (retention default).

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S09 — Tags and status of collections

**Jira type:** Story (parent: Epic P02)

**BR features:** F-COL-05 Tags and status

**Functional requirements covered:**

- FR-COL-05-1: Tags (free text, colour) on collections; filter sidebar by tag.
- FR-COL-05-2: Status (for example Draft, In review, Stable, Deprecated) on collections; shown in overview and sidebar.

**User stories (from the BR):**

- US-COL-05-1: As a user, I want to filter collections by tag.
- US-COL-05-2: As an API owner, I want to mark a collection as deprecated.

**Use cases (from the BR):** UC-COL-05

**Acceptance criteria:**

1. AC-P02-S09-01: [e2e] Given a collection, then free-text coloured tags can be added and removed and the sidebar filters by tag.
2. AC-P02-S09-02: [e2e] Given a collection, then status Draft, In review, Stable or Deprecated is set and shown in the overview and the sidebar.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S09-01 | e2e | Verifies AC-P02-S09-01. [e2e] Given a collection, then free-text coloured tags can be added and removed and the sidebar filters by tag. |
| TC-P02-S09-02 | e2e | Verifies AC-P02-S09-02. [e2e] Given a collection, then status Draft, In review, Stable or Deprecated is set and shown in the overview and the sidebar. |
| TC-P02-S09-03 | unit | Tag normalisation and filter. |

**Code structure:**

- `modules/workspaces/domain`: Tag, CollectionStatus; repository; sidebar filter.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S09-T01 | Tags and status model. |  |
| P02-S09-T02 | UI in overview and sidebar filter. |  |
| P02-S09-T03 | Tests. |  |

**Dependencies:** P02-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S10 — Home and recent work

**Jira type:** Story (parent: Epic P02)

**BR features:** F-APP-10 Home and recent work

**Functional requirements covered:**

- FR-APP-10-1: Home shows recent elements, recent runs with their result, workspaces, and quick actions (new request, import, new collection).
- FR-APP-10-2: "Needs your attention": failed scheduled runs, mocks that stopped with errors, folder-sync conflicts.

**User stories (from the BR):**

- US-APP-10-1: As a returning user, I want to see my recent elements and continue where I left off.

**Use cases (from the BR):** UC-APP-10

**Acceptance criteria:**

1. AC-P02-S10-01: [e2e] Given Home, then it shows recent elements, recent runs with result (when runs exist), workspaces and quick actions (new request, import, new collection).
2. AC-P02-S10-02: [e2e] Given failed scheduled runs, mocks stopped with errors or folder-sync conflicts (when those features exist), then "Needs your attention" lists them with links.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S10-01 | e2e | Verifies AC-P02-S10-01. [e2e] Given Home, then it shows recent elements, recent runs with result (when runs exist), workspaces and quick actions (new request, import, new collection). |
| TC-P02-S10-02 | e2e | Verifies AC-P02-S10-02. [e2e] Given failed scheduled runs, mocks stopped with errors or folder-sync conflicts (when those features exist), then "Needs your attention" lists them with links. |
| TC-P02-S10-03 | unit | Recent elements ordering and limit. |

**Code structure:**

- `modules/workspaces/application`: RecentActivityQuery fed by domain events; Home view in the renderer.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S10-T01 | Recent activity model from events. |  |
| P02-S10-T02 | Home view. |  |
| P02-S10-T03 | Tests. |  |

**Dependencies:** P02-S06

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S11 — Manage a profile

**Jira type:** Story (parent: Epic P02)

**BR features:** F-ACC-05 Manage a profile

**Functional requirements covered:**

- FR-ACC-05-1: Edit display name, username (unique), avatar, "about me" text.
- FR-ACC-05-2: Change password (requires the current password; re-encrypts the profile key).
- FR-ACC-05-3: Regenerate the recovery key.
- FR-ACC-05-4: Delete profile after typing the username to confirm; all of its data is removed from the database.
- FR-ACC-05-5: Export profile to an encrypted archive file and import it on another installation (requires the profile password).
- FR-ACC-05-6: List of active app sessions of the profile (windows, CLI sessions) with the ability to end them.

**User stories (from the BR):**

- US-ACC-05-1: As a user, I want to change my display name, avatar and password.
- US-ACC-05-2: As a user leaving a shared computer, I want to delete my profile and all its data.
- US-ACC-05-3: As a user moving to another computer, I want to export my whole profile and import it there.

**Use cases (from the BR):** UC-ACC-05

**Acceptance criteria:**

1. AC-P02-S11-01: [e2e] Given Profile settings, then display name, username (unique), avatar and "about me" can be edited.
2. AC-P02-S11-02: [e2e] Given Change password with the current password, then only the data key wrap changes and the profile opens with the new password.
3. AC-P02-S11-03: [e2e] Given Regenerate recovery key, then a new key is shown once and the old one stops working.
4. AC-P02-S11-04: [e2e] Given Delete profile, when the username is typed to confirm, then all of the profile's data is removed (secure delete).
5. AC-P02-S11-05: [e2e] Given Export profile, then an encrypted archive is written; importing it on another installation with the password recreates the profile.
6. AC-P02-S11-06: [e2e] Given active sessions, then app windows and CLI sessions of the profile are listed and can be ended.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S11-01 | e2e | Verifies AC-P02-S11-01. [e2e] Given Profile settings, then display name, username (unique), avatar and "about me" can be edited. |
| TC-P02-S11-02 | e2e | Verifies AC-P02-S11-02. [e2e] Given Change password with the current password, then only the data key wrap changes and the profile opens with the new password. |
| TC-P02-S11-03 | e2e | Verifies AC-P02-S11-03. [e2e] Given Regenerate recovery key, then a new key is shown once and the old one stops working. |
| TC-P02-S11-04 | e2e | Verifies AC-P02-S11-04. [e2e] Given Delete profile, when the username is typed to confirm, then all of the profile's data is removed (secure delete). |
| TC-P02-S11-05 | e2e | Verifies AC-P02-S11-05. [e2e] Given Export profile, then an encrypted archive is written; importing it on another installation with the password recreates the profile. |
| TC-P02-S11-06 | e2e | Verifies AC-P02-S11-06. [e2e] Given active sessions, then app windows and CLI sessions of the profile are listed and can be ended. |
| TC-P02-S11-07 | unit | Password change re-wraps without touching field ciphertexts. |
| TC-P02-S11-08 | integration | Export/import archive round trip. |
| TC-P02-S11-09 | integration | Delete leaves no row with the profile id. |

**Code structure:**

- `modules/profiles/application`: UpdateProfile, ChangePassword, RegenerateRecoveryKey, DeleteProfile, ExportProfile, ImportProfile, ListSessions, EndSession.
- Renderer: profile settings pages.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S11-T01 | Profile edits and password change. |  |
| P02-S11-T02 | Recovery key regeneration. |  |
| P02-S11-T03 | Delete with secure delete. |  |
| P02-S11-T04 | Encrypted export/import of a profile. |  |
| P02-S11-T05 | Active sessions list. |  |
| P02-S11-T06 | Tests. |  |

**Dependencies:** P02-S02

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.


---

## Story P02-S12 — Undo after delete

**Jira type:** Story (parent: Epic P02)

**BR features:** F-UX-01 End-user refinements

**Functional requirements covered:**

- FR-UX-01-7: After deleting an element, a message with Undo is shown for 8 seconds.

**User stories (from the BR):**

- US-UX-01-1: As a new user, I want a ready first collection, so that I know what to do on the first minute.
- US-UX-01-2: As a developer, I want undefined variables flagged under the URL, so that I do not send a broken request.
- US-UX-01-3: As a user, I want to see which authorization a request really uses, so that I do not guess.
- US-UX-01-4: As a user, I want to undo a delete at once, so that a slip costs nothing.
- US-UX-01-5: As a tester, I want to see how far a run has gone and how long it will take.

**Use cases (from the BR):** UC-UX-01

**Acceptance criteria:**

1. AC-P02-S12-01: [e2e] Given an element deleted from the sidebar, then a message "Deleted X" with Undo appears for 8 seconds.
2. AC-P02-S12-02: [e2e] Given Undo, then the element returns to its place with its children; after the message disappears, the element is in the Trash or can be restored from the changelog.

**Test cases:**

| ID | Type | Case |
|---|---|---|
| TC-P02-S12-01 | e2e | Verifies AC-P02-S12-01. [e2e] Given an element deleted from the sidebar, then a message "Deleted X" with Undo appears for 8 seconds. |
| TC-P02-S12-02 | e2e | Verifies AC-P02-S12-02. [e2e] Given Undo, then the element returns to its place with its children; after the message disappears, the element is in the Trash or can be restored from the changelog. |
| TC-P02-S12-03 | unit | Undo record restores order and children. |

**Code structure:**

- Toast component in `ui/`; uses the undo records of `modules/workspaces`.

**Sub-tasks:**

| ID | Sub-task | Detail |
|---|---|---|
| P02-S12-T01 | Toast component. |  |
| P02-S12-T02 | Wire delete commands to the toast. |  |
| P02-S12-T03 | Tests. |  |

**Dependencies:** P02-S05

**Out of scope:** anything not listed in the acceptance criteria

**Evidence when done:** merged pull request link; CI run of `make verify` on Windows, macOS and Linux; coverage report (100 percent lines and branches of changed files); test case IDs above all passing; demo performed on macOS with screenshots or terminal output attached to the Jira issue.

