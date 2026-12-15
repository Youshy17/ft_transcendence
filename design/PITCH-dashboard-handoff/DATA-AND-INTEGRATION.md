# PITCH Dashboard V1 — Data and Integration Boundaries

## 1. Why this document exists

The dashboard UI can be built before authentication integration is complete. However, the UI must not pretend that sample data is real or assume backend contracts that have not been agreed.

## 2. Current known constraints

The latest frontend audit reported:
- The mounted application currently defaults to guest because no real auth state/session provider is supplied to the app.
- Auth-service and user-service JWT contracts are incompatible (signing algorithm, issuer and role representation/vocabulary).
- Session restoration, refresh and revocation behavior are not agreed.
- Registration currently does not return an access token.
- `/api/users/me` currently does not distinguish a missing profile from an inactive profile.
- No dashboard aggregate endpoint or confirmed notifications/matches/statistics endpoint has been established in this work.

These are integration blockers, not reasons to invent frontend behavior.

## 3. What can be reused

- Existing user-service DTOs and validation rules as the source of truth for known profile fields.
- Existing frontend TypeScript DTOs where they match the backend.
- Existing API transport (`requestJson`) when a real, confirmed endpoint and valid session contract become available.
- Existing auth/access types and route guards without bypassing them.
- Existing TanStack Query provider and query client configuration.

Do not duplicate or redefine backend DTOs as if they were new API contracts.

## 4. Dashboard view model

If the page needs a single presentation model, define a frontend-only `DashboardViewModel` (or equivalent) and keep it separate from backend DTOs.

It may combine data from future services, for example:
- `user`: display name, avatar URL, optional profile completion.
- `capabilities`: whether the current user can access player or organizer tools.
- `stats`: optional counts such as teams, tournaments, matches and wins.
- `upcomingMatches`: optional match summaries.
- `recentActivity`: optional activity entries.
- `teams`: optional team summaries.
- `notifications`: optional notification summaries.

This is a UI contract only. Do not assume a single `/api/dashboard` endpoint exists. A future adapter can map confirmed service DTOs into this view model.

## 5. Roles and capabilities

The project has discussed users who can be players, organizers, or both. The backend role vocabulary/representation has not yet been aligned across services.

Therefore:
- Inspect actual role and capability types before using them.
- Do not hardcode a new role vocabulary in the dashboard.
- Prefer capability checks exposed by the existing auth/session layer once that layer is integrated.
- A user may have multiple capabilities simultaneously.
- The frontend may hide/show navigation for usability, but backend services must enforce authorization.
- Clicking “Create tournament” must never grant organizer permissions locally.
- Do not show Organizer tools to a user unless the real session data confirms permission.

## 6. Sample data rules

Sample content is allowed only in:
- The standalone HTML design reference.
- Unit/component tests.
- A development-only preview route that is excluded from production.

Sample content must never silently become the production user's profile, matches, teams, statistics or notifications.

When real data is absent:
- Do not show invented numbers.
- Do not show fabricated match fixtures.
- Do not show fake activity or notification badges.
- Prefer useful empty states, omitted optional cards, or a neutral not-connected/loading state.

## 7. Future integration sequence

Once the backend team agrees the auth contract:
1. Implement session restoration/provider using the agreed token/cookie lifecycle.
2. Confirm role/capability mapping.
3. Confirm the `/api/users/me` missing/inactive behavior and profile flow.
4. Confirm actual endpoints and DTOs for teams, tournaments, matches, statistics and notifications.
5. Add TanStack Query hooks for confirmed server resources.
6. Map service DTOs into the dashboard view model.
7. Clear account-scoped query cache on logout/account switch as already documented in the frontend architecture.
8. Add integration tests for guest/member/player/organizer/admin boundaries.

Do not perform these backend-dependent steps as part of Dashboard V1.
