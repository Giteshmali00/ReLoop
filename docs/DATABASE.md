# Database Design — ReLoop (MongoDB)

## Tenancy & Integrity Principles
- Shared database with shared collections.
- Every tenant-owned document stores immutable `tenantId` (indexed as leading key in compound indexes).
- No hard deletion of users, listings, requests, handovers, reviews, reports, or audit events.
- Timestamps persisted in UTC (`Date`); UI formats in `Asia/Kolkata`.
- MongoDB replica-set required for multi-document ACID transactions.

## Collections & Schemas

### 1. `tenants` (Platform Registry)
- `tenantId` (String, unique), `name`, `collegeName`, `domains` (`string[]`), `active` (Boolean), `config` (maxListingsPerUser, handoverWindowMinMinutes, handoverWindowMaxDays), `createdAt`.

### 2. `users`
- `id` (String, unique within tenant), `tenantId`, `name`, `email` (lowercased), `passwordHash`, `role` (`'student' | 'admin'`), `accountStatus` (`'active' | 'blocked'`), `blockedReason`, `blockedAt`, `verificationStatus` (`'not_submitted' | 'pending' | 'verified' | 'rejected'`), `college`, `phone`, `avatarUrl`, `enrolmentNumber`, `course`, `yearOfStudy`, `graduationYear`, `showCoursePublicly` (Boolean), `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, email: 1 }` (unique), `{ tenantId: 1, role: 1, accountStatus: 1, verificationStatus: 1 }`.

### 3. `sessions`
- `sid` (String, unique), `tenantId`, `userId`, `csrfToken`, `createdAt`, `expiresAt` (Date).
- **Indexes**: `{ sid: 1 }` (unique), `{ expiresAt: 1 }` (TTL `expireAfterSeconds: 0`), `{ tenantId: 1, userId: 1 }`.

### 4. `verifications`
- `id`, `tenantId`, `userId`, `enrolmentNumber`, `course`, `yearOfStudy`, `graduationYear`, `consentAccepted`, `privateImageKey` (storage key in private domain, cleared on purge), `privateImageMime`, `status` (`'pending' | 'approved' | 'rejected'`), `rejectionReason`, `adminNote`, `decidedBy`, `decidedAt`, `submittedAt`, `purgedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, userId: 1, status: 1 }` (partial unique index on `status: 'pending'` to prevent concurrent pending submissions), `{ tenantId: 1, status: 1, submittedAt: -1 }`.

### 5. `categories`
- `id`, `tenantId`, `name`, `normalizedName` (lowercased), `active` (Boolean), `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, normalizedName: 1 }` (unique).

### 6. `listings`
- `id`, `tenantId`, `sellerId`, `title`, `description`, `categoryId`, `listingType` (`'sell' | 'donate' | 'exchange'`), `condition` (`'New' | 'Like New' | 'Good' | 'Fair'`), `price`, `originalPrice`, `exchangeWanted`, `pickupArea`, `images` (`string[]`, 1–5 public URLs/keys), `isClearance` (Boolean), `graduationYear`, `isBundle` (Boolean), `bundleItems` (`[{ id, name, quantity, condition, notes }]`), `status` (`'pending_approval' | 'approved' | 'rejected' | 'reserved' | 'completed' | 'withdrawn' | 'removed'`), `moderationReason`, `moderatedBy`, `moderatedAt`, `withdrawReason`, `viewsCount`, `favoritesCount`, `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, status: 1, createdAt: -1 }`, `{ tenantId: 1, status: 1, categoryId: 1, listingType: 1, condition: 1 }`, `{ tenantId: 1, isClearance: 1, status: 1 }`, `{ tenantId: 1, sellerId: 1, updatedAt: -1 }`.

### 7. `requests`
- `id`, `tenantId`, `listingId`, `buyerId`, `sellerId`, `requestType` (`'buy' | 'claim' | 'exchange'`), `offerPrice`, `exchangeOffer`, `message`, `status` (`'pending' | 'accepted' | 'rejected' | 'cancelled' | 'closed' | 'completed'`), `decisionReason`, `closeReason`, `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, listingId: 1, buyerId: 1 }` (partial unique on `status: { $in: ['pending', 'accepted'] }` enforcing one live request per buyer/listing), `{ tenantId: 1, listingId: 1, status: 1 }`, `{ tenantId: 1, buyerId: 1, createdAt: -1 }`, `{ tenantId: 1, sellerId: 1, status: 1 }`.

### 8. `handovers`
- `id`, `code`, `tenantId`, `listingId`, `requestId`, `sellerId`, `buyerId`, `status` (`'awaiting_plan' | 'planned' | 'completed' | 'cancelled' | 'failed'`), `plan` (`{ location, scheduledAt, note, proposedBy, proposedAt, confirmedBy, confirmedAt }`), `sellerConfirmedAt`, `buyerConfirmedAt`, `completedAt`, `completedBy` (`'mutual' | 'admin_force'`), `planSkipped`, `closeReason`, `closedBy`, `adminForceNote`, `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, listingId: 1 }` (partial unique on `status: { $in: ['awaiting_plan', 'planned'] }` enforcing at most one open handover per listing), `{ tenantId: 1, sellerId: 1, updatedAt: -1 }`, `{ tenantId: 1, buyerId: 1, updatedAt: -1 }`.

### 9. `reviews`
- `id`, `tenantId`, `handoverId`, `listingId`, `reviewerId`, `revieweeId`, `rating` (1–5), `comment`, `hidden` (Boolean), `hideReason`, `moderatedBy`, `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, handoverId: 1, reviewerId: 1 }` (unique), `{ tenantId: 1, revieweeId: 1, hidden: 1 }`.

### 10. `favorites`
- `id`, `tenantId`, `userId`, `listingId`, `createdAt`.
- **Indexes**: `{ tenantId: 1, userId: 1, listingId: 1 }` (unique), `{ tenantId: 1, listingId: 1 }`.

### 11. `reports`
- `id`, `code`, `tenantId`, `listingId`, `reporterId`, `reason`, `detail`, `status` (`'open' | 'dismissed' | 'action_taken'`), `resolutionNote`, `resolvedBy`, `resolvedAt`, `createdAt`, `updatedAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, listingId: 1, reporterId: 1 }` (partial unique on `status: 'open'`), `{ tenantId: 1, status: 1, createdAt: -1 }`.

### 12. `notifications`
- `id`, `tenantId`, `userId`, `type`, `message`, `targetRoute`, `read` (Boolean), `createdAt`.
- **Indexes**: `{ tenantId: 1, id: 1 }` (unique), `{ tenantId: 1, userId: 1, read: 1, createdAt: -1 }`.

### 13. `auditevents` (Append-only)
- `id`, `tenantId`, `actorId`, `actorName`, `action`, `entityType`, `entityId`, `summary`, `reason`, `correlationId`, `createdAt`.
- **Indexes**: `{ tenantId: 1, createdAt: -1 }`, `{ tenantId: 1, entityType: 1, entityId: 1 }`.

### 14. `outboxjobs`
- `id`, `tenantId`, `jobType` (`'purge_verification_image' | 'cleanup_orphan_media'`), `payload`, `status` (`'pending' | 'processing' | 'completed' | 'dead_letter'`), `attempts`, `maxAttempts`, `nextAttemptAt`, `lastError`, `createdAt`, `updatedAt`.
- **Indexes**: `{ status: 1, nextAttemptAt: 1 }`, `{ tenantId: 1, createdAt: -1 }`.
