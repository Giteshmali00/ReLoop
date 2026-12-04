# Security Specification — ReLoop

## Authentication & Session Security
- **Password Hashing**: Node `crypto.scrypt` with 16-byte random salt (`N=16384, r=8, p=1`, 64-byte key) and `crypto.timingSafeEqual` verification. Never store or log plaintext passwords or hashes in API responses.
- **Sessions**: Opaque 24-byte random hex `sid` stored in `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie (`reloop_sid`). Persisted in MongoDB `sessions` collection with TTL (`expiresAt`, 12-hour lifetime).
- **Session Rotation**: New `sid` and `csrfToken` issued on login and password change; old session deleted.
- **CSRF Protection**: `reloop_csrf` cookie (or `/api/v1/auth/me` token) paired with session `csrfToken`; required via `X-CSRF-Token` header on all cookie-authenticated state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) except public unauthenticated `/auth/login`, `/auth/register`, and dev `/auth/demo-login`.
- **Login Throttling & Rate Limiting**: Sliding-window per-IP/email throttling on `/auth/login` (8 failed attempts / 5 min -> `429`) plus Express rate limiting on `/api/v1/auth/*` and write endpoints.
- **Generic Auth Errors**: Unknown email and invalid password return identical `401` message (`Invalid email or password.`).

## Authorization & Tenant Isolation
- **Deny-by-Default**: Every protected route requires `requireAuth`, plus `requireStudent`, `requireVerifiedStudent`, or `requireAdmin`.
- **Live User Reload**: Session middleware reloads user from MongoDB on every authenticated request so `blocked` status or `verificationStatus` changes apply immediately.
- **Tenant Boundary**: `TenantContext` is resolved from `Host` header against `tenants` collection/allow-list; `session.tenantId === tenantContext.tenantId` is enforced on every authenticated request; `tenantId` in request body/query is ignored.
- **Object-Level Authorization**: Listing edits/withdraws check `listing.sellerId === user.id`; request accept/decline check `request.sellerId === user.id`; request cancel checks `request.buyerId === user.id`; handover actions check participant membership; reviewee is derived from handover.

## Upload & Media Security
- **File Inspection**: Validate real binary magic bytes (JPEG/PNG/WebP), enforce size limits (ID image <= 3 MB; listing photos <= 2 MB each, 1–5 photos; request <= 12 MB), max dimensions (4000x4000 px), and re-encode via `sharp` to strip EXIF/metadata and neutralize polyglots.
- **Private vs Public Separation**:
  - Private verification ID images are stored in `storage/private/<tenantId>/verifications/` and NEVER exposed on any public route or static directory.
  - Admin ID viewer (`/api/v1/admin/verifications/:id/id-image`) enforces `requireAdmin` + `Cache-Control: no-store, no-cache, must-revalidate, private`.
  - After verification decision, an `OutboxJob` purges the private ID file from storage and clears `privateImageKey`.
  - Public listing images are served safely from `storage/public/` (or validated pilot URLs).

## HTTP & Input Defenses
- **Headers**: `helmet` (CSP, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`), `app.disable('x-powered-by')`.
- **CORS**: Strict allow-list via `CORS_ORIGINS` (credentials allowed only for configured origins).
- **Injection Prevention**: Mongoose parameterized queries + `sanitizeFilter` / stripping `$`-prefixed keys from untrusted input + Zod schema validation on all inputs.
- **Safe Redirects**: `next` parameter and notification `targetRoute` validated against strict internal route allow-list (rejecting external, protocol-relative `//`, and `javascript:` URLs).
- **Error Non-Leakage & Redaction**: Stack traces, DB internals, secrets, passwords, tokens, phones, and ID images are never exposed in production error responses or structured logs.
