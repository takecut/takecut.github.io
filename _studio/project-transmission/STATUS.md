# Project Transmission — release verification

## Infrastructure confirmed on 2026-12-03

- Organization: Take Cut, Free plan. Project: onezlzixbvotmfiybben, São Paulo.
- API: https://onezlzixbvotmfiybben.supabase.co/functions/v1/project-requests
- Owner account exists and email is verified: takecutedit@gmail.com.
- Its UUID is the only entry in takecut_private.administrators.
- RLS, restricted column grants, live-session authorization, private notes, immutable public submission fields.
- Hourly limits by HMAC-hashed subject and a global quota; honeypot and signed time challenge.
- Idempotency token plus HMAC of normalized request prevents duplicate submissions.
- Expired records are hidden by RLS at 30 days; deletion runs every 15 minutes when the project is active. A paused Free project does not execute jobs.
- No transactional email provider configured. Dashboard polling only.
- Only publishable key appears in public files. Privileged SUPABASE_SERVICE_ROLE_KEY is supplied by Edge runtime and never exported.

## Source

- schema.sql: initial hosted migration project_transmission_initial.
- owner-access.sql: hosted migration owner_access_check.
- api.ts: deployed Edge Function source, verify_jwt=false because the public submission route requires no visitor login. Explicit project API-key check; private actions require verified owner JWT and RLS.
- fields.json: exact ten original questions and alternatives from the supplied brief.
- pages.cjs: form/admin markup, privacy section and CTA integration.
- assets/transmission.js and assets/transmission.css: browser interaction and responsive presentation.
- _studio/build.cjs and _security/check.cjs: route generation, limited CSP connection allowance, native form permission.

## Tests performed

- All existing project, niche, plan, thumbnail and security checks passed after the H1 correction.
- Live API returned 201 after persistence; identical retry returned 200 and exactly one stored row.
- Optional unanswered fields persisted as NULL; default status Novo.
- Invalid email and incomplete Outro rejected (422).
- Unauthenticated admin listing rejected (401).
- Untrusted origin rejected (403).
- Direct anonymous table reads and rate-limit RPC denied.
- API test record 55530aad-e95b-4683-ab6b-369b8c5c4ebd removed after DB verification.
- Browser form mandatory validation and three-step progression passed; real UI submission displayed Sinal recebido.
- Owner signed in manually. List, all details, status changes, private notes, refresh, search and filters worked against the live database.
- CSV export verified, including formula-injection escaping. No public export URL is created.
- UI test record was deleted through the panel after explicit owner approval. Database count verified as zero.
- Logout verified: UI locked and zero live owner sessions remained in Auth.
- Public signup disabled, verified through Auth settings (disable_signup=true).
- Form overflow checks passed at 320, 375, 390, 430, 768, 1024, 1280, 1440, 1920 and 2560 pixels. Desktop and mobile screenshots inspected.
- Tested conditional Outro requirements, optional budget clearing, and mobile menu-to-form navigation.
- With local server stopped, submission failed safely: no success screen, answers preserved, submit button restored. This test did not save a record.
- Existing site checks and new project-transmission/check.mjs passed. CI now runs the new check.
- Private JavaScript is loaded only on admin routes. Browser pagehide clears both credentials and rendered private records.
- Retention job is active every 15 minutes; no test or customer records are committed.

## Limitations and operations

- Password recovery is managed manually in the owner's Supabase dashboard. No self-service recovery flow, SMTP provider or MFA enrollment UI was added; never request a password in chat.
- Security advisor reports intentional closed-table RLS notices and disabled leaked-password detection. The latter requires Supabase Pro or higher; no paid upgrade was made. Use a long unique password. Reference: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- Requests appear on manual refresh or within one minute while the authenticated panel is open. No email/WhatsApp notification is sent automatically.
- Supabase Free is used. Free-project pause or service quota exhaustion can interrupt submissions and scheduled cleanup. Retention is 30 days, not a provider storage limit.
- Tracking sends no answers or contact data; it runs only when the existing consent and analytics function are available. The form does not introduce another analytics provider.
- No paid services were provisioned. Public URL and publishable key are safe client configuration; privileged server key is injected by Supabase.
- Website publication status must be verified separately against the release commit and live URLs.
- GitHub Pages serves an empty admin application shell; actual records are fetched only after authorization with Cache-Control private,no-store. Never store responses or tokens persistently in browser storage.
- The hosting cannot apply private HTTP cache headers to the static admin shell. It contains no client records; all sensitive API responses use private,no-store.
- A proposed auth.users blocking trigger was rejected and NOT applied. Public signup was closed through supported Auth settings instead; do not implement that trigger.

## Local QA

## Publication blocker on 2026-12-03

- Implementation committed on local branch feat/project-transmission; initial commit c063c38268ddb00a058c6328174779302435b381.
- GitHub CLI and Git credential manager reject their saved credentials (401 / invalid token).
- GitHub app can read the repository, but both create_tree and create_branch are denied with 403 Resource not accessible by integration.
- No remote branch, pull request or website deployment was created by these attempts. Backend infrastructure is deployed, but public website routes remain unpublished.
- Resume after the owner renews GitHub authentication with repository write permission. Preserve existing workflow permissions; never request a password or token in chat.
- Local preview was stopped intentionally for the failure-preservation test. Restart preview.cjs if more local QA is required.

Run node _studio/project-transmission/preview.cjs; binds 127.0.0.1:16160 only.
The local-only proxy forwards Auth/API requests over HTTPS without logging or persisting credentials.
Preview route: /admin/login/. Password is entered by the owner; never inspect password inputs.
The server is tooling, excluded from Pages by the underscore directory; never deploy it as a public proxy.
Do not rerun test-api.mjs without cleaning up its exact printed TEST_TOKEN afterward.
