# PROJECT MEMORY

## Current State
- Production modular MERN backend completed inside `backend/` (`backend/src/` + `backend/tests/`), with root `server.ts` mounting `backend/src/app.ts` + Vite.
- Verified: root `tsc --noEmit`, `backend/tsconfig.json` strict check, `npm test` (5 files, 14 tests passed), `npm run build` (Vite), and live HTTP server smoke test.

## Completed
- `/docs/` AI context system (14 files + `MEMORY.md`).
- `backend/src/config/` (`env.ts`, `database.ts` with replica-set transactions, `logger.ts` with redaction, `seed.ts`).
- `backend/src/models/` (14 collections with tenant-first compound, partial unique, and TTL indexes).
- `backend/src/middlewares/` (`requestContext.ts`, `tenantResolver.ts`, `auth.ts`, `csrf.ts`, `rateLimiter.ts`, `security.ts`, `validate.ts`, `errorHandler.ts`).
- `backend/src/integrations/storage.ts` (`LocalStorageAdapter` separating private ID evidence vs public media) and `backend/src/utils/imageProcessor.ts` (magic-byte check + `sharp` re-encoding).
- `backend/src/repositories/helpers.ts` and `backend/src/services/` (`auth`, `verification`, `listing`, `request`, `handover`, `community`, `admin`).
- `backend/src/jobs/outboxWorker.ts` (async private ID-image purge & orphan media cleanup).
- `backend/src/controllers/`, `backend/src/routes.ts`, `backend/src/app.ts`, `backend/src/server.ts`, plus root `server.ts`.
- `src/services/api.ts` updated for `X-CSRF-Token` header and `{ message || error }` parsing.
- Unit (`6/6` passed) and integration/concurrency test suites in `backend/tests/`.

## In Progress
- None (all MVP backend requirements implemented and verified).

## Important Decisions
- Organized backend inside dedicated `backend/` folder (`backend/src/*`, `backend/tests/*`, `backend/package.json`) while keeping root `server.ts` for single-command dev (`DEC-001`).
- Mongoose + replica-set transactions primary; `mongodb-memory-server` 6.0.19 replica set auto-starts in dev/test when `MONGODB_URI` is unset (`DEC-002`).
- Opaque cookie sessions (`reloop_sid`) + `X-CSRF-Token` (`reloop_csrf`) (`DEC-003`).
- Standardized error payload emits `{ success, message, code, errors, error, requestId }` (`DEC-005`).
- `demo-login` and demo seed gated behind `NODE_ENV !== 'production'` (`DEC-007`).

## Important Constraints
- Single pilot tenant `met-iom` (`MET Institute of Management`); `tenantId` resolved server-side from `Host`.
- No payments, shipping, repairs, or real-time chat.
- Private ID evidence must never be public and is purged via outbox after verification decision.

## Known Issues
- None. In production, supply `MONGODB_URI` (replica set), 32+ char `SESSION_SECRET`, and set `ENABLE_DEMO_AUTH="false"` and `SEED_DEMO_DATA="false"`.

## Next Actions
- Connect production MongoDB Atlas/replica-set URI and cloud object storage adapter when deploying to staging/production.

## Important Files
- `backend/src/server.ts` / `backend/src/app.ts` / `backend/src/routes.ts`: Standalone backend & `/api/v1` router.
- `backend/src/config/database.ts`: MongoDB connection, embedded replica-set fallback, `runInTransaction`.
- `backend/src/models/`: Mongoose schemas & uniqueness/TTL constraints.
- `backend/src/services/`: Domain business rules & ACID transactions.
- `backend/src/jobs/outboxWorker.ts`: Async private ID purge & cleanup worker.
- `server.ts`: Root full-stack dev/prod runner.
- `src/services/api.ts`: Frontend REST facade with CSRF support.
