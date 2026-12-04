# Backend Implementation TODO — ReLoop

- [x] Inspect PRD, Architecture PDF, frontend, and existing prototype server
- [x] Create `/docs` AI context documentation system
- [x] Organize backend inside dedicated `backend/` folder (`backend/src/`, `backend/tests/`)
- [x] Install backend & test dependencies (`mongoose`, `helmet`, `express-rate-limit`, `cors`, `zod`, `sharp`, `vitest`, `supertest`, `mongodb-memory-server`)
- [x] Update `.env.example`, `backend/.env.example`, `.gitignore`, `backend/.gitignore`, and `README.md`
- [x] Implement `backend/src/config/` (`env.ts`, `database.ts`, `logger.ts`, `seed.ts`)
- [x] Implement `backend/src/utils/` (`appError.ts`, `asyncHandler.ts`, `crypto.ts`, `imageProcessor.ts`) and centralized `errorHandler`
- [x] Implement `backend/src/middlewares/` (`requestContext.ts`, `tenantResolver.ts`, `auth.ts`, `csrf.ts`, `rateLimiter.ts`, `security.ts`, `validate.ts`)
- [x] Implement `backend/src/models/` (Mongoose schemas & compound/partial/TTL indexes for all 14 collections)
- [x] Implement `backend/src/integrations/storage.ts` (private ID vs public media local storage adapter)
- [x] Implement `backend/src/repositories/helpers.ts` (tenant-scoped data access & serializers)
- [x] Implement domain services (`auth`, `verification`, `listing`, `request`, `handover`, `community`, `admin`)
- [x] Implement `backend/src/jobs/outboxWorker.ts` (ID-image purge & orphan cleanup)
- [x] Implement `backend/src/controllers/` and `backend/src/routes.ts` (`/api/v1/*`) + `backend/src/app.ts` + `backend/src/server.ts` + root `server.ts`
- [x] Update `src/services/api.ts` for CSRF header & standardized error parsing
- [x] Write unit, integration, security, and concurrency tests under `backend/tests/`
- [x] Run `npm run lint`, `tsc -p backend/tsconfig.json --noEmit`, `npm test` (5 files / 14 tests passed), `npm run build`, and live HTTP smoke verification
- [ ] Pre-production Ops (outside codebase scope): Provision production MongoDB replica set (`MONGODB_URI`), production object storage adapter (S3/GCS), and college privacy/retention sign-off
