# Testing Strategy — ReLoop

## Test Stack
- **Runner**: Vitest + Supertest against Express `createApp()` connected to an in-memory MongoDB replica set (`mongodb-memory-server`) so real Mongoose schemas, compound indexes, CAS updates, and multi-document transactions are exercised.

## Priority Coverage
1. **Authentication & Security (`tests/integration/auth-security.test.ts`)**:
   - Registration defaults (`role=student`, `verificationStatus=not_submitted`), duplicate email `409`, role escalation ignored.
   - Generic invalid login error, login throttling (`429`), session TTL expiry, logout invalidation.
   - CSRF rejection when `X-CSRF-Token` is missing/mismatched on authenticated writes.
   - RBAC matrix: student rejected on `/admin/*`, admin rejected on student trading routes, unverified student blocked from listing/requesting.
   - Safe redirect `next` validation.
2. **Verification & Privacy (`tests/integration/verification.test.ts`)**:
   - State machine (`not_submitted -> pending -> rejected -> pending -> verified`), concurrent duplicate pending refused.
   - Image validation (spoofed MIME/oversized rejected) and re-encoding.
   - Private ID image inaccessible to students/guests; `no-store` header on admin viewer; purged via outbox after decision.
3. **Listings, Bundles & Discovery (`tests/integration/listings-discovery.test.ts`)**:
   - `sell`/`donate`/`exchange` rules, 2–20 bundle boundary validation, Graduation Clearance graduationYear guard.
   - Pending/rejected/withdrawn/removed listings hidden (`404`) from guests and non-owners.
   - Edit blocked when pending/accepted request exists; edit returns approved listing to `pending_approval`.
   - Filters, sorting, pagination bounds, deactivated category rejection.
4. **Concurrency & Critical Business Rules (`tests/integration/requests-handovers.test.ts`)**:
   - **Parallel Accept Race**: two concurrent `POST /requests/:id/accept` calls for the same listing -> exactly one `200` + one `409`, one `Handover`, competing requests `closed`.
   - **Two-Party Completion Race**: concurrent/sequential `confirm-completion` -> first stays open, second atomically completes handover, request, and listing; same-party retry is idempotent.
   - Cancel/failed handover reopens listing, notifies previously closed buyers without reviving closed requests; phone disclosure restricted strictly to open handover participants.
   - Review allowed only after `completed` handover; reviewee derived server-side; hidden review excluded from public averages.
5. **Admin Operations & Block Cascade (`tests/integration/admin-cascade.test.ts`)**:
   - Blocking a student who is both seller & buyer invalidates sessions, removes active listings, closes/reopens handovers, and writes append-only `AuditEvent`s; unblocking does not restore removed listings.
   - Admin force-complete vs mutual completion metrics reconciliation.
6. **Unit Tests (`tests/unit/validators.test.ts`)**:
   - Validation boundaries (phone normalization, password rules, price decimals, handover window, route sanitization, magic-byte image inspection).
