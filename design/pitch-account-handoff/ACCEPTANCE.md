# Acceptance criteria

Report each as PASS / FAIL / BLOCKED / NOT RUN with concrete evidence; do not claim live functionality from mock tests. Keep frontend changes scoped. Visual comparison at desktop and mobile is mandatory if browser available.

| ID | Requirement |
|---|---|
| U01 | V9 homepage unchanged; existing mock cards, filters and role-aware layout preserved. |
| U02 | Login and registration use shared split-screen auth layout, exact copy, local V9 photo/fonts and modest buttons. |
| U03 | Onboarding uses centered sage/white design, correct fields, avatar fallback and step indicator. |
| U04 | Mobile/tablet/desktop 320,390,768,1024,1440px; no overflow, usable form with keyboard, readable photo text and fallback. |
| U05 | Real internal routing, back to home, login/signup crosslinks and guest navbar; no preview selector, fake destination or invented route. |
| U06 | RHF + Zod validation, accessible labels/errors, focus, show/hide, production autocomplete, reduced motion. |
| U07 | Registration validates email/password/confirmation; confirmation excluded from API payload; login validates required credentials without registration-only password rule. |
| U08 | Loading, duplicate submission prevention, network/server errors, 401 invalid credentials, 409 duplicate email and unknown errors handled honestly. |
| U09 | Onboarding validates actual DTO and sends only approved fields, never identity/email/roles; missing vs inactive profile and 403/409 handled safely. |
| U10 | No new dependencies, use existing requestJson, Query provider, auth/route guards, pure CSS and Lucide; no credentials in query/mutation caches/logs/storage. |
| U11 | Latest JWT compatibility, signing configuration, role claims and auth contract rechecked; mismatches reported, not bypassed. |
| U12 | Live register → login → both /me calls → onboarding if missing → account works only with validated contract; existing profile skips onboarding. |
| U13 | Session loading/restore/expiry/logout/role mapping follow agreed backend behavior; unavailable behavior explicitly BLOCKED. |
| U14 | Guest, authenticated and admin routes tested; no frontend permission treated as security; no redirect loops/open redirects. |
| U15 | Logout/account switch cancels pending queries and clears cache, prevents stale identity data; test if real session wired. |
| U16 | Run typecheck, lint, production build and available tests; report screenshot paths, test evidence, blockers and deviations. No backend/infrastructure changes or destructive Git operations. |

Use fictional accounts in isolated development environment. Avoid exposing tokens in screenshots/report. Live E2E tests require authorized test stack and backend readiness. The reference is illustrative; form rules must match actual latest DTO.
