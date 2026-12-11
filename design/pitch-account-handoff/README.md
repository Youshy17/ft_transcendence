# PITCH — Account experience handoff

Approved direction from the account design discussion: shared photographic split-screen login and registration, centered profile onboarding, V9 visual identity. This is a compact implementation handoff, not a new frontend project.

1. Open `account-reference.html` for the three interactive screens. The top selector and all form feedback are preview-only; never ship the selector or embed the HTML.
2. Read `DESIGN-AND-API.md` for design, exact previously audited contracts, and blocked integrations.
3. Read `ACCEPTANCE.md` for verification.
4. Send `CODEX-PROMPT.md` to Codex after extracting into `design/pitch-account-handoff/`.

Images and fonts are not bundled. Reuse the local approved V9 team photo and locally hosted fonts, not new production hotlinks. Reference falls back to solid green if imagery is unavailable. No production repository changes are included. The backend may have changed since the audit at `81e06a4`; inspect latest source and test actual contracts before enabling real authentication.
