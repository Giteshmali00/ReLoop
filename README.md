# ReLoop — Campus Reuse Marketplace

A verified, campus-only MERN marketplace for MET Institute of Management students to buy, sell, donate, or exchange pre-owned items (and 2–20 item Graduation Clearance bundles) with admin moderation and accountable two-party campus handovers.

## Tech Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS
- **Backend**: Node.js, Express.js (Modular Monolith), Zod, Helmet, Sharp
- **Database**: MongoDB (Mongoose, Replica-Set ACID Transactions, Compound Tenant-First Indexes, TTL Sessions, Transactional Outbox)
- **Testing**: Vitest, Supertest, `mongodb-memory-server`

## Requirements
- Node.js 20+ and npm
- MongoDB Replica Set (`MONGODB_URI`) for production/staging, or `USE_IN_MEMORY_MONGO="true"` for local development/testing

## Environment Setup
1. Copy `.env.example` to `.env.local` (never commit `.env` or `.env.local`).
2. Configure `MONGODB_URI` (or leave empty with `USE_IN_MEMORY_MONGO="true"` in dev/test).
3. In production, set `NODE_ENV="production"`, a 32+ char `SESSION_SECRET`, `MONGODB_URI`, `ENABLE_DEMO_AUTH="false"`, and `SEED_DEMO_DATA="false"`.

## Running Locally
```bash
npm install
npm run dev
```
The Express API (`/api/v1`) and Vite frontend run together on `http://localhost:3000`.

## Testing & Verification
```bash
npm run lint
npm test
npm run build
```

## Documentation & Architecture
Persistent architecture, requirements, API contract, database schema, security, validation, and decision logs live in [`docs/`](docs/CONTEXT.md):
- [`docs/CONTEXT.md`](docs/CONTEXT.md)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md)
- [`docs/DATABASE.md`](docs/DATABASE.md)
- [`docs/BUSINESS_RULES.md`](docs/BUSINESS_RULES.md)
- [`docs/SECURITY.md`](docs/SECURITY.md)
- [`docs/DECISIONS.md`](docs/DECISIONS.md)
- [`docs/TODO.md`](docs/TODO.md)

## Project Structure
```text
backend/
  src/
    config/               # env, database (replica-set transactions), logger, dev seed
    constants/            # pilot media URLs
    controllers/          # HTTP request/response handlers
    integrations/         # StorageAdapter (private ID evidence vs public listing media)
    jobs/                 # Transactional Outbox worker (ID purge & cleanup)
    middlewares/          # requestContext, tenantResolver, auth, csrf, rateLimiter, security, validate, errorHandler
    models/               # Mongoose schemas & compound/partial/TTL indexes
    repositories/         # Tenant-scoped query helpers & serialization
    services/             # Domain business logic & ACID transaction boundaries
    validators/           # Zod schemas & domain validation rules
    utils/                # appError, asyncHandler, crypto, imageProcessor (sharp)
    app.ts                # Express app assembly
    routes.ts             # /api/v1 router
    server.ts             # Standalone backend entrypoint
  tests/                  # Unit & integration/concurrency test suites
server.ts                 # Root full-stack dev/prod runner (mounts Vite + backend/src/app.ts)
src/                      # React frontend & service facade (src/services/api.ts)
docs/                     # Persistent AI context & engineering documentation
```
