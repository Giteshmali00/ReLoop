# Deployment & Operations — ReLoop

## Environment Variables
See `.env.example` for the full template. Never commit `.env`.
- `NODE_ENV`: `development` | `test` | `production`
- `PORT`: HTTP port (default `3000`)
- `MONGODB_URI`: MongoDB replica-set connection string (required in `production`; optional in dev/test where embedded replica set can run if `USE_IN_MEMORY_MONGO=true`)
- `USE_IN_MEMORY_MONGO`: `true` | `false` (dev/test only)
- `DEFAULT_TENANT_ID`: `met-iom`
- `DEFAULT_COLLEGE_NAME`: `MET Institute of Management`
- `ALLOWED_TENANT_HOSTS`: Comma-separated allowed hostnames (e.g. `localhost,127.0.0.1`)
- `CORS_ORIGINS`: Allowed origins for browser requests
- `SESSION_SECRET`: Secret used for signing/HMAC helpers if needed (min 32 chars in production)
- `SESSION_TTL_HOURS`: Session lifetime (default `12`)
- `STORAGE_ROOT`: Base directory for local storage adapter (default `./storage`)
- `ENABLE_DEMO_AUTH`: `true` in local dev only; MUST be `false` in production
- `SEED_DEMO_DATA`: `true` in local dev only; MUST be `false` in production
- `LOG_LEVEL`: `info` | `debug` | `warn` | `error`

## Commands
- Install: `npm install`
- Development (Vite + Express API + Outbox worker): `npm run dev`
- Typecheck: `npm run lint`
- Test suite: `npm test`
- Production build (Frontend): `npm run build`
- Production start: `NODE_ENV=production npm start`

## Health & Monitoring
- `GET /api/v1/health`: Returns service status, active tenant context, and MongoDB connection readiness (`503` if DB disconnected).
- Structured JSON logs with `requestId`, `tenantId`, `actorId` (when authenticated), `method`, `path`, `statusCode`, `durationMs`.
- Outbox worker polls `outboxjobs` every 5 seconds in-process (or standalone `server/jobs/worker.ts`) with exponential backoff and `dead_letter` alerting after max attempts.
