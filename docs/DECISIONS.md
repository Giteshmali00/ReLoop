# Architecture Decision Log — ReLoop

## DEC-001
- **Decision**: Adapt the existing root `server/` + `server.ts` entrypoint into the modular layered backend (`server/config`, `models`, `repositories`, `services`, `controllers`, `routes`, `middlewares`, `validators`, `jobs`, `integrations`, `utils`) rather than creating a separate `backend/` folder.
- **Why**: Existing `package.json` (`npm run dev` -> `tsx server.ts`) and Vite middleware integration already live at root; Master Prompt §18 specifies adapting to existing structure when present.
- **Alternatives considered**: Creating a separate `backend/` package with proxied Vite dev server.
- **Impact**: Single-command dev/build (`npm run dev` / `npm run build`), zero friction with existing frontend and deployment config.
- **Date**: 2026-12-04

## DEC-002
- **Decision**: Use MongoDB via Mongoose with replica-set transactions as primary persistence, and automatically start an in-memory MongoDB replica set (`mongodb-memory-server`) in `development`/`test` when `MONGODB_URI` is unset.
- **Why**: PRD §8.4/§16 and Architecture PDF mandate MongoDB replica-set multi-document transactions, compound indexes, TTL sessions, and Outbox persistence, while the local Windows dev environment has no `mongod` service or Docker installed.
- **Alternatives considered**: Keeping the prototype JSON file store (`data/reloop-db.json`) or requiring manual MongoDB Atlas setup before local tests can run.
- **Impact**: Real Mongoose schemas, partial unique indexes, CAS queries, and ACID transactions run identically in automated tests, local dev, staging, and production. In `production`, `MONGODB_URI` is strictly required and in-memory fallback is disabled.
- **Date**: 2026-12-04

## DEC-003
- **Decision**: Use opaque server-managed session cookies (`reloop_sid`, `HttpOnly`, `SameSite=Lax`, `Secure` in production) stored in MongoDB TTL `sessions` collection, paired with session-bound `X-CSRF-Token` validation (sent by `src/services/api.ts` via `reloop_csrf` readable cookie or `/auth/me` token).
- **Why**: PRD §12 (`NFR-SEC-02`) and Architecture PDF §2/§8 explicitly prefer server-managed opaque session cookies + CSRF over JWT/localStorage.
- **Alternatives considered**: Stateless JWT in `Authorization` header or `localStorage`.
- **Impact**: Instant session revocation on logout/password-change/student-block; minimal update to `src/services/api.ts` facade (zero React page rewrites).
- **Date**: 2026-12-04

## DEC-004
- **Decision**: Implement a pluggable `StorageAdapter` (`LocalStorageAdapter`) with strictly separated directories for private verification ID evidence (`storage/private/`) and public listing media (`storage/public/`), plus server-side image validation & re-encoding (`sharp`).
- **Why**: PRD §16 notes object storage provider is TBD and requires separating private ID evidence from public listing assets, validating real file magic bytes/dimensions, stripping metadata via re-encoding, and purging ID evidence after admin decision.
- **Alternatives considered**: Storing base64 data URLs directly inside MongoDB documents or integrating AWS S3 immediately without credentials.
- **Impact**: Prevents MongoDB 16 MB bloat and public ID exposure; supports swapping to S3/GCS later via the `StorageAdapter` interface.
- **Date**: 2026-12-04

## DEC-005
- **Decision**: Emit standardized error JSON `{ success: false, message, code, errors, error: message }` from the centralized error handler.
- **Why**: Satisfies Master Prompt §12 (`{ success, message, code, errors }`) while maintaining 100% compatibility with `src/services/api.ts` (which reads `json.error`) and updating `api.ts` to read `json.message || json.error`.
- **Alternatives considered**: Breaking `api.ts` compatibility or omitting `code`/`errors`.
- **Impact**: Consistent, machine-readable error codes across all endpoints without exposing stack traces in production.
- **Date**: 2026-12-04

## DEC-006
- **Decision**: Resolve `TenantContext` on every request from `Host` header against a `tenants` registry (`DEFAULT_TENANT_ID=met-iom` mapped for `localhost` / configured domains; unknown hosts fail closed in strict mode or resolve configured pilot tenant in single-tenant dev mode), never trusting client-supplied `tenantId`.
- **Why**: Matches Architecture PDF §5 multi-tenant isolation boundary while working seamlessly on `localhost` and single-college pilot deployments.
- **Alternatives considered**: Hardcoding `'met-iom'` directly in services without a `TenantContext` middleware.
- **Impact**: Every repository method requires `tenantId` from `TenantContext`; ready for multi-college expansion without refactoring domain code.
- **Date**: 2026-12-04

## DEC-007
- **Decision**: Gate `POST /api/v1/auth/demo-login` and demo seed data behind `NODE_ENV !== 'production'` and `ENABLE_DEMO_AUTH=true`.
- **Why**: PRD §17.2 / §19.1 Gate C prohibits demo-only auth bypass and demo fixtures in production.
- **Alternatives considered**: Leaving `demo-login` always enabled.
- **Impact**: Safe pilot/demo testing in dev/staging while enforcing strict password-only authentication in production.
- **Date**: 2026-12-04
