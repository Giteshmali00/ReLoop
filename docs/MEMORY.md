# PROJECT MEMORY

## Current State
- Backend modular monolith implemented in `server/` + `server.ts` using MongoDB/Mongoose, Express, Zod, Helmet, Sharp, and Vitest/Supertest.
- Currently verifying test installation (`mongodb-memory-server`), running full test suite, typecheck, and production build.

## Completed
- `/docs/` AI context system (14 files + `MEMORY.md`).
- `server/config/` (`env.ts`, `database.ts` with replica-set transactions, `logger.ts` with redaction, `seed.ts`).
- `server/models/` (14 collections with tenant-first compound, partial unique, and TTL indexes).
- `server/middlewares/` (`requestContext.ts`, `tenantResolver.ts`, `auth.ts`, `csrf.ts`, `rateLimiter.ts`, `security.ts`, `validate.ts`, `errorHandler.ts`).
- `server/integrations/storage.ts` (`LocalStorageAdapter` separating private ID evidence vs public media) and `server/utils/imageProcessor.ts` (magic-byte check + `sharp` re-encoding).
- `server/repositories/helpers.ts` and `server/services/` (`auth`, `verification`, `listing`, `request`, `handover`, `community`, `admin`).
- `server/jobs/outboxWorker.ts` (async private ID-image purge & orphan media cleanup).
- `server/controllers/`, `server/routes.ts`, `server/app.ts`, `server.ts`.
- `src/services/api.ts` updated for `X-CSRF-Token` header and `{ message || error }` parsing.
- Unit and integration/concurrency test suites in `server/tests/`.

## In Progress
- Running `npm test`, `npm run lint`, `npm run build`, and live server smoke verification.

## Important Decisions
- Adapted existing root `server/` + `server.ts` instead of creating a separate `backend/` folder (`DEC-001`).
- Mongoose + replica-set transactions primary; `mongodb-memory-server` replica set auto-starts in dev/test when `MONGODB_URI` is unset (`DEC-002`).
- Opaque cookie sessions (`reloop_sid`) + `X-CSRF-Token` (`reloop_csrf`) (`DEC-003`).
- Standardized error payload emits `{ success, message, code, errors, error, requestId }` (`DEC-005`).
- `demo-login` and demo seed gated behind `NODE_ENV !== 'production'` (`DEC-007`).

## Important Constraints
- Single pilot tenant `met-iom` (`MET Institute of Management`); `tenantId` resolved server-side from `Host`.
- No payments, shipping, repairs, or real-time chat.
- Private ID evidence must never be public and is purged via outbox after verification decision.

## Known Issues
- Waiting for `mongodb-memory-server` binary download in `npm install -D` to finish before running `vitest`.

## Next Actions
- Execute `npm test`, `npm run lint`, `npm run build`, and live API smoke test.
- Update `TODO.md`, `REQUIREMENTS.md`, `CHANGELOG.md`, and `MEMORY.md` with verified results.

## Important Files
- `server.ts` / `server/app.ts` / `server/routes.ts`: Express bootstrap & `/api/v1` router.
- `server/config/database.ts`: MongoDB connection, embedded replica-set fallback, `runInTransaction`.
- `server/models/`: Mongoose schemas & uniqueness/TTL constraints.
- `server/services/`: Domain business rules & ACID transactions.
- `server/jobs/outboxWorker.ts`: Async private ID purge & cleanup worker.
- `src/services/api.ts`: Frontend REST facade with CSRF support.
