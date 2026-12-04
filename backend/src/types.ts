export type UserRole = 'student' | 'admin';
export type AccountStatus = 'active' | 'blocked';
export type VerificationStatus = 'not_submitted' | 'pending' | 'verified' | 'rejected';

export type ListingType = 'sell' | 'donate' | 'exchange';
export type ListingCondition = 'New' | 'Like New' | 'Good' | 'Fair';
export type ListingStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'reserved'
  | 'completed'
  | 'withdrawn'
  | 'removed';

export type RequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'closed'
  | 'completed';

export type HandoverStatus =
  | 'awaiting_plan'
  | 'planned'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type ReportStatus = 'open' | 'dismissed' | 'action_taken';

export interface TenantConfig {
  handoverWindowMinMinutes: number;
  handoverWindowMaxDays: number;
  maxPhotosPerListing: number;
}

export interface TenantContext {
  tenantId: string;
  collegeName: string;
  requestId: string;
  config: TenantConfig;
}

export interface PublicSellerSummary {
  id: string;
  name: string;
  avatarUrl?: string;
  verificationStatus: VerificationStatus;
  college: string;
  course?: string;
  graduationYear?: number;
  ratingAverage: number | null;
  reviewCount: number;
  completedHandovers: number;
}

export interface User {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  blockedReason?: string;
  blockedAt?: string;
  verificationStatus: VerificationStatus;
  college: string;
  phone?: string;
  avatarUrl?: string;
  enrolmentNumber?: string;
  course?: string;
  yearOfStudy?: number;
  graduationYear?: number;
  showCoursePublicly: boolean;
  createdAt: string;
}

export interface VerificationSubmission {
  id: string;
  tenantId: string;
  userId: string;
  enrolmentNumber: string;
  course: string;
  yearOfStudy: number;
  graduationYear: number;
  consentAccepted: boolean;
  privateImageKey?: string;
  privateImageMime?: string;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  adminNote?: string;
  decidedBy?: string;
  decidedAt?: string;
  submittedAt: string;
  purgedAt?: string;
}

export interface Category {
  id: string;
  tenantId: string;
  name: string;
  normalizedName?: string;
  active: boolean;
  createdAt: string;
}

export interface BundleItem {
  id: string;
  name: string;
  quantity: number;
  condition: ListingCondition;
  notes?: string;
}

export interface Listing {
  id: string;
  tenantId: string;
  sellerId: string;
  title: string;
  description: string;
  categoryId: string;
  listingType: ListingType;
  condition: ListingCondition;
  price?: number;
  originalPrice?: number;
  exchangeWanted?: string;
  pickupArea: string;
  images: string[];
  isClearance: boolean;
  graduationYear?: number;
  isBundle: boolean;
  bundleItems: BundleItem[];
  status: ListingStatus;
  moderationReason?: string;
  moderatedBy?: string;
  moderatedAt?: string;
  withdrawReason?: string;
  viewsCount: number;
  favoritesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ListingRequest {
  id: string;
  tenantId: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  requestType: 'buy' | 'claim' | 'exchange';
  offerPrice?: number;
  exchangeOffer?: string;
  message: string;
  status: RequestStatus;
  decisionReason?: string;
  closeReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HandoverPlan {
  location: string;
  scheduledAt: string;
  note?: string;
  proposedBy: string;
  proposedAt: string;
  confirmedBy?: string;
  confirmedAt?: string;
}

export interface Handover {
  id: string;
  code: string;
  tenantId: string;
  listingId: string;
  requestId: string;
  sellerId: string;
  buyerId: string;
  status: HandoverStatus;
  plan?: HandoverPlan;
  sellerConfirmedAt?: string;
  buyerConfirmedAt?: string;
  completedAt?: string;
  completedBy?: 'mutual' | 'admin_force';
  planSkipped?: boolean;
  closeReason?: string;
  closedBy?: string;
  adminForceNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  tenantId: string;
  handoverId: string;
  listingId: string;
  reviewerId: string;
  revieweeId: string;
  rating: number;
  comment?: string;
  hidden: boolean;
  hideReason?: string;
  moderatedBy?: string;
  createdAt: string;
}

export interface Favorite {
  id: string;
  tenantId: string;
  userId: string;
  listingId: string;
  createdAt: string;
}

export interface Report {
  id: string;
  code: string;
  tenantId: string;
  listingId: string;
  reporterId: string;
  reason: string;
  detail?: string;
  status: ReportStatus;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  tenantId: string;
  userId: string;
  type: string;
  message: string;
  targetRoute: string;
  read: boolean;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  reason?: string;
  correlationId?: string;
  createdAt: string;
}

export interface SessionRecord {
  sid: string;
  tenantId: string;
  userId: string;
  csrfToken: string;
  createdAt: string;
  expiresAt: string;
}

export interface OutboxJob {
  id: string;
  tenantId: string;
  jobType: 'purge_verification_image' | 'cleanup_orphan_media';
  payload: Record<string, string>;
  status: 'pending' | 'processing' | 'completed' | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}
