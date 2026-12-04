import type { ClientSession } from 'mongoose';
import {
  AuditEventModel,
  CategoryModel,
  FavoriteModel,
  HandoverModel,
  ListingModel,
  NotificationModel,
  OutboxJobModel,
  ReportModel,
  RequestModel,
  ReviewModel,
  SessionModel,
  UserModel,
  VerificationModel,
  type AuditEventDoc,
  type CategoryDoc,
  type HandoverDoc,
  type ListingDoc,
  type NotificationDoc,
  type ReportDoc,
  type RequestDoc,
  type ReviewDoc,
  type UserDoc,
  type VerificationDoc,
} from '../models/index.ts';
import type { PublicSellerSummary } from '../../src/types.ts';
import type { AuditEvent, Handover, Listing, ListingRequest, Notification, Report, Review, User } from '../types.ts';
import { newId } from '../utils/crypto.ts';
import { isSafeInternalRoute } from '../validation.ts';

export function sanitizeSelfUser(user: Pick<
  User | UserDoc,
  | 'id'
  | 'tenantId'
  | 'name'
  | 'email'
  | 'role'
  | 'accountStatus'
  | 'blockedReason'
  | 'blockedAt'
  | 'verificationStatus'
  | 'college'
  | 'phone'
  | 'avatarUrl'
  | 'enrolmentNumber'
  | 'course'
  | 'yearOfStudy'
  | 'graduationYear'
  | 'showCoursePublicly'
  | 'createdAt'
>) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
    blockedReason: user.blockedReason,
    blockedAt: user.blockedAt instanceof Date ? user.blockedAt.toISOString() : user.blockedAt,
    verificationStatus: user.verificationStatus,
    college: user.college,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    enrolmentNumber: user.enrolmentNumber,
    course: user.course,
    yearOfStudy: user.yearOfStudy,
    graduationYear: user.graduationYear,
    showCoursePublicly: user.showCoursePublicly,
    createdAt: user.createdAt instanceof Date ? user.createdAt.toISOString() : user.createdAt,
  };
}

export function serializeListing(doc: ListingDoc): Listing {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    sellerId: doc.sellerId,
    title: doc.title,
    description: doc.description,
    categoryId: doc.categoryId,
    listingType: doc.listingType,
    condition: doc.condition,
    price: doc.price,
    originalPrice: doc.originalPrice,
    exchangeWanted: doc.exchangeWanted,
    pickupArea: doc.pickupArea,
    images: doc.images,
    isClearance: doc.isClearance,
    graduationYear: doc.graduationYear,
    isBundle: doc.isBundle,
    bundleItems: doc.bundleItems || [],
    status: doc.status,
    moderationReason: doc.moderationReason,
    moderatedBy: doc.moderatedBy,
    moderatedAt: doc.moderatedAt ? doc.moderatedAt.toISOString() : undefined,
    withdrawReason: doc.withdrawReason,
    viewsCount: doc.viewsCount,
    favoritesCount: doc.favoritesCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeRequest(doc: RequestDoc): ListingRequest {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    listingId: doc.listingId,
    buyerId: doc.buyerId,
    sellerId: doc.sellerId,
    requestType: doc.requestType,
    offerPrice: doc.offerPrice,
    exchangeOffer: doc.exchangeOffer,
    message: doc.message,
    status: doc.status,
    decisionReason: doc.decisionReason,
    closeReason: doc.closeReason,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeHandover(doc: HandoverDoc): Handover {
  return {
    id: doc.id,
    code: doc.code,
    tenantId: doc.tenantId,
    listingId: doc.listingId,
    requestId: doc.requestId,
    sellerId: doc.sellerId,
    buyerId: doc.buyerId,
    status: doc.status,
    plan: doc.plan
      ? {
          location: doc.plan.location,
          scheduledAt: doc.plan.scheduledAt.toISOString(),
          note: doc.plan.note,
          proposedBy: doc.plan.proposedBy,
          proposedAt: doc.plan.proposedAt.toISOString(),
          confirmedBy: doc.plan.confirmedBy,
          confirmedAt: doc.plan.confirmedAt ? doc.plan.confirmedAt.toISOString() : undefined,
        }
      : undefined,
    sellerConfirmedAt: doc.sellerConfirmedAt ? doc.sellerConfirmedAt.toISOString() : undefined,
    buyerConfirmedAt: doc.buyerConfirmedAt ? doc.buyerConfirmedAt.toISOString() : undefined,
    completedAt: doc.completedAt ? doc.completedAt.toISOString() : undefined,
    completedBy: doc.completedBy,
    planSkipped: doc.planSkipped,
    closeReason: doc.closeReason,
    closedBy: doc.closedBy,
    adminForceNote: doc.adminForceNote,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function serializeReview(doc: ReviewDoc): Review {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    handoverId: doc.handoverId,
    listingId: doc.listingId,
    reviewerId: doc.reviewerId,
    revieweeId: doc.revieweeId,
    rating: doc.rating,
    comment: doc.comment,
    hidden: doc.hidden,
    hideReason: doc.hideReason,
    moderatedBy: doc.moderatedBy,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeReport(doc: ReportDoc): Report {
  return {
    id: doc.id,
    code: doc.code,
    tenantId: doc.tenantId,
    listingId: doc.listingId,
    reporterId: doc.reporterId,
    reason: doc.reason,
    detail: doc.detail,
    status: doc.status,
    resolutionNote: doc.resolutionNote,
    resolvedBy: doc.resolvedBy,
    resolvedAt: doc.resolvedAt ? doc.resolvedAt.toISOString() : undefined,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeNotification(doc: NotificationDoc): Notification {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    userId: doc.userId,
    type: doc.type,
    message: doc.message,
    targetRoute: doc.targetRoute,
    read: doc.read,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeAudit(doc: AuditEventDoc): AuditEvent {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    actorId: doc.actorId,
    actorName: doc.actorName,
    action: doc.action,
    entityType: doc.entityType,
    entityId: doc.entityId,
    summary: doc.summary,
    reason: doc.reason,
    correlationId: doc.correlationId,
    createdAt: doc.createdAt.toISOString(),
  };
}

export function serializeVerificationSafe(doc: VerificationDoc) {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    userId: doc.userId,
    enrolmentNumber: doc.enrolmentNumber,
    course: doc.course,
    yearOfStudy: doc.yearOfStudy,
    graduationYear: doc.graduationYear,
    consentAccepted: doc.consentAccepted,
    status: doc.status,
    rejectionReason: doc.rejectionReason,
    adminNote: doc.adminNote,
    decidedBy: doc.decidedBy,
    decidedAt: doc.decidedAt ? doc.decidedAt.toISOString() : undefined,
    submittedAt: doc.submittedAt.toISOString(),
  };
}

export function serializeCategory(doc: CategoryDoc) {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    name: doc.name,
    active: doc.active,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function buildPublicSellerSummaries(
  tenantId: string,
  users: UserDoc[]
): Promise<Map<string, PublicSellerSummary>> {
  const userIds = Array.from(new Set(users.map((u) => u.id)));
  if (userIds.length === 0) return new Map();

  const [reviewAgg, handoverDocs] = await Promise.all([
    ReviewModel.aggregate<{ _id: string; count: number; avg: number }>([
      { $match: { tenantId, revieweeId: { $in: userIds }, hidden: false } },
      { $group: { _id: '$revieweeId', count: { $sum: 1 }, avg: { $avg: '$rating' } } },
    ]),
    HandoverModel.find({
      tenantId,
      status: 'completed',
      $or: [{ sellerId: { $in: userIds } }, { buyerId: { $in: userIds } }],
    })
      .select('sellerId buyerId')
      .lean(),
  ]);

  const reviewMap = new Map(reviewAgg.map((r) => [r._id, r]));
  const handoverCounts = new Map<string, number>();
  for (const h of handoverDocs) {
    handoverCounts.set(h.sellerId, (handoverCounts.get(h.sellerId) || 0) + 1);
    handoverCounts.set(h.buyerId, (handoverCounts.get(h.buyerId) || 0) + 1);
  }

  const out = new Map<string, PublicSellerSummary>();
  for (const seller of users) {
    const rev = reviewMap.get(seller.id);
    out.set(seller.id, {
      id: seller.id,
      name: seller.name,
      avatarUrl: seller.avatarUrl,
      verificationStatus: seller.verificationStatus,
      college: seller.college,
      course: seller.showCoursePublicly ? seller.course : undefined,
      graduationYear: seller.showCoursePublicly ? seller.graduationYear : undefined,
      ratingAverage: rev ? Number(rev.avg.toFixed(1)) : null,
      reviewCount: rev ? rev.count : 0,
      completedHandovers: handoverCounts.get(seller.id) || 0,
    });
  }
  return out;
}

export async function buildPublicSellerSummary(
  tenantId: string,
  seller: UserDoc
): Promise<PublicSellerSummary> {
  const map = await buildPublicSellerSummaries(tenantId, [seller]);
  return map.get(seller.id)!;
}

export async function createNotificationRecord(
  params: {
    tenantId: string;
    userId: string;
    type: string;
    message: string;
    targetRoute: string;
  },
  session?: ClientSession
): Promise<void> {
  await NotificationModel.create(
    [
      {
        id: newId('notif', 4),
        tenantId: params.tenantId,
        userId: params.userId,
        type: params.type,
        message: params.message,
        targetRoute: isSafeInternalRoute(params.targetRoute),
        read: false,
        createdAt: new Date(),
      },
    ],
    session ? { session } : undefined
  );
}

export async function createAuditRecord(
  params: {
    tenantId: string;
    actor: Pick<User, 'id' | 'name'>;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    reason?: string;
    correlationId?: string;
  },
  session?: ClientSession
): Promise<AuditEvent> {
  const [created] = await AuditEventModel.create(
    [
      {
        id: newId('aud', 4),
        tenantId: params.tenantId,
        actorId: params.actor.id,
        actorName: params.actor.name,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        summary: params.summary,
        reason: params.reason,
        correlationId: params.correlationId,
        createdAt: new Date(),
      },
    ],
    session ? { session } : undefined
  );
  return serializeAudit(created);
}

export async function enqueueOutboxJob(
  params: {
    tenantId: string;
    jobType: 'purge_verification_image' | 'cleanup_orphan_media';
    payload: Record<string, string>;
  },
  session?: ClientSession
): Promise<void> {
  await OutboxJobModel.create(
    [
      {
        id: newId('job', 6),
        tenantId: params.tenantId,
        jobType: params.jobType,
        payload: params.payload,
        status: 'pending',
        attempts: 0,
        maxAttempts: 5,
        nextAttemptAt: new Date(),
      },
    ],
    session ? { session } : undefined
  );
}

export async function closeOpenHandoverForListingRemoval(
  params: {
    tenantId: string;
    listing: Pick<ListingDoc, 'id' | 'title'>;
    reason: string;
    actorLabel: string;
  },
  session: ClientSession
): Promise<void> {
  const now = new Date();
  const openHandovers = await HandoverModel.find({
    tenantId: params.tenantId,
    listingId: params.listing.id,
    status: { $in: ['awaiting_plan', 'planned'] },
  }).session(session);

  for (const handover of openHandovers) {
    handover.status = 'cancelled';
    handover.closeReason = params.reason;
    handover.closedBy = params.actorLabel;
    handover.updatedAt = now;
    await handover.save({ session });

    await RequestModel.updateOne(
      { tenantId: params.tenantId, id: handover.requestId, status: 'accepted' },
      { $set: { status: 'cancelled', closeReason: params.reason, updatedAt: now } },
      { session }
    );

    await createNotificationRecord(
      {
        tenantId: params.tenantId,
        userId: handover.buyerId,
        type: 'handover_cancelled',
        message: `Handover ${handover.code} for "${params.listing.title}" was closed because the listing was removed.`,
        targetRoute: '/dashboard',
      },
      session
    );
  }

  const pendingReqs = await RequestModel.find({
    tenantId: params.tenantId,
    listingId: params.listing.id,
    status: 'pending',
  }).session(session);

  if (pendingReqs.length > 0) {
    await RequestModel.updateMany(
      { tenantId: params.tenantId, listingId: params.listing.id, status: 'pending' },
      {
        $set: {
          status: 'closed',
          closeReason: 'Listing removed by campus moderation',
          updatedAt: now,
        },
      },
      { session }
    );

    for (const r of pendingReqs) {
      await createNotificationRecord(
        {
          tenantId: params.tenantId,
          userId: r.buyerId,
          type: 'request_closed',
          message: `Your request on "${params.listing.title}" was closed because the listing is no longer available.`,
          targetRoute: '/browse',
        },
        session
      );
    }
  }
}

export {
  CategoryModel,
  FavoriteModel,
  HandoverModel,
  ListingModel,
  NotificationModel,
  ReportModel,
  RequestModel,
  ReviewModel,
  SessionModel,
  UserModel,
  VerificationModel,
};
