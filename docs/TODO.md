# Backend Implementation TODO — ReLoop

- [x] Inspect PRD, Architecture PDF, frontend, and existing prototype server
- [x] Create `/docs` AI context documentation system
- [ ] Install backend & test dependencies (`mongoose`, `helmet`, `express-rate-limit`, `zod`, `sharp`, `vitest`, `supertest`, `mongodb-memory-server`)
- [ ] Update `.env.example` and `.gitignore`
- [ ] Implement `server/config/` (`env.ts`, `database.ts`, `logger.ts`)
- [ ] Implement `server/utils/` (`appError.ts`, `asyncHandler.ts`, `crypto.ts`, `imageProcessor.ts`) and centralized `errorHandler`
- [ ] Implement `server/middlewares/` (`requestContext.ts`, `tenantResolver.ts`, `auth.ts`, `csrf.ts`, `rateLimiter.ts`, `security.ts`, `validate.ts`)
- [ ] Implement `server/models/` (Mongoose schemas & compound/partial/TTL indexes for all 14 collections)
- [ ] Implement `server/integrations/storage.ts` (private ID vs public media local storage adapter)
- [ ] Implement `server/repositories/` (tenant-scoped data access + transaction coordinator)
- [ ] Implement domain services (`auth`, `verification`, `category`, `listing`, `request`, `handover`, `review`, `favorite`, `report`, `notification`, `dashboard`, `admin`)
- [ ] Implement `server/jobs/outboxWorker.ts` (ID-image purge & orphan cleanup)
- [ ] Implement `server/controllers/` and `server/routes/` (`/api/v1/*`) + `server/app.ts` + `server.ts`
- [ ] Update `src/services/api.ts` for CSRF header & standardized error parsing
- [ ] Implement `server/config/seed.ts` (dev/pilot gated seeding)
- [ ] Write unit, integration, security, and concurrency tests under `server/tests/`
- [ ] Run `npm test`, `npm run lint`, and `npm run build` and update docs/TODO
