# Business Rules — ReLoop

Every business rule below MUST be enforced server-side in Domain Services and/or persistence constraints.

## Eligibility & Access
- **BR-001**: Public visitors may browse only `approved` listings (from `active` sellers) and safe public student profiles (`role=student`, `accountStatus=active`). Pending, rejected, withdrawn, and removed listings behave as `404 Not Found` to non-owners/non-admins.
- **BR-002**: Only `role=student`, `accountStatus=active`, `verificationStatus=verified` students can create/edit/withdraw listings, create requests, or manage handovers/reviews.
- **BR-003**: Administrators (`role=admin`) cannot perform student trading actions (create listings, send requests, report as student, or participate in handovers).
- **BR-004**: Blocked users (`accountStatus=blocked`) cannot sign in and have all active sessions invalidated immediately.
- **BR-005**: Tenant boundary: `session.tenantId === requestTenantContext.tenantId`; every query and insert is scoped by server-resolved `tenantId`.

## Verification Lifecycle
- **BR-006**: Allowed transitions: `not_submitted -> pending`, `pending -> verified | rejected`, `rejected -> pending`. Duplicate pending or already-verified submissions are refused (`409`).
- **BR-007**: Admin rejection requires a 10–255 char reason; every decision creates a student notification, an append-only `AuditEvent`, and enqueues private ID image purge.
- **BR-008**: Verified college/enrolment identity fields cannot be silently altered by profile edits after verification.

## Listings, Clearance & Bundles
- **BR-009**: Every newly created or seller-edited listing enters `pending_approval` and is hidden from public discovery until admin approval.
- **BR-010**: `sell` requires positive INR `price` (<= 99,999.99) and optional `originalPrice >= price`; `donate` has no price/exchangeWanted; `exchange` requires `exchangeWanted` (5–255 chars) and has no price.
- **BR-011**: Graduation Clearance flag requires a declared `graduationYear` on the verified student's profile.
- **BR-012**: A bundle requires 2–20 item rows (`name`, `quantity` 1–99, `condition`, optional `notes`) and is moderated, requested, reserved, and handed over as one indivisible unit.
- **BR-013**: Sellers may edit `pending_approval`, `rejected`, or `approved` listings only when zero `pending` or `accepted` requests exist; editing returns the listing to `pending_approval`.
- **BR-014**: Sellers cannot withdraw a `reserved`, `completed`, `withdrawn`, or `removed` listing. Withdrawing closes all `pending` requests and notifies buyers.
- **BR-015**: Admin listing removal requires a 10–255 char reason, transitions listing to `removed` (never reopens), closes open handovers & pending requests, resolves open reports, notifies affected parties, and records an `AuditEvent`.

## Requests & Exactly-One-Buyer Rule
- **BR-016**: Request type is derived server-side from listing type (`sell -> buy`, `donate -> claim`, `exchange -> exchange`).
- **BR-017**: Self-requests, requests to non-`approved` listings, duplicate live (`pending`/`accepted`) requests by the same buyer on the same listing, and re-requests by a previously `rejected` buyer on the same listing are refused.
- **BR-018**: Buyers may cancel only their own `pending` requests (`pending -> cancelled`).
- **BR-019**: Sellers may accept **at most one** `pending` request per listing. Acceptance executes atomically: conditional CAS `Listing(approved -> reserved)`, winner `Request(pending -> accepted)`, all other `pending` requests on that listing -> `closed` (fixed close reason), creates 1 `Handover(awaiting_plan)`, and writes notifications.

## Handover & Two-Party Completion
- **BR-020**: Only handover participants (`sellerId` or `buyerId`) may propose/replace a meetup plan (`scheduledAt` 15 min to 30 days ahead). Proposing resets prior plan confirmation and status to `awaiting_plan`.
- **BR-021**: Only the non-proposing participant can confirm the current meetup plan (`awaiting_plan -> planned`).
- **BR-022**: Meeting plan is optional. Both `seller` and `buyer` must independently confirm completion. First confirmation records timestamp and keeps handover open; second distinct confirmation atomically sets `Handover`, `Request`, and `Listing` to `completed` (`completedBy: 'mutual'`). Repeated confirmation by the same party is idempotent.
- **BR-023**: Either participant can cancel or report `failed` on an open handover with a 5–255 char reason. This closes the handover (`cancelled` or `failed`) and accepted request (`cancelled`), reopens the `reserved` listing to `approved`, and notifies previously closed buyers to submit a fresh request (old closed requests are never revived).
- **BR-024**: Contact phone is disclosed ONLY to the other handover participant during an open (`awaiting_plan` / `planned`) handover, never in public profiles, cards, requests, or notifications.
- **BR-025**: Admin `force_complete` and `force_cancel` require a 10–255 char audit note, update handover/request/listing consistently, notify both parties, and record an `AuditEvent`. `force_complete` sets `completedBy: 'admin_force'` (excluded from North Star mutual completions).

## Reviews, Favorites, Reports & Block Cascade
- **BR-026**: Reviews unlock only when `Handover.status === 'completed'`. Max one review per participant per handover; `revieweeId` is derived server-side. Admin hiding requires a 10–255 char reason; hidden reviews are excluded from public profiles & rating averages.
- **BR-027**: Favorites are idempotent per `(userId, listingId)`; listing `favoritesCount` equals actual favorite count.
- **BR-028**: Max one `open` report per `(reporterId, listingId)`. Resolving a report updates all `open` reports on that listing consistently and writes an `AuditEvent`.
- **BR-029**: Blocking a student atomically invalidates their sessions, removes their active/pending/reserved listings (closing open handovers/requests), cancels their pending buyer requests, cancels their open buyer handovers (reopening those listings to `approved` and notifying sellers), and writes an `AuditEvent`. Unblocking never restores removed listings or cancelled requests.
