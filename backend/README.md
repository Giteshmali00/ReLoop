# ReLoop Backend (`backend/`)

Modular Node.js + Express + MongoDB (Mongoose) backend for the ReLoop campus reuse marketplace.

## Structure
```text
backend/
├── src/
│   ├── config/         # env, MongoDB replica-set connection, redacted JSON logger, gated seed
│   ├── constants/      # pilot media URLs
│   ├── controllers/    # HTTP handlers
│   ├── integrations/   # StorageAdapter (private ID evidence vs public listing media)
│   ├── jobs/           # Transactional Outbox worker
│   ├── middlewares/    # requestContext, tenantResolver, auth, csrf, rateLimiter, security, validate, errorHandler
│   ├── models/         # Mongoose schemas & compound/partial/TTL indexes
│   ├── repositories/   # Tenant-scoped helpers & serializers
│   ├── services/       # Domain business logic & ACID transactions
│   ├── utils/          # appError, asyncHandler, crypto, imageProcessor (sharp)
│   ├── validators/     # Zod schemas & domain rules
│   ├── app.ts          # Express app assembly
│   ├── routes.ts       # /api/v1 router
│   └── server.ts       # Standalone backend entrypoint
├── tests/              # Unit & integration/concurrency test suites
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

## Running Standalone
From `backend/` (or root):
```bash
npm run dev     # Start API server on http://localhost:3000
npm run lint    # Typecheck backend
npm test        # Run Vitest unit + replica-set integration suite
```

See [`../docs/API_CONTRACT.md`](../docs/API_CONTRACT.md) and [`../docs/CONTEXT.md`](../docs/CONTEXT.md) for full documentation.
