# Backend Requirements — ReLoop

Derived from `public/assets/aistudio/ReLoop_Product_Requirements_Document_0c0c9a42.pdf` (PRD v1.0).

## Functional Requirements

### Authentication & Onboarding
- **REQ-001** (`FR-AUTH-01`): Guest student registration with trimmed name, lowercased unique email, strong password hash, optional normalized IN phone; forces `role=student`, `accountStatus=active`, `verificationStatus=not_submitted`. | Source: PRD §9.1 | Priority: P0 | Impact: Auth routes, User model, validation | Status: Pending
- **REQ-002** (`FR-AUTH-02`, `FR-AUTH-03`): Secure sign-in/sign-out with opaque server-managed session cookie, session expiry (TTL), session rotation on login, generic invalid-credential error, and per-IP/email login throttling. | Source: PRD §9.1 | Priority: P0 | Impact: Session model, auth middleware, rate limiter | Status: Pending
- **REQ-003** (`FR-AUTH-04`, `FR-AUTH-05`, `FR-AUTH-06`): Server-resolved permissions, safe internal `next` redirect allow-list, profile updates (name, phone, graduationYear, showCoursePublicly), and password change requiring current password. | Source: PRD §9.1 | Priority: P0 | Impact: Auth controller/service, validation | Status: Pending

### Student Verification
- **REQ-004** (`FR-VER-01`, `FR-VER-02`): Student submits enrolment number, course, year of study, graduation year, consent, and private ID image (JPEG/PNG/WebP, max 3 MB, max 4000x4000 px, inspected & re-encoded). Transitions: `not_submitted -> pending -> verified | rejected`; `rejected -> pending`. Refuses duplicate pending or already-verified submissions. | Source: PRD §9.2 | Priority: P0 | Impact: Verification model, private storage, image processor | Status: Pending
- **REQ-005** (`FR-VER-03`, `FR-VER-04`): Admin inspects private ID image via admin-only `no-store` endpoint and approves/rejects pending submission (reason mandatory 10–255 chars on reject). Updates user status, creates notification & audit event, and purges ID image via transactional outbox. | Source: PRD §9.2 | Priority: P0 | Impact: Admin verification service, outbox purge job | Status: Pending
- **REQ-006** (`FR-VER-05`): Unverified (`not_submitted`, `pending`, `rejected`) students and admins are blocked server-side from creating listings/bundles or sending requests. | Source: PRD §9.2 | Priority: P0 | Impact: Policy guard middleware | Status: Pending

### Profiles & User Surfaces
- **REQ-007** (`FR-USER-01`..`04`): Public profile exposes only safe public attributes (display name, optional course/graduation year if `showCoursePublicly`, verified badge, visible rating/count, completed handovers, approved listings). Private phone/email/enrolment/ID never exposed publicly; phone disclosed only to the other handover participant while handover is open. Student dashboard returns live persisted counts & queues. | Source: PRD §9.3 | Priority: P0 | Impact: Profile & Dashboard services | Status: Pending

### Listings & Moderation
- **REQ-008** (`FR-LIST-01`..`03`): Verified student creates `sell` (positive INR price <= 99,999.99, optional originalPrice >= price), `donate` (no price), or `exchange` (wanted-item 5–255 chars) listing with 1–5 ordered images (first = cover). Starts as `pending_approval` and is hidden from browse/non-owners. | Source: PRD §9.4 | Priority: P0 | Impact: Listing model/service, media validation | Status: Pending
- **REQ-009** (`FR-LIST-04`..`08`): Admin approves/rejects (reason mandatory on reject) or removes (reason mandatory, closes live requests/handover/reports & notifies). Seller can edit `pending_approval`/`rejected` or `approved` (only with zero pending/accepted requests; returns to `pending_approval`). Seller can withdraw non-reserved/non-terminal listings (closes pending requests & notifies). | Source: PRD §9.4 | Priority: P0 | Impact: Listing moderation & lifecycle service | Status: Pending

### Discovery, Search & Categories
- **REQ-010** (`FR-DISC-01`..`06`): Browse/search approved listings only with keyword, category, type, condition, price range, Graduation Clearance filter, deterministic sorting (`newest`, `price_asc`, `price_desc`, `popular`), and bounded pagination (`pageSize <= 24`). Unknown query params ignored safely. Admins create/rename/activate/deactivate unique (case-insensitive) categories. | Source: PRD §9.5 | Priority: P0 | Impact: Discovery queries, Category model/service | Status: Pending

### Buyer Requests & One-Buyer Rule
- **REQ-011** (`FR-REQ-01`..`08`): Verified student submits request derived from listing type (`buy`/`claim`/`exchange`). Blocks self-requests, non-approved listings, duplicate live requests, and previously declined buyers. Buyer can cancel pending request. Seller views safe buyer summaries and can decline (optional reason) or accept **exactly one** pending request atomically (MongoDB transaction + CAS on listing `approved -> reserved`, accepts winner, closes competing pending requests, creates 1 handover, writes notifications). | Source: PRD §9.6 | Priority: P0 | Impact: Request service, MongoDB transaction | Status: Pending

### Handover Lifecycle
- **REQ-012** (`FR-HAND-01`..`08`): Participants propose/replace campus meetup plan (time 15 min to 30 days ahead); only non-proposer confirms plan (`awaiting_plan -> planned`). Either party independently confirms completion; first confirmation keeps open, second distinct confirmation atomically marks handover + request + listing `completed` (even if plan skipped). Either participant can cancel or report `failed` with reason (5–255 chars), reopening `reserved` listing to `approved` and notifying eligible closed buyers. Admin can force-complete or force-cancel with mandatory note (10–255 chars) + audit. Open handovers >7 days flagged `isStale` in admin ledger (P1). | Source: PRD §9.7 | Priority: P0 (P1 stale flag) | Impact: Handover service, MongoDB transaction | Status: Pending

### Ratings, Favorites & Reports
- **REQ-013** (`FR-REV-01`..`03`): Either handover participant can submit one 1–5 star review (optional comment <= 500 chars) only after `completed` handover; reviewee is derived server-side. Admin can hide/unhide reviews (reason mandatory when hiding); hidden reviews are excluded from public views & averages. | Source: PRD §9.8 | Priority: P0 | Impact: Review model/service | Status: Pending
- **REQ-014** (`FR-FAV-01`, `FR-FAV-02`): Logged-in user idempotently adds/removes favorites; aggregate `favoritesCount` matches favorite rows; unavailable favorites remain visible in user's list and removable. | Source: PRD §9.8 | Priority: P0 | Impact: Favorite model/service | Status: Pending
- **REQ-015** (`FR-REP-01`, `FR-REP-02`): Logged-in student submits max one open report per listing. Admin resolves reports (`dismiss` or `remove_listing` cascade) with mandatory note + audit. | Source: PRD §9.8 | Priority: P0 | Impact: Report model/service | Status: Pending

### Graduation Clearance & Bundles
- **REQ-016** (`FR-CLR-01`..`04`): Verified student with `graduationYear` can flag listings as Graduation Clearance and create 2–20 item indivisible bundles (`name`, `quantity` 1–99, `condition`, optional `notes`). Clearance hub counts (`listed`, `available`, `handedOver`, `bundlesCount`) derive from persisted records. | Source: PRD §9.9 | Priority: P0 | Impact: Listing validation, discovery stats | Status: Pending

### Notifications, Dashboards & Admin Operations
- **REQ-017** (`FR-NOTIF-01`, `FR-NOTIF-02`): In-app notifications written atomically in business mutations with allow-listed internal routes and zero sensitive contact info; mark one/all read. | Source: PRD §9.10 | Priority: P0 | Impact: Notification model/service | Status: Pending
- **REQ-018** (`FR-DASH-01`, `FR-ADM-01`..`05`): Student & Admin dashboards derive all metrics from persisted records (distinguishing `mutual` vs `admin_force` completions). Admin block student executes full seller/buyer cascade atomically & invalidates sessions; unblocking does not restore removed listings/cancelled requests. Every consequential admin action writes an append-only `AuditEvent` atomically. | Source: PRD §9.10 | Priority: P0 | Impact: Admin, Dashboard, Audit services | Status: Pending

### Non-Functional & Architecture Requirements
- **REQ-019**: Multi-tenant isolation (`TenantContext` resolved server-side from host/domain map, never from client body/query; every query scoped by `tenantId`), CSRF protection on cookie-authenticated writes, security headers (Helmet/CSP), structured JSON logging with correlation IDs & redaction, and environment-gated demo fixtures (`NODE_ENV !== 'production'`). | Source: PRD §12, §18 & Architecture PDF | Priority: P0 | Impact: Middlewares, config, logger, tests | Status: Pending
- **REQ-020** (ASSUMPTION): When `MONGODB_URI` is not set in `development` or `test`, the server boots an embedded `mongodb-memory-server` replica set (or requires `MONGODB_URI` in production) so multi-document transactions and compound indexes work locally without external `mongod` installation. | Source: ASSUMPTION (recorded in DECISIONS.md) | Priority: P0 | Impact: `config/database.ts`, tests | Status: Pending
