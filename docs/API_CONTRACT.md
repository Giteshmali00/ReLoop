# API Contract — ReLoop (`/api/v1`)

All endpoints return JSON. Protected state-changing routes require `reloop_sid` cookie + `X-CSRF-Token` header.

## Health & Auth
- `GET /api/v1/health` (Public) -> `200 { ok, tenant, college, db }`
- `GET /api/v1/auth/me` (Public/Optional Auth) -> `200 { user: SelfUser | null, unreadNotifications, csrfToken }`
- `POST /api/v1/auth/register` (Public) -> Body `{ name, email, password, phone? }` -> `201 { user, csrfToken }` | Errors: `400`, `409`
- `POST /api/v1/auth/login` (Public, throttled) -> Body `{ email, password, next? }` -> `200 { user, next, csrfToken }` | Errors: `401`, `403`, `429`
- `POST /api/v1/auth/demo-login` (Dev-only gated) -> Body `{ userId }` -> `200 { user, csrfToken }` | Errors: `403`, `404`
- `POST /api/v1/auth/logout` (Auth optional + CSRF if authed) -> `200 { ok: true }`
- `PATCH /api/v1/auth/profile` (Auth + CSRF) -> Body `{ name?, phone?, graduationYear?, showCoursePublicly? }` -> `200 { user }`
- `POST /api/v1/auth/change-password` (Auth + CSRF) -> Body `{ currentPassword, newPassword }` -> `200 { ok: true }`

## Discovery & Public Profiles
- `GET /api/v1/categories` (Public) -> `200 { categories }` (active only)
- `GET /api/v1/listings` (Public/Optional Auth) -> Query `{ q?, category?, type?, condition?, clearance?, minPrice?, maxPrice?, sort?, page?, pageSize? }` -> `200 { items, pagination, clearanceStats }`
- `GET /api/v1/listings/:id` (Public/Optional Auth) -> `200 { listing, myRequest, incomingRequests, activeHandoverId }` | `404` if hidden/missing
- `GET /api/v1/profiles/:id` (Public) -> `200 { profile, approvedListings, reviews }` | `404` if blocked/non-student

## Student Verification
- `GET /api/v1/verification` (Auth: Student) -> `200 { verificationStatus, submissions }` (no private image URL)
- `POST /api/v1/verification` (Auth: Student + CSRF) -> Body `{ enrolmentNumber, course, yearOfStudy, graduationYear, consentAccepted, idImage }` -> `201 { user, submission }` | `400`, `409`

## Listings CRUD (Verified Student)
- `POST /api/v1/listings` (Verified Student + CSRF) -> `201 { listing }`
- `PATCH /api/v1/listings/:id` (Verified Student Owner + CSRF) -> `200 { listing }` | `404`, `409`
- `POST /api/v1/listings/:id/withdraw` (Verified Student Owner + CSRF) -> Body `{ reason? }` -> `200 { listing }` | `404`, `409`

## Favorites & Reports
- `GET /api/v1/favorites` (Auth: Student) -> `200 { items }`
- `POST /api/v1/favorites/:listingId` (Auth: Student + CSRF) -> `200 { favorited: true, favoritesCount }`
- `DELETE /api/v1/favorites/:listingId` (Auth: Student + CSRF) -> `200 { favorited: false, favoritesCount }`
- `POST /api/v1/reports` (Auth: Student + CSRF) -> Body `{ listingId, reason, detail? }` -> `201 { report }` | `404`, `409`

## Buyer Requests (Verified Student)
- `POST /api/v1/requests` (Verified Student + CSRF) -> Body `{ listingId, message, offerPrice?, exchangeOffer? }` -> `201 { request }` | `400`, `403`, `409`
- `POST /api/v1/requests/:id/cancel` (Verified Buyer + CSRF) -> `200 { request }`
- `POST /api/v1/requests/:id/accept` (Verified Seller + CSRF) -> `200 { request, handover }` (Atomic one-buyer) | `409`
- `POST /api/v1/requests/:id/decline` (Verified Seller + CSRF) -> Body `{ reason? }` -> `200 { request }`

## Handovers & Reviews
- `GET /api/v1/handovers/:id` (Participant or Admin) -> `200 { handover, listing, request, seller, buyer, counterpartPhone, myReview, counterpartReview }`
- `POST /api/v1/handovers/:id/plan` (Verified Participant + CSRF) -> Body `{ location, scheduledAt, note? }` -> `200 { handover }`
- `POST /api/v1/handovers/:id/confirm-plan` (Verified Non-Proposer + CSRF) -> `200 { handover }`
- `POST /api/v1/handovers/:id/confirm-completion` (Verified Participant + CSRF) -> `200 { handover }`
- `POST /api/v1/handovers/:id/cancel` (Verified Participant + CSRF) -> Body `{ outcome: 'cancelled' | 'failed', reason }` -> `200 { handover }`
- `POST /api/v1/reviews` (Verified Participant after completed handover + CSRF) -> Body `{ handoverId, rating, comment? }` -> `201 { review }`

## Student Dashboard & Notifications
- `GET /api/v1/dashboard/student` (Auth: Student) -> `200 { counts, myListings, myRequests, incomingRequests, openHandovers, reviewsDue, notifications }`
- `POST /api/v1/notifications/:id/read` (Auth + CSRF) -> `200 { ok: true }`
- `POST /api/v1/notifications/read-all` (Auth + CSRF) -> `200 { ok: true }`

## Admin Console (Auth: Admin)
- `GET /api/v1/admin/overview` -> `200 { stats, staleHandovers, openReports, recentAuditEvents }`
- `GET /api/v1/admin/verifications` -> `200 { items }`
- `GET /api/v1/admin/verifications/:id/id-image` (`Cache-Control: no-store`) -> `200 { imageUrl }`
- `POST /api/v1/admin/verifications/:id/decide` (+ CSRF) -> Body `{ decision: 'approved' | 'rejected', reason? }` -> `200 { status, audit }`
- `GET /api/v1/admin/listings?status=...` -> `200 { items }`
- `POST /api/v1/admin/listings/:id/moderate` (+ CSRF) -> Body `{ action: 'approve' | 'reject' | 'remove', reason? }` -> `200 { listing }`
- `GET /api/v1/admin/students?q=...&verificationStatus=...&accountStatus=...` -> `200 { items }`
- `POST /api/v1/admin/students/:id/status` (+ CSRF) -> Body `{ action: 'block' | 'unblock', reason }` -> `200 { student }`
- `GET /api/v1/admin/handovers` -> `200 { items }`
- `POST /api/v1/admin/handovers/:id/force` (+ CSRF) -> Body `{ action: 'force_complete' | 'force_cancel', note }` -> `200 { handover }`
- `GET /api/v1/admin/reports` -> `200 { items }`
- `POST /api/v1/admin/reports/:id/resolve` (+ CSRF) -> Body `{ action: 'dismiss' | 'remove_listing', note }` -> `200 { report }`
- `GET /api/v1/admin/reviews` -> `200 { items }`
- `POST /api/v1/admin/reviews/:id/visibility` (+ CSRF) -> Body `{ hidden, reason? }` -> `200 { review }`
- `GET /api/v1/admin/categories` -> `200 { items }`
- `POST /api/v1/admin/categories` (+ CSRF) -> Body `{ name }` -> `201 { category }`
- `PATCH /api/v1/admin/categories/:id` (+ CSRF) -> Body `{ name?, active? }` -> `200 { category }`

## Media Delivery
- `GET /api/v1/media/public/:tenantId/:filename` (Public, only serves public listing media) -> binary image with safe headers
