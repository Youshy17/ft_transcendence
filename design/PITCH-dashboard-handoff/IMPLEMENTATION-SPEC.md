# PITCH Dashboard V1 — Implementation Specification

## 1. Scope

Implement the first authenticated-user dashboard overview and its responsive workspace shell.

The existing `/account` route is the expected entry point if repository inspection confirms it is still the authenticated placeholder. Replace that placeholder with the dashboard while preserving its existing access guard.

This milestone does **not** implement:
- Authentication/session restoration.
- Login or registration changes.
- Backend endpoints or database changes.
- Tournament creation or management workflows.
- Team creation/management workflows.
- Player profile editing workflows.
- Admin workspace redesign.
- Notifications backend or real-time updates.

The navigation may show future destinations, but must not pretend their pages or workflows exist.

## 2. Repository-first implementation

Before editing, inspect:
- `frontend/src/App.tsx` and the actual route tree.
- `main.tsx`, current auth state types and `RequireAccess`.
- `SiteLayout` and any existing account-specific layout.
- PITCH V9 homepage components and CSS tokens.
- Account form components, shared logo and account CSS.
- Existing `api/request.ts`, query client and DTO types.
- User-service DTOs/contracts only to understand real user/profile fields and role names.

Do not infer paths, API contracts or role strings from this handoff. The repository is authoritative for existing code.

## 3. Route and layout behavior

- Keep `/account` protected exactly as it is today.
- Do not weaken, bypass or replace `RequireAccess`.
- Do not introduce a fake authenticated session or default member state.
- Use a workspace-specific shell for the authenticated dashboard if necessary; avoid rendering the public homepage navbar/footer inside the dashboard.
- Reuse `PitchLogo` and existing shared UI where appropriate.
- Keep `/`, `/login`, `/register`, `/account/onboarding` and `/admin` behavior unchanged.
- Do not refactor the whole router to make this page easier.

### Visual preview when auth is not connected

The current application may still default to guest because session restoration/auth integration is not implemented. Do not change that for visual review.

If a browser preview is needed, Codex may add a **development-only** preview route/component behind `import.meta.env.DEV`, with an isolated sample fixture. It must:
- Be absent from production route registration/build output.
- Never alter auth state or grant access to `/account`.
- Never be used as a production fallback.
- Be clearly named as a development preview.

If this cannot be done safely within current conventions, do not add it. Use the standalone HTML reference and component-level fixtures/tests instead.

## 4. Component structure

Follow the repository's existing folder and naming conventions. A reasonable decomposition could include:

- `AccountDashboardPage` — protected route page.
- `WorkspaceLayout` — dashboard shell.
- `WorkspaceSidebar` — desktop navigation.
- `WorkspaceTopbar` — notifications and account menu.
- `MobileBottomNavigation` — mobile primary navigation.
- `DashboardWelcome` — greeting and profile prompt.
- `ProfileSummaryCard` — profile/avatar/role summary.
- `DashboardStatCard` — one reusable metric card.
- `UpcomingMatchesPanel` — upcoming fixtures or empty state.
- `RecentActivityPanel` — activity list or empty state.
- `QuickActionsPanel` — actions with real destinations only.

Do not create a component for every tiny wrapper. Keep the implementation readable and reusable.

Use one typed navigation configuration where possible so desktop sidebar and mobile bottom navigation stay consistent. The mobile “More” menu can contain secondary navigation/actions.

## 5. Data model boundary

Create a frontend **view model** for the dashboard only if needed. Keep it distinct from backend DTOs. The view model is a presentation contract, not a claim that the backend exposes a dashboard endpoint.

Potential fields:
- User display name and avatar URL (optional).
- Capability flags derived from the existing session/role mapping (not assigned by the page).
- Optional profile completion information.
- Optional statistics.
- Optional upcoming matches.
- Optional recent activities.
- Optional teams.
- Optional notifications.

Use precise TypeScript types. Avoid `any`.

Do not fabricate an aggregate endpoint such as `/api/dashboard`, `/api/stats` or `/api/notifications`. Do not make network requests for data whose endpoint/auth contract is not confirmed.

For the presentation layer:
- Use a typed fixture only in tests or an isolated development preview.
- The real protected route must not silently display the fixture as if it belongs to the logged-in user.
- If no real data source is available, show a neutral integration/loading/empty state rather than fabricated personal data.
- Do not display false statistics or sample notifications in production.

## 6. Navigation and permissions

- Overview is the active page.
- Tournaments, My teams, Player profile and Settings should link only to routes that actually exist.
- For destinations not implemented yet, keep the visual navigation item clearly marked “Coming soon” and non-navigating/disabled; do not create speculative URLs.
- Create tournament is visible to all registered users as an entry point to the future organizer onboarding flow. Wire it only if a real route/flow already exists; otherwise make its not-yet-available state explicit.
- Organizer tools are shown only when the existing authenticated user/session data confirms the required capability.
- A user may have player and organizer capabilities simultaneously. Do not force a mode switch or hide player features when organizer features are available.
- Never grant roles locally when a user clicks Create tournament. Backend authorization remains authoritative.
- Keep admin functionality in the separate admin workspace.

## 7. Header interactions

**Notifications**
- Use an accessible button with an appropriate label.
- If an existing notification data source exists, use it.
- Otherwise do not invent API calls or fake notifications. A neutral empty/not-connected presentation is acceptable for the visual preview.

**Account avatar**
- Show the actual avatar if available; otherwise show initials.
- Dropdown items must use existing routes/actions only.
- Do not add a fake logout action. Use an existing logout callback only if one is present.

## 8. Styling and libraries

- Reuse the actual PITCH V9 CSS variables/tokens and font setup.
- Continue using pure CSS; do not introduce Tailwind or another styling framework.
- Use the already-installed `lucide-react` package.
- Preserve the existing TanStack Query provider, React Hook Form/Zod setup and API helper. This dashboard does not require new forms.
- No new dependencies.
- Avoid global CSS changes that could affect the homepage or account forms.
- Prefer dashboard-scoped class names and styles.

## 9. Mobile bottom navigation

This is a required part of the task, not an optional responsive fallback.

- At the mobile breakpoint, desktop sidebar is hidden.
- A fixed bottom bar provides Overview, Tournaments, Teams, Profile and More.
- Use icons plus short labels.
- Use `aria-current="page"` on the active route when applicable.
- Use accessible button/link semantics; do not use clickable generic `div` elements.
- At least 44 px touch targets.
- Add `padding-bottom` to the page content and respect `env(safe-area-inset-bottom)`.
- “More” opens an accessible menu/bottom sheet. It must close on Escape and after choosing an item; manage focus sensibly.
- Ensure it does not obscure page content or overlap browser controls.

## 10. Quality requirements

- TypeScript strictness preserved.
- No duplicated design tokens.
- No dead links.
- No browser console errors.
- Accessible labels, focus indicators, keyboard operation and sensible heading hierarchy.
- No horizontal overflow at 320 px.
- Preserve homepage and account-form appearance.
- No commit or push.
