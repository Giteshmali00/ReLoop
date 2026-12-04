# Changelog — ReLoop Backend

## [2026-12-04]
### Added
- Created `/docs` AI context system (`CONTEXT.md`, `REQUIREMENTS.md`, `ARCHITECTURE.md`, `API_CONTRACT.md`, `DATABASE.md`, `DECISIONS.md`, `BUSINESS_RULES.md`, `SECURITY.md`, `ERROR_HANDLING.md`, `VALIDATION.md`, `TESTING.md`, `DEPLOYMENT.md`, `CHANGELOG.md`, `TODO.md`, `MEMORY.md`).
- Created dedicated `backend/` package (`backend/src/*`, `backend/tests/*`, `backend/package.json`, `backend/tsconfig.json`, `backend/vitest.config.ts`, `backend/.env.example`, `backend/README.md`).
- Implemented MongoDB/Mongoose models & indexes (`tenants`, `users`, `sessions` TTL, `verifications`, `categories`, `listings`, `requests`, `handovers`, `reviews`, `favorites`, `reports`, `notifications`, `auditevents`, `outboxjobs`).
- Implemented multi-tenant `Host` resolution, opaque cookie sessions (`reloop_sid`), session-bound CSRF (`X-CSRF-Token`), RBAC + verified-student policy guards, Helmet, CORS, rate limiting, and NoSQL key sanitization.
- Implemented `sharp` image inspection/re-encoding and `LocalStorageAdapter` separating private verification IDs from public listing media, plus `OutboxWorker` for async ID-image purge.
- Implemented transactional domain services for atomic one-buyer acceptance, two-party handover completion, handover cancellation/reopening, review moderation, and student block cascades.
- Added 5 Vitest unit/integration test files (14 tests) covering auth/CSRF/RBAC, verification ID purge, parallel request acceptance race, two-party handover completion, block cascades, bundles/clearance, and discovery.

### Changed
- Migrated from prototype `server/routes.ts` + `data/reloop-db.json` to modular layered `backend/src/` backed by MongoDB replica-set transactions.
- Updated `src/services/api.ts` to send `X-CSRF-Token` on state-changing requests and read `message || error`.
- Updated `vite.config.ts` with `/api` proxy for standalone frontend dev and updated root `server.ts` to mount `backend/src/app.ts`.
