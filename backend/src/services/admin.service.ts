import { runInTransaction } from '../config/database.ts';
import { storageAdapter } from '../integrations/storage.ts';
import {
  AuditEventModel,
  CategoryModel,
  HandoverModel,
  ListingModel,
  ReportModel,
  RequestModel,
  ReviewModel,
  SessionModel,
  UserModel,
  VerificationModel,
} from '../models/index.ts';
import {
  closeOpenHandoverForListingRemoval,
  createAuditRecord,
  createNotificationRecord,
  enqueueOutboxJob,
  sanitizeSelfUser,
  serializeAudit,
  serializeCategory,
  serializeHandover,
  serializeListing,
  serializeReport,
  serializeReview,
  serializeVerificationSafe,
} from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { newId } from '../utils/crypto.ts';
import {
  validateAdminReason,
  validateName,
  validateOptionalReason,
} from '../validators/schemas.ts';

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const adminService = {
  async getOverview(ctx: TenantContext) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      pendingVerifications,
      pendingListings,
      pendingBundles,
      openReportDocs,
      mutuallyConfirmed,
      forceCompleted,
      staleHandoverDocs,
      recentAuditDocs,
    ] = await Promise.all([
      VerificationModel.countDocuments({ tenantId: ctx.tenantId, status: 'pending' }),
      ListingModel.countDocuments({ tenantId: ctx.tenantId, status: 'pending_approval' }),
      ListingModel.countDocuments({ tenantId: ctx.tenantId, status: 'pending_approval', isBundle: true }),
      ReportModel.find({ tenantId: ctx.tenantId, status: 'open' }).sort({ createdAt: -1 }).lean(),
      HandoverModel.countDocuments({
        tenantId: ctx.tenantId,
        status: 'completed',
        completedBy: 'mutual',
      }),
      HandoverModel.countDocuments({
        tenantId: ctx.tenantId,
        status: 'completed',
        completedBy: 'admin_force',
      }),
      HandoverModel.find({
        tenantId: ctx.tenantId,
        status: { $in: ['awaiting_plan', 'planned'] },
        createdAt: { $lt: sevenDaysAgo },
      })
        .sort({ createdAt: 1 })
        .lean(),
      AuditEventModel.find({ tenantId: ctx.tenantId }).sort({ createdAt: -1 }).limit(12).lean(),
    ]);

    const listingIds = Array.from(
      new Set([
        ...openReportDocs.map((r) => r.listingId),
        ...staleHandoverDocs.map((h) => h.listingId),
      ])
    );
    const listings = listingIds.length
      ? await ListingModel.find({ tenantId: ctx.tenantId, id: { $in: listingIds } })
          .select('id title')
          .lean()
      : [];
    const listingTitleMap = new Map(listings.map((l) => [l.id, l.title]));
    const nowMs = Date.now();

    return {
      stats: {
        pendingVerifications,
        pendingListings,
        pendingBundles,
        openReports: openReportDocs.length,
        mutuallyConfirmed,
        forceCompleted,
      },
      staleHandovers: staleHandoverDocs.map((h) => ({
        ...serializeHandover(h),
        listingTitle: listingTitleMap.get(h.listingId) || 'Listing',
        ageDays: Math.floor((nowMs - h.createdAt.getTime()) / (24 * 60 * 60 * 1000)),
      })),
      openReports: openReportDocs.map((r) => ({
        ...serializeReport(r),
        listingTitle: listingTitleMap.get(r.listingId) || 'Listing',
      })),
      recentAuditEvents: recentAuditDocs.map(serializeAudit),
    };
  },

  async getPendingVerifications(ctx: TenantContext) {
    const pendingDocs = await VerificationModel.find({ tenantId: ctx.tenantId, status: 'pending' })
      .sort({ submittedAt: -1 })
      .lean();
    if (pendingDocs.length === 0) return { items: [] };

    const userIds = pendingDocs.map((v) => v.userId);
    const [students, rejectedSubs] = await Promise.all([
      UserModel.find({ tenantId: ctx.tenantId, id: { $in: userIds } })
        .select('id name email')
        .lean(),
      VerificationModel.find({
        tenantId: ctx.tenantId,
        userId: { $in: userIds },
        status: 'rejected',
      })
        .select('userId')
        .lean(),
    ]);

    const studentMap = new Map(students.map((s) => [s.id, s]));
    const rejectedSet = new Set(rejectedSubs.map((r) => r.userId));

    const items = pendingDocs.map((v) => {
      const student = studentMap.get(v.userId);
      return {
        ...serializeVerificationSafe(v),
        hasPrivateImage: Boolean(v.privateImageKey),
        studentName: student?.name || 'Student',
        studentEmail: student?.email || '',
        isResubmission: rejectedSet.has(v.userId),
      };
    });
    return { items };
  },

  async getVerificationImage(ctx: TenantContext, verificationId: string) {
    const sub = await VerificationModel.findOne({
      tenantId: ctx.tenantId,
      id: verificationId,
      status: 'pending',
    }).lean();
    if (!sub || !sub.privateImageKey) {
      throw AppError.notFound('Private ID evidence is unavailable or purged.');
    }

    if (sub.privateImageKey.startsWith('pilot-url:')) {
      return { imageUrl: sub.privateImageKey.slice('pilot-url:'.length) };
    }

    const dataUrl = await storageAdapter.getPrivateObjectAsDataUrl(
      sub.privateImageKey,
      sub.privateImageMime || 'image/jpeg'
    );
    if (!dataUrl) {
      throw AppError.notFound('Private ID evidence is unavailable or purged.');
    }
    return { imageUrl: dataUrl };
  },

  async decideVerification(
    ctx: TenantContext,
    admin: User,
    verificationId: string,
    payload: { decision: 'approved' | 'rejected'; reason?: unknown }
  ) {
    let reason: string | undefined;
    if (payload.decision === 'rejected') {
      const checked = validateAdminReason(payload.reason);
      if (!checked) {
        throw AppError.badRequest('Rejection reason is mandatory (10–255 characters).');
      }
      reason = checked;
    } else {
      const opt = validateOptionalReason(payload.reason);
      if (opt === null) {
        throw AppError.badRequest('Approval note must be 255 characters or less.');
      }
      reason = opt;
    }

    return runInTransaction(async (session) => {
      const sub = await VerificationModel.findOne({
        tenantId: ctx.tenantId,
        id: verificationId,
      }).session(session);
      if (!sub) throw AppError.notFound('Verification submission not found.');
      if (sub.status !== 'pending') {
        throw AppError.conflict('This verification submission is no longer pending.', 'ALREADY_DECIDED');
      }

      const student = await UserModel.findOne({
        tenantId: ctx.tenantId,
        id: sub.userId,
      }).session(session);
      if (!student) throw AppError.notFound('Student account not found.');

      const now = new Date();
      const privateKeyToPurge = sub.privateImageKey;

      sub.status = payload.decision;
      sub.decidedBy = admin.id;
      sub.decidedAt = now;
      if (payload.decision === 'rejected') sub.rejectionReason = reason;
      else sub.adminNote = reason;
      sub.privateImageKey = undefined;
      sub.privateImageMime = undefined;
      sub.purgedAt = now;
      await sub.save({ session });

      student.verificationStatus = payload.decision === 'approved' ? 'verified' : 'rejected';
      await student.save({ session });

      if (privateKeyToPurge && !privateKeyToPurge.startsWith('pilot-url:')) {
        await enqueueOutboxJob(
          {
            tenantId: ctx.tenantId,
            jobType: 'purge_verification_image',
            payload: { verificationId: sub.id, storageKey: privateKeyToPurge },
          },
          session
        );
      }

      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: student.id,
          type: payload.decision === 'approved' ? 'verification_approved' : 'verification_rejected',
          message:
            payload.decision === 'approved'
              ? 'Your MET student ID verification was approved! You can now create listings and request items.'
              : `Your verification submission was rejected: ${reason}`,
          targetRoute: payload.decision === 'approved' ? '/dashboard' : '/verification',
        },
        session
      );

      const audit = await createAuditRecord(
        {
          tenantId: ctx.tenantId,
          actor: admin,
          action: payload.decision === 'approved' ? 'VERIFICATION_APPROVED' : 'VERIFICATION_REJECTED',
          entityType: 'verification',
          entityId: sub.id,
          summary: `${student.name} verification ${payload.decision}. Private ID purged.`,
          reason,
          correlationId: ctx.requestId,
        },
        session
      );

      return { status: sub.status, audit };
    });
  },

  async getListings(ctx: TenantContext, statusFilter = 'pending_approval') {
    const filter: Record<string, unknown> = { tenantId: ctx.tenantId };
    if (statusFilter !== 'all') {
      filter.status = statusFilter;
    }

    const [listingDocs, categories] = await Promise.all([
      ListingModel.find(filter).sort({ createdAt: -1 }).lean(),
      CategoryModel.find({ tenantId: ctx.tenantId }).lean(),
    ]);

    const sellerIds = Array.from(new Set(listingDocs.map((l) => l.sellerId)));
    const sellers = sellerIds.length
      ? await UserModel.find({ tenantId: ctx.tenantId, id: { $in: sellerIds } })
          .select('id name verificationStatus')
          .lean()
      : [];
    const sellerMap = new Map(sellers.map((s) => [s.id, s]));
    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    return {
      items: listingDocs.map((l) => ({
        ...serializeListing(l),
        categoryName: catMap.get(l.categoryId) || 'General',
        sellerName: sellerMap.get(l.sellerId)?.name || 'Student',
        sellerVerified: sellerMap.get(l.sellerId)?.verificationStatus === 'verified',
      })),
    };
  },

  async moderateListing(
    ctx: TenantContext,
    admin: User,
    listingId: string,
    payload: { action: 'approve' | 'reject' | 'remove'; reason?: unknown }
  ) {
    let reason: string | undefined;
    if (payload.action === 'reject' || payload.action === 'remove') {
      const checked = validateAdminReason(payload.reason);
      if (!checked) {
        throw AppError.badRequest('Moderation reason is required (10–255 characters).');
      }
      reason = checked;
    }

    return runInTransaction(async (session) => {
      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: listingId,
      }).session(session);
      if (!listing) throw AppError.notFound('Listing not found.');

      const now = new Date();
      const prevStatus = listing.status;

      if (payload.action === 'approve') {
        if (listing.status !== 'pending_approval') {
          throw AppError.conflict('Listing is no longer pending approval.');
        }
        listing.status = 'approved';
        listing.moderationReason = undefined;
        listing.moderatedBy = admin.id;
        listing.moderatedAt = now;
        listing.updatedAt = now;
        await listing.save({ session });

        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: listing.sellerId,
            type: 'listing_approved',
            message: `Your listing "${listing.title}" was approved by campus moderation.`,
            targetRoute: `/listings/${listing.id}`,
          },
          session
        );
        await createAuditRecord(
          {
            tenantId: ctx.tenantId,
            actor: admin,
            action: 'LISTING_APPROVED',
            entityType: 'listing',
            entityId: listing.id,
            summary: `"${listing.title}" moved ${prevStatus} → approved.`,
            correlationId: ctx.requestId,
          },
          session
        );
      } else if (payload.action === 'reject') {
        if (listing.status !== 'pending_approval') {
          throw AppError.conflict('Listing is no longer pending approval.');
        }
        listing.status = 'rejected';
        listing.moderationReason = reason;
        listing.moderatedBy = admin.id;
        listing.moderatedAt = now;
        listing.updatedAt = now;
        await listing.save({ session });

        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: listing.sellerId,
            type: 'listing_rejected',
            message: `Your listing "${listing.title}" was rejected: ${reason}`,
            targetRoute: `/edit-listing/${listing.id}`,
          },
          session
        );
        await createAuditRecord(
          {
            tenantId: ctx.tenantId,
            actor: admin,
            action: 'LISTING_REJECTED',
            entityType: 'listing',
            entityId: listing.id,
            summary: `"${listing.title}" rejected.`,
            reason,
            correlationId: ctx.requestId,
          },
          session
        );
      } else {
        if (listing.status === 'removed' || listing.status === 'completed') {
          throw AppError.conflict('Listing cannot be removed in its current state.');
        }
        listing.status = 'removed';
        listing.moderationReason = reason;
        listing.moderatedBy = admin.id;
        listing.moderatedAt = now;
        listing.updatedAt = now;
        await listing.save({ session });

        await closeOpenHandoverForListingRemoval(
          { tenantId: ctx.tenantId, listing, reason: reason!, actorLabel: admin.name },
          session
        );

        await ReportModel.updateMany(
          { tenantId: ctx.tenantId, listingId: listing.id, status: 'open' },
          {
            $set: {
              status: 'action_taken',
              resolutionNote: reason,
              resolvedBy: admin.id,
              resolvedAt: now,
            },
          },
          { session }
        );

        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: listing.sellerId,
            type: 'listing_removed',
            message: `Your listing "${listing.title}" was removed by moderation: ${reason}`,
            targetRoute: '/dashboard',
          },
          session
        );
        await createAuditRecord(
          {
            tenantId: ctx.tenantId,
            actor: admin,
            action: 'LISTING_REMOVED',
            entityType: 'listing',
            entityId: listing.id,
            summary: `"${listing.title}" removed from marketplace.`,
            reason,
            correlationId: ctx.requestId,
          },
          session
        );
      }

      return { listing: serializeListing(listing.toObject()) };
    });
  },

  async getStudents(
    ctx: TenantContext,
    query: { q?: string; verificationStatus?: string; accountStatus?: string }
  ) {
    const filter: Record<string, unknown> = { tenantId: ctx.tenantId, role: 'student' };
    if (query.verificationStatus && query.verificationStatus !== 'all') {
      filter.verificationStatus = query.verificationStatus;
    }
    if (query.accountStatus && query.accountStatus !== 'all') {
      filter.accountStatus = query.accountStatus;
    }
    if (query.q && query.q.trim()) {
      const rx = new RegExp(escapeRegex(query.q.trim()), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { enrolmentNumber: rx }];
    }

    const docs = await UserModel.find(filter).sort({ createdAt: -1 }).lean();
    return { items: docs.map(sanitizeSelfUser) };
  },

  async updateStudentStatus(
    ctx: TenantContext,
    admin: User,
    studentId: string,
    payload: { action: 'block' | 'unblock'; reason: unknown }
  ) {
    const reason = validateAdminReason(payload.reason);
    if (!reason) {
      throw AppError.badRequest('Reason is mandatory (10–255 characters).');
    }

    return runInTransaction(async (session) => {
      const student = await UserModel.findOne({
        tenantId: ctx.tenantId,
        id: studentId,
      }).session(session);
      if (!student) throw AppError.notFound('Student not found.');
      if (student.role === 'admin' || student.id === admin.id) {
        throw AppError.forbidden('Cannot block administrator accounts.');
      }

      const now = new Date();
      if (payload.action === 'block') {
        student.accountStatus = 'blocked';
        student.blockedReason = reason;
        student.blockedAt = now;
        await student.save({ session });

        // Revoke all sessions immediately
        await SessionModel.deleteMany({ tenantId: ctx.tenantId, userId: student.id }).session(
          session
        );

        // Seller cascade: remove active/pending/reserved listings and close open handovers/requests
        const sellerListings = await ListingModel.find({
          tenantId: ctx.tenantId,
          sellerId: student.id,
          status: { $in: ['approved', 'pending_approval', 'reserved'] },
        }).session(session);

        for (const listing of sellerListings) {
          listing.status = 'removed';
          listing.moderationReason = `Seller blocked: ${reason}`;
          listing.moderatedBy = admin.id;
          listing.moderatedAt = now;
          listing.updatedAt = now;
          await listing.save({ session });
          await closeOpenHandoverForListingRemoval(
            {
              tenantId: ctx.tenantId,
              listing,
              reason: `Seller account blocked: ${reason}`,
              actorLabel: admin.name,
            },
            session
          );
        }

        // Buyer cascade: cancel pending requests & cancel open handovers (reopening listings)
        await RequestModel.updateMany(
          { tenantId: ctx.tenantId, buyerId: student.id, status: 'pending' },
          {
            $set: {
              status: 'cancelled',
              closeReason: 'Buyer account blocked',
              updatedAt: now,
            },
          },
          { session }
        );

        const openBuyerHandovers = await HandoverModel.find({
          tenantId: ctx.tenantId,
          buyerId: student.id,
          status: { $in: ['awaiting_plan', 'planned'] },
        }).session(session);

        for (const h of openBuyerHandovers) {
          h.status = 'cancelled';
          h.closeReason = `Buyer account blocked: ${reason}`;
          h.closedBy = admin.name;
          h.updatedAt = now;
          await h.save({ session });

          await RequestModel.updateOne(
            { tenantId: ctx.tenantId, id: h.requestId },
            {
              $set: {
                status: 'cancelled',
                closeReason: h.closeReason,
                updatedAt: now,
              },
            },
            { session }
          );

          const reopenedListing = await ListingModel.findOneAndUpdate(
            { tenantId: ctx.tenantId, id: h.listingId, status: 'reserved' },
            { $set: { status: 'approved', updatedAt: now } },
            { returnDocument: 'after', session }
          );
          if (reopenedListing) {
            await createNotificationRecord(
              {
                tenantId: ctx.tenantId,
                userId: reopenedListing.sellerId,
                type: 'handover_cancelled',
                message: `Handover ${h.code} was cancelled and "${reopenedListing.title}" reopened to Approved.`,
                targetRoute: `/listings/${reopenedListing.id}`,
              },
              session
            );
          }
        }

        await createAuditRecord(
          {
            tenantId: ctx.tenantId,
            actor: admin,
            action: 'STUDENT_BLOCKED',
            entityType: 'user',
            entityId: student.id,
            summary: `Blocked ${student.name} and executed seller/buyer cascade.`,
            reason,
            correlationId: ctx.requestId,
          },
          session
        );
      } else {
        student.accountStatus = 'active';
        student.blockedReason = undefined;
        student.blockedAt = undefined;
        await student.save({ session });

        await createAuditRecord(
          {
            tenantId: ctx.tenantId,
            actor: admin,
            action: 'STUDENT_UNBLOCKED',
            entityType: 'user',
            entityId: student.id,
            summary: `Unblocked ${student.name} (removed listings and cancelled requests remain closed).`,
            reason,
            correlationId: ctx.requestId,
          },
          session
        );
      }

      return { student: sanitizeSelfUser(student.toObject()) };
    });
  },

  async getHandovers(ctx: TenantContext) {
    const handoverDocs = await HandoverModel.find({ tenantId: ctx.tenantId })
      .sort({ createdAt: -1 })
      .lean();
    if (handoverDocs.length === 0) return { items: [] };

    const userIds = Array.from(
      new Set(handoverDocs.flatMap((h) => [h.sellerId, h.buyerId]))
    );
    const listingIds = Array.from(new Set(handoverDocs.map((h) => h.listingId)));

    const [users, listings] = await Promise.all([
      UserModel.find({ tenantId: ctx.tenantId, id: { $in: userIds } })
        .select('id name')
        .lean(),
      ListingModel.find({ tenantId: ctx.tenantId, id: { $in: listingIds } })
        .select('id title')
        .lean(),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u.name]));
    const listingMap = new Map(listings.map((l) => [l.id, l.title]));
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    return {
      items: handoverDocs.map((h) => ({
        ...serializeHandover(h),
        listingTitle: listingMap.get(h.listingId) || 'Listing',
        sellerName: userMap.get(h.sellerId) || 'Seller',
        buyerName: userMap.get(h.buyerId) || 'Buyer',
        isStale:
          (h.status === 'awaiting_plan' || h.status === 'planned') &&
          nowMs - h.createdAt.getTime() > sevenDaysMs,
        ageDays: Math.floor((nowMs - h.createdAt.getTime()) / (24 * 60 * 60 * 1000)),
      })),
    };
  },

  async forceHandoverAction(
    ctx: TenantContext,
    admin: User,
    handoverId: string,
    payload: { action: 'force_complete' | 'force_cancel'; note: unknown }
  ) {
    const note = validateAdminReason(payload.note);
    if (!note) {
      throw AppError.badRequest('Mandatory audit note required (10–255 characters).');
    }

    return runInTransaction(async (session) => {
      const h = await HandoverModel.findOne({
        tenantId: ctx.tenantId,
        id: handoverId,
      }).session(session);
      if (!h) throw AppError.notFound('Handover not found.');
      if (h.status !== 'awaiting_plan' && h.status !== 'planned') {
        throw AppError.conflict('Only open handovers can be force-actioned.');
      }

      const now = new Date();
      if (payload.action === 'force_complete') {
        h.status = 'completed';
        h.completedAt = now;
        h.completedBy = 'admin_force';
        h.adminForceNote = note;
        h.updatedAt = now;
        await h.save({ session });

        await RequestModel.updateOne(
          { tenantId: ctx.tenantId, id: h.requestId },
          { $set: { status: 'completed', updatedAt: now } },
          { session }
        );
        await ListingModel.updateOne(
          { tenantId: ctx.tenantId, id: h.listingId },
          { $set: { status: 'completed', updatedAt: now } },
          { session }
        );

        await Promise.all([
          createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: h.sellerId,
              type: 'handover_force_completed',
              message: `Admin force-completed handover ${h.code}: ${note}`,
              targetRoute: `/handovers/${h.id}`,
            },
            session
          ),
          createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: h.buyerId,
              type: 'handover_force_completed',
              message: `Admin force-completed handover ${h.code}: ${note}`,
              targetRoute: `/handovers/${h.id}`,
            },
            session
          ),
          createAuditRecord(
            {
              tenantId: ctx.tenantId,
              actor: admin,
              action: 'HANDOVER_FORCE_COMPLETED',
              entityType: 'handover',
              entityId: h.code,
              summary: `Force-completed handover ${h.code}.`,
              reason: note,
              correlationId: ctx.requestId,
            },
            session
          ),
        ]);
      } else {
        h.status = 'cancelled';
        h.closeReason = note;
        h.closedBy = admin.name;
        h.adminForceNote = note;
        h.updatedAt = now;
        await h.save({ session });

        await RequestModel.updateOne(
          { tenantId: ctx.tenantId, id: h.requestId },
          { $set: { status: 'cancelled', closeReason: note, updatedAt: now } },
          { session }
        );
        await ListingModel.updateOne(
          { tenantId: ctx.tenantId, id: h.listingId, status: 'reserved' },
          { $set: { status: 'approved', updatedAt: now } },
          { session }
        );

        await Promise.all([
          createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: h.sellerId,
              type: 'handover_force_cancelled',
              message: `Admin force-cancelled handover ${h.code}: ${note}`,
              targetRoute: `/handovers/${h.id}`,
            },
            session
          ),
          createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: h.buyerId,
              type: 'handover_force_cancelled',
              message: `Admin force-cancelled handover ${h.code}: ${note}`,
              targetRoute: `/handovers/${h.id}`,
            },
            session
          ),
          createAuditRecord(
            {
              tenantId: ctx.tenantId,
              actor: admin,
              action: 'HANDOVER_FORCE_CANCELLED',
              entityType: 'handover',
              entityId: h.code,
              summary: `Force-cancelled handover ${h.code} and reopened listing.`,
              reason: note,
              correlationId: ctx.requestId,
            },
            session
          ),
        ]);
      }

      return { handover: serializeHandover(h.toObject()) };
    });
  },

  async getReports(ctx: TenantContext) {
    const reportDocs = await ReportModel.find({ tenantId: ctx.tenantId })
      .sort({ createdAt: -1 })
      .lean();
    if (reportDocs.length === 0) return { items: [] };

    const listingIds = Array.from(new Set(reportDocs.map((r) => r.listingId)));
    const reporterIds = Array.from(new Set(reportDocs.map((r) => r.reporterId)));

    const [listings, reporters] = await Promise.all([
      ListingModel.find({ tenantId: ctx.tenantId, id: { $in: listingIds } })
        .select('id title status')
        .lean(),
      UserModel.find({ tenantId: ctx.tenantId, id: { $in: reporterIds } })
        .select('id name')
        .lean(),
    ]);

    const listingMap = new Map(listings.map((l) => [l.id, l]));
    const reporterMap = new Map(reporters.map((u) => [u.id, u.name]));

    return {
      items: reportDocs.map((r) => ({
        ...serializeReport(r),
        listingTitle: listingMap.get(r.listingId)?.title || 'Listing',
        listingStatus: listingMap.get(r.listingId)?.status || 'unknown',
        reporterName: reporterMap.get(r.reporterId) || 'Student',
      })),
    };
  },

  async resolveReport(
    ctx: TenantContext,
    admin: User,
    reportId: string,
    payload: { action: 'dismiss' | 'remove_listing'; note: unknown }
  ) {
    const note = validateAdminReason(payload.note);
    if (!note) {
      throw AppError.badRequest('Resolution note is mandatory (10–255 characters).');
    }

    return runInTransaction(async (session) => {
      const rep = await ReportModel.findOne({
        tenantId: ctx.tenantId,
        id: reportId,
      }).session(session);
      if (!rep) throw AppError.notFound('Report not found.');
      if (rep.status !== 'open') {
        throw AppError.conflict('This report has already been resolved.');
      }

      const now = new Date();
      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: rep.listingId,
      }).session(session);

      if (
        payload.action === 'remove_listing' &&
        listing &&
        listing.status !== 'removed' &&
        listing.status !== 'completed'
      ) {
        listing.status = 'removed';
        listing.moderationReason = note;
        listing.moderatedBy = admin.id;
        listing.moderatedAt = now;
        listing.updatedAt = now;
        await listing.save({ session });

        await closeOpenHandoverForListingRemoval(
          { tenantId: ctx.tenantId, listing, reason: note, actorLabel: admin.name },
          session
        );
        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: listing.sellerId,
            type: 'listing_removed',
            message: `Your listing "${listing.title}" was removed after report review: ${note}`,
            targetRoute: '/dashboard',
          },
          session
        );
      }

      const resolvedStatus = payload.action === 'dismiss' ? 'dismissed' : 'action_taken';
      await ReportModel.updateMany(
        { tenantId: ctx.tenantId, listingId: rep.listingId, status: 'open' },
        {
          $set: {
            status: resolvedStatus,
            resolutionNote: note,
            resolvedBy: admin.id,
            resolvedAt: now,
          },
        },
        { session }
      );

      rep.status = resolvedStatus;
      rep.resolutionNote = note;
      rep.resolvedBy = admin.id;
      rep.resolvedAt = now;

      await createAuditRecord(
        {
          tenantId: ctx.tenantId,
          actor: admin,
          action: payload.action === 'dismiss' ? 'REPORT_DISMISSED' : 'REPORT_LISTING_REMOVED',
          entityType: 'report',
          entityId: rep.code,
          summary:
            payload.action === 'dismiss'
              ? `Dismissed report ${rep.code} on "${listing?.title || rep.listingId}".`
              : `Removed listing "${listing?.title || rep.listingId}" via report ${rep.code}.`,
          reason: note,
          correlationId: ctx.requestId,
        },
        session
      );

      return { report: serializeReport(rep.toObject()) };
    });
  },

  async getReviews(ctx: TenantContext) {
    const reviewDocs = await ReviewModel.find({ tenantId: ctx.tenantId })
      .sort({ createdAt: -1 })
      .lean();
    if (reviewDocs.length === 0) return { items: [] };

    const userIds = Array.from(
      new Set(reviewDocs.flatMap((r) => [r.reviewerId, r.revieweeId]))
    );
    const listingIds = Array.from(new Set(reviewDocs.map((r) => r.listingId)));

    const [users, listings] = await Promise.all([
      UserModel.find({ tenantId: ctx.tenantId, id: { $in: userIds } })
        .select('id name')
        .lean(),
      ListingModel.find({ tenantId: ctx.tenantId, id: { $in: listingIds } })
        .select('id title')
        .lean(),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u.name]));
    const listingMap = new Map(listings.map((l) => [l.id, l.title]));

    return {
      items: reviewDocs.map((r) => ({
        ...serializeReview(r),
        reviewerName: userMap.get(r.reviewerId) || 'Student',
        revieweeName: userMap.get(r.revieweeId) || 'Student',
        listingTitle: listingMap.get(r.listingId) || 'Listing',
      })),
    };
  },

  async setReviewVisibility(
    ctx: TenantContext,
    admin: User,
    reviewId: string,
    payload: { hidden: boolean; reason?: unknown }
  ) {
    let reason: string | undefined;
    if (payload.hidden) {
      const checked = validateAdminReason(payload.reason);
      if (!checked) {
        throw AppError.badRequest('A 10–255 character reason is required when hiding a review.');
      }
      reason = checked;
    }

    return runInTransaction(async (session) => {
      const rev = await ReviewModel.findOne({
        tenantId: ctx.tenantId,
        id: reviewId,
      }).session(session);
      if (!rev) throw AppError.notFound('Review not found.');

      rev.hidden = payload.hidden;
      rev.hideReason = payload.hidden ? reason : undefined;
      rev.moderatedBy = admin.id;
      await rev.save({ session });

      await createAuditRecord(
        {
          tenantId: ctx.tenantId,
          actor: admin,
          action: payload.hidden ? 'REVIEW_HIDDEN' : 'REVIEW_UNHIDDEN',
          entityType: 'review',
          entityId: rev.id,
          summary: `${payload.hidden ? 'Hid' : 'Restored'} review on handover ${rev.handoverId}.`,
          reason,
          correlationId: ctx.requestId,
        },
        session
      );

      return { review: serializeReview(rev.toObject()) };
    });
  },

  async getCategories(ctx: TenantContext) {
    const docs = await CategoryModel.find({ tenantId: ctx.tenantId })
      .sort({ createdAt: 1 })
      .lean();
    return { items: docs.map(serializeCategory) };
  },

  async createCategory(ctx: TenantContext, admin: User, rawName: unknown) {
    const name = validateName(rawName);
    if (!name) {
      throw AppError.badRequest('Category name must be 2–100 characters.');
    }
    const normalizedName = name.toLowerCase();

    return runInTransaction(async (session) => {
      const dup = await CategoryModel.exists({
        tenantId: ctx.tenantId,
        normalizedName,
      }).session(session);
      if (dup) {
        throw AppError.conflict('A category with that name already exists.');
      }

      const [cat] = await CategoryModel.create(
        [
          {
            id: newId('cat', 3),
            tenantId: ctx.tenantId,
            name,
            normalizedName,
            active: true,
            createdAt: new Date(),
          },
        ],
        { session }
      );

      await createAuditRecord(
        {
          tenantId: ctx.tenantId,
          actor: admin,
          action: 'CATEGORY_CREATED',
          entityType: 'category',
          entityId: cat.id,
          summary: `Added category "${cat.name}".`,
          correlationId: ctx.requestId,
        },
        session
      );

      return { category: serializeCategory(cat.toObject()) };
    });
  },

  async updateCategory(
    ctx: TenantContext,
    admin: User,
    categoryId: string,
    payload: { name?: unknown; active?: unknown }
  ) {
    return runInTransaction(async (session) => {
      const cat = await CategoryModel.findOne({
        tenantId: ctx.tenantId,
        id: categoryId,
      }).session(session);
      if (!cat) throw AppError.notFound('Category not found.');

      if (payload.name !== undefined) {
        const name = validateName(payload.name);
        if (!name) throw AppError.badRequest('Invalid category name.');
        const normalizedName = name.toLowerCase();
        const dup = await CategoryModel.exists({
          tenantId: ctx.tenantId,
          id: { $ne: cat.id },
          normalizedName,
        }).session(session);
        if (dup) throw AppError.conflict('Category name already exists.');
        cat.name = name;
        cat.normalizedName = normalizedName;
      }

      if (typeof payload.active === 'boolean') {
        cat.active = payload.active;
      }

      await cat.save({ session });

      await createAuditRecord(
        {
          tenantId: ctx.tenantId,
          actor: admin,
          action: 'CATEGORY_UPDATED',
          entityType: 'category',
          entityId: cat.id,
          summary: `Category "${cat.name}" is now ${cat.active ? 'active' : 'inactive'}.`,
          correlationId: ctx.requestId,
        },
        session
      );

      return { category: serializeCategory(cat.toObject()) };
    });
  },
};
