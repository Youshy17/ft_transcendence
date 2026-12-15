# PITCH Dashboard V1 — Acceptance Checklist

## A. Design consistency

- [ ] A01 — Dashboard clearly belongs to PITCH and visually matches the V9 homepage/account forms.
- [ ] A02 — Existing fonts, CSS tokens, logo and icon library are reused.
- [ ] A03 — Light ivory/white surfaces dominate.
- [ ] A04 — Green is subtle: icons, selected states, small headings and key actions.
- [ ] A05 — No large dark-green panels or unnecessary gradients.
- [ ] A06 — Top bar contains notifications and account avatar only; no search bar.

## B. Desktop layout

- [ ] B01 — Permanent light left sidebar with logo and grouped navigation.
- [ ] B02 — Active Overview item has a subtle lime/green selected treatment.
- [ ] B03 — Main content has clear hierarchy and balanced spacing.
- [ ] B04 — Welcome/profile, stats, upcoming matches, activity and quick actions are composed sensibly.
- [ ] B05 — Cards use restrained radius, borders and shadows.
- [ ] B06 — Public homepage navbar/footer are not accidentally duplicated inside the workspace.

## C. Mobile layout

- [ ] C01 — At the mobile breakpoint, desktop sidebar is hidden.
- [ ] C02 — Primary navigation becomes a fixed bottom bar, not a drawer.
- [ ] C03 — Bottom bar contains Overview, Tournaments, Teams, Profile and More.
- [ ] C04 — Each item has an icon and short readable label.
- [ ] C05 — More opens an accessible secondary menu/bottom sheet.
- [ ] C06 — Touch targets are at least 44 × 44 px.
- [ ] C07 — Safe-area inset is respected.
- [ ] C08 — Page content has sufficient bottom padding and is never obscured by the bar.
- [ ] C09 — No horizontal overflow at 320 px or 360 px.
- [ ] C10 — Cards stack cleanly and text/buttons remain readable.

## D. Data and behavior

- [ ] D01 — Dashboard route remains protected by the existing access guard.
- [ ] D02 — No fake authenticated state or auth bypass is introduced.
- [ ] D03 — Organizer tools appear only when actual capability data confirms access.
- [ ] D04 — Player and organizer capabilities can coexist.
- [ ] D05 — Create tournament does not grant a role locally.
- [ ] D06 — No speculative route paths or API endpoints are added.
- [ ] D07 — No fake user, team, match, activity, statistic or notification data appears in production.
- [ ] D08 — Empty states are useful and do not display misleading zeroes.
- [ ] D09 — Avatar has a robust initials fallback.
- [ ] D10 — Account and notification controls are keyboard-accessible.

## E. Architecture and regression

- [ ] E01 — Existing React Router architecture is preserved.
- [ ] E02 — Existing `RequireAccess`, auth types, `requestJson` and QueryClient are not bypassed or replaced.
- [ ] E03 — No backend, Docker, database or infrastructure changes.
- [ ] E04 — No new dependencies.
- [ ] E05 — Homepage composition, navigation and mock tournament data remain unchanged.
- [ ] E06 — Login, registration and onboarding pages remain visually and functionally unchanged.
- [ ] E07 — CSS changes are scoped and do not leak into existing pages.
- [ ] E08 — No credentials or tokens are persisted in browser storage.

## F. Verification

- [ ] F01 — TypeScript typecheck passes.
- [ ] F02 — ESLint passes.
- [ ] F03 — Production build passes.
- [ ] F04 — `git diff --check` passes.
- [ ] F05 — Existing tests pass; do not claim tests that are not configured.
- [ ] F06 — If browser tooling is available, inspect 1440 px desktop and 390 px mobile; also check 320 px.
- [ ] F07 — If browser tooling is unavailable, state that visual verification was not run.
- [ ] F08 — Working tree review confirms only intended frontend files changed.
- [ ] F09 — No commit or push performed.

## Required final report

Codex should report:
1. What was implemented.
2. Changed files grouped by page/layout/components/styles.
3. Desktop and mobile behavior, especially the bottom navigation.
4. How real data/auth was kept separate from preview fixtures.
5. Any routes intentionally left “Coming soon”.
6. Verification results with PASS/BLOCKED/NOT RUN—never overstate evidence.
7. Remaining blockers or decisions, if any.
