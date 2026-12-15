# Codex Task — Implement PITCH Dashboard V1

You are working in the existing `ft_transcendence` repository. Implement the first authenticated-user dashboard UI using the attached handoff package.

## Read first

Read every file in this handoff folder:
- `README.md`
- `DESIGN-BRIEF.md`
- `IMPLEMENTATION-SPEC.md`
- `DATA-AND-INTEGRATION.md`
- `ACCEPTANCE.md`
- `reference/dashboard-reference.html`

Then inspect the actual repository before editing. At minimum inspect:
- `frontend/src/App.tsx` and the route tree.
- `main.tsx`, auth state/types, `RequireAccess` and `SiteLayout`.
- Existing PITCH V9 homepage components/styles/tokens and account form components/styles.
- `PitchLogo`, existing icon usage, `api/request.ts`, QueryClient and relevant frontend DTOs.
- User-service DTOs/role definitions only to understand existing contracts.

Do not assume file paths or route names from the handoff without verifying them. Preserve all existing uncommitted work.

## Product/design objective

Build one personal workspace for a registered user who may be a player, an organizer, or both. Keep the approved PITCH V9 identity.

### Desktop
- Permanent **light** left sidebar.
- Ivory/white surfaces, dark readable text.
- Green mostly for icons, small headings and selected states.
- Lime used sparingly for active navigation and primary actions.
- Top bar has only notification bell and account avatar/dropdown.
- **Do not add a search bar.**
- Main dashboard has a welcome area, optional profile summary/completion, data-backed statistics, upcoming matches, recent activity and quick actions.
- Avoid large dark-green panels and heavy decoration.

### Mobile
This is mandatory:
- Hide the desktop sidebar.
- Replace it with a **fixed bottom navigation bar**.
- Five primary items: Overview, Tournaments, Teams, Profile and More.
- Each has an icon and a short label.
- More opens an accessible secondary menu/bottom sheet for secondary destinations/actions.
- Keep notification bell and account avatar in the top bar.
- Respect safe-area inset, use at least 44 × 44 px touch targets, and add page bottom padding so content is never hidden behind the bar.
- Do not turn the mobile sidebar into a slide-out drawer.

Use `reference/dashboard-reference.html` for layout and responsive behavior. It is a visual guide, not production code. Do not copy its standalone CSS into the app.

## Architecture constraints

- Replace the existing authenticated `/account` placeholder only if repository inspection confirms this route is still the correct entry point.
- Preserve its current `RequireAccess` protection.
- Do not weaken access guards, bypass auth, invent a session, or change the default guest state.
- The current auth integration is not ready. Do not implement authentication/session restoration as part of this task.
- Do not modify backend services, Docker, database, infrastructure, JWT logic or API contracts.
- Do not invent endpoints such as `/api/dashboard`, `/api/notifications` or `/api/stats`.
- Do not call APIs whose endpoint and authentication contract are not confirmed.
- Reuse existing React Router, TypeScript, pure CSS, `lucide-react`, TanStack Query setup, `requestJson` and existing project conventions. Do not add dependencies.
- Keep the public homepage, login, registration and onboarding designs unchanged.
- Avoid broad router/layout refactors.

## Data and roles

Create a frontend-only typed dashboard view model if needed. Keep it separate from backend DTOs. The model may describe display name/avatar, capability flags, optional statistics, matches, teams, activity and notifications.

- Never treat this view model as a backend API contract.
- No fabricated user statistics, matches, activities, notifications or teams in production.
- Use sample data only in tests or a clearly isolated development preview.
- If the real protected route has no connected data source yet, show an honest neutral loading/empty/integration state rather than demo data.
- Organizer tools must be conditional on actual permission/capability data from the existing session layer. Do not guess role names.
- Player and organizer capabilities can coexist.
- Create tournament may be visible as an entry point to future organizer onboarding, but clicking it must not grant permissions. Connect it only if a real route/flow already exists; otherwise mark it clearly as coming soon/non-interactive.
- Use existing routes only. Do not invent URLs for pages not implemented yet. Keep unavailable destinations visible but clearly disabled/“Coming soon” if that is the cleanest design.
- Account menu and logout behavior must use existing real routes/callbacks only.

## Preview requirement

The current app may still default to guest because the auth provider/session lifecycle is not integrated. Do not change this to make the dashboard visible.

If necessary and safe, create a development-only dashboard preview route/component guarded by `import.meta.env.DEV`, using an isolated sample fixture. Ensure it is absent from production route registration/build and never changes `/account` access. If this is not straightforward with the existing architecture, do not add a preview route; use component fixtures and the supplied HTML reference.

## Implementation expectations

1. Build a workspace shell with desktop sidebar, top bar and mobile bottom navigation.
2. Use one shared typed navigation configuration for desktop/mobile where practical.
3. Implement the dashboard content panels with reusable, reasonably sized components.
4. Implement honest empty states and avatar initials fallback.
5. Add accessible labels, keyboard behavior, focus rings, `aria-current` and Escape handling for menus.
6. Scope CSS to dashboard components. Reuse existing CSS tokens/fonts; do not alter global styles unnecessarily.
7. Preserve the public `SiteLayout` behavior and do not render its public navbar/footer inside the workspace if the dashboard needs its own shell.

## Verification

Run:
- TypeScript typecheck.
- ESLint.
- Production build.
- `git diff --check`.
- Existing relevant tests.

If browser tooling is available, inspect desktop 1440 px, mobile 390 px and narrow mobile 320 px. Verify that the bottom bar does not overlap content. If browser tooling is unavailable, say so explicitly; do not claim visual checks were completed.

Review the working tree for unintended changes. Do not commit or push.

## Final response

Provide a concise but complete report:
- Summary of the dashboard implementation.
- Changed files.
- Desktop sidebar and mobile bottom navigation behavior.
- How role/capability visibility is handled.
- Which navigation destinations remain unavailable/Coming soon.
- Confirmation that no auth/backend behavior was fabricated.
- Verification results, separating PASS, BLOCKED and NOT RUN.
- Any remaining issues.

Follow `ACCEPTANCE.md` item by item. Do not expand the scope beyond this dashboard milestone.
