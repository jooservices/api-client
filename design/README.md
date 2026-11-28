# Design

The clickable UI prototype of API Client is `design/prototype.html` (one file, plain HTML, CSS and JavaScript, no backend, sample data). It is attached to this page.

## How to use it

Open the file in a browser. The **Prototype map** button lists 77 screens grouped by epic; every screen is also reachable by its hash, for example `prototype.html#request-auth`. Light and dark themes follow the operating system; Settings > Themes switches them.

## What it covers

| Group | Screens |
|---|---|
| Improvements (end-user review) | Getting started collection, compact guest chip, footer with Tools menu, response tree, undo after delete, settings search, runner progress, shortcut hints, production protection, compare with previous response |
| Entry and profiles | Start screen, create profile, sign in, close guest session, save guest work, profile, workspace overview, Home |
| Requests | Params, Authorization (all 14 types), Headers with generated headers, Body (6 modes), Scripts with snippets and test results, request Settings, New dialog, code snippet panel, variables in request, cookies, Console, history compare |
| Collections and variables | Collection overview, changelog and revert, Trash, example editor, environment editor, globals, dynamic variables |
| Network and secrets | Vault, secret detection warning, Settings (General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update, About), search and command palette, find and replace |
| Runs and data | Runner, run results, CLI output, performance test, scheduled runs, datasets, data request |
| Import, export, Git | Import, Export, folder sync with Git |
| Protocols | GraphQL, gRPC, WebSocket, Socket.IO, MQTT, Kafka, MCP, webhook listener |
| Mocks, design, documentation | Mock server, code mock with scenarios, simulation, specification editor, visual editor, documentation |
| Capture, flows, release | Capture proxy, embedded browser, Flows canvas, editor extension, About and updates, troubleshooting |

## Design rules taken from the prototype

- Layout: header, element rail and list on the left, tabbed workbench in the centre, context tools on the right, footer with status and tools.
- Colour: one teal accent; semantic colours only for success, warning, error and information; method colours with text labels; protected environments in red.
- Typography: IBM Plex Sans for the interface and IBM Plex Mono for code, URLs and data.
- Every screen has light and dark tokens, keyboard access, visible focus and no colour-only meaning.
