# TASKS (MVP Checklist)

## Setup & Deploy
- [ ] pnpm install
- [ ] pnpm infra:synth
- [ ] pnpm infra:diff
- [ ] pnpm infra:deploy
- [ ] Fill app/crm_lite_app/assets/config.example.json (apiUrl, clientId, hostedUi)
- [ ] pnpm app:run:web

## End-to-End
- [ ] Login via Hosted UI (id_token stored in sessionStorage)
- [ ] Contacts: create → list → get → update (version) → delete
- [ ] Deals: create (server id if omitted) → list (stage/status) → get → update (stage+status+version) → delete
- [ ] Files: presign → PUT to S3 → metadata → list → presign GET → delete
- [ ] Activities: list and filter by type prefix (deal, file)

## Notes
- CORS is enabled on API and S3 (presigned PUT). Restrict origins for production.
- Auth for production: prefer Authorization Code + PKCE (implicit kept here for MVP/dev).
