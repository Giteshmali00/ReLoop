# Backend Architecture — ReLoop

Derived from `public/assets/aistudio/ReLoop_Production_Grade_SaaS_Architecture_0e9c4fb1.pdf` (Architecture v1.0).

## Architectural Style
- **Application Shape**: React SPA (`src/`) + Express.js Modular Monolith (`backend/src/`) + In-process/Standalone Outbox Maintenance Worker (`backend/src/jobs/outboxWorker.ts`). Root `server.ts` optionally mounts Vite middleware alongside `backend/src/app.ts` for single-command local dev.
- **Tenancy Model**: Shared database / shared collections. Every tenant-owned document carries an immutable `tenantId` (`met-iom` for MVP pilot). `TenantContext` is resolved server-side from the request `Host` header against a `tenants` registry/allow-list; client-supplied `tenantId` is never trusted.

## Request & Data Flow
```text
Client (React SPA / REST / Cookies + CSRF)
   ↓
Edge / Express Security Pipeline
  - Request ID / Correlation ID
  - Helmet security headers & payload size caps
  - Tenant Resolution (Host -> TenantContext)
  - Session Lookup (reloop_sid cookie -> Mongo TTL Session + live User reload)
  - CSRF Verification (X-CSRF-Token on authenticated state-changing routes)
  - Rate Limiting (auth & write routes)
   ↓
Versioned REST Routers (/api/v1/*)
   ↓
Policy Guards & Request Validators (RBAC, active account, verified-student gate, Zod schemas)
   ↓
Controllers (HTTP request parsing, status codes, standardized responses)
   ↓
Domain Services (business rules, state machines, MongoDB replica-set transaction coordinator)
   ↓
Tenant-Aware Repositories (mandatory tenantId predicate on all reads/writes)
   ↓
MongoDB Replica Set (collections + compound indexes + TTL sessions + append-only audit + transactional outbox)
   │
   ├──> Storage Adapter (separate private ID evidence domain vs public listing media domain)
   └──> Outbox Worker (async ID-image purge after verification decision & orphan media cleanup)
```

## Domain Modules (`server/`)
1. **Auth & User**: Registration, login/logout, session TTL + rotation, CSRF token issuance, profile updates, password change, dev-only demo login.
2. **Student Verification**: Enrolment/course submission, private ID image inspection & re-encoding, admin verification queue, private `no-store` ID image retrieval, approve/reject + outbox purge job.
3. **Listings & Discovery**: Categories, item & 2–20 item bundle creation/editing/withdrawal, admin moderation (approve/reject/remove), search/filter/sort/pagination, Graduation Clearance stats.
4. **Requests & Handovers**: Request creation (buy/claim/exchange), cancel/decline, atomic single-buyer acceptance (CAS listing `approved -> reserved`), meeting plan proposal/confirmation, independent two-party completion, cancel/failed reopening, admin force-actions.
5. **Trust & Community**: Idempotent favorites, duplicate-guarded listing reports + resolution cascade, post-completion reviews + hide/unhide moderation, student block/unblock cascade.
6. **Notifications, Dashboards & Audit**: Transactional in-app notifications, derived student & admin dashboards, append-only audit trail.

## Atomic Transaction Boundaries
- **One-Buyer Acceptance**: Single MongoDB transaction performs conditional update `Listing(approved -> reserved)`, `Request(winner pending -> accepted)`, `Request(others pending -> closed)`, inserts 1 `Handover(awaiting_plan)`, and inserts buyer/loser `Notification`s.
- **Two-Party Handover Completion**: Single MongoDB transaction sets `sellerConfirmedAt`/`buyerConfirmedAt`; when both are present, transitions `Handover -> completed`, `Request -> completed`, `Listing -> completed`, and inserts `Notification`s.
- **Verification Decision / Admin Moderation / Student Block Cascade**: Single MongoDB transaction updates target entity, cascades closures/reopenings/session revocations, inserts `Notification`s, inserts `AuditEvent`, and (for verification) enqueues `OutboxJob` for private ID evidence purge.
