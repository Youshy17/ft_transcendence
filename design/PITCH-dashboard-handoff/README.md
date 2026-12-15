# PITCH Dashboard V1 — Codex Handoff

**Purpose:** implement the first authenticated-user workspace overview for PITCH.

**Design status:** approved direction. Desktop uses a light left sidebar; mobile transforms that navigation into a fixed bottom bar. The top bar contains notifications and the account avatar only—no search field.

## Source of truth

Use these in this order:

1. **The existing repository** is authoritative for architecture, route names, component conventions, actual CSS tokens, fonts, image assets, DTOs and available services.
2. `DESIGN-BRIEF.md` is authoritative for the approved visual direction and responsive behavior.
3. `IMPLEMENTATION-SPEC.md` defines the frontend scope and component expectations.
4. `DATA-AND-INTEGRATION.md` defines what may and may not be assumed about backend data and authentication.
5. `ACCEPTANCE.md` is the completion checklist.
6. `reference/dashboard-reference.html` is a self-contained visual reference. Open it in a browser and resize it to see the desktop sidebar transform into the mobile bottom navigation.

If the reference HTML and the repository differ, **do not copy the reference's standalone CSS into the application**. Reuse the project's real PITCH V9 tokens, fonts, components and CSS conventions.

## Files in this package

- `DESIGN-BRIEF.md` — visual system, page hierarchy, desktop and mobile behavior.
- `IMPLEMENTATION-SPEC.md` — route, layout, components, navigation and accessibility expectations.
- `DATA-AND-INTEGRATION.md` — view-model boundaries, role/capability rules, mock-data restrictions and current integration blockers.
- `ACCEPTANCE.md` — functional, visual, responsive and verification checklist.
- `CODEX-PROMPT.md` — complete implementation prompt to paste into Codex.
- `reference/dashboard-reference.html` — responsive visual reference; no external assets or network requests.

## How to use

1. Extract this folder into the repository, preferably under `design/PITCH-dashboard-handoff/`, without overwriting existing files.
2. Open `reference/dashboard-reference.html` in a browser if you want to inspect the layout.
3. Paste `CODEX-PROMPT.md` into Codex while it is working in the `ft_transcendence` repository.
4. Ask Codex to inspect the repository first and preserve the current working tree. Do not ask it to commit or push.

## Scope

This is a **frontend dashboard UI milestone**, not an authentication or backend integration milestone. It must preserve the existing homepage and account forms. No backend, infrastructure, database, authentication contract, new dependency or production mock-session changes are authorized by this handoff.
