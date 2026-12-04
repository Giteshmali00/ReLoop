import { runInTransaction } from '../config/database.ts';
import {
  HandoverModel,
  ListingModel,
  RequestModel,
  ReviewModel,
  UserModel,
} from '../models/index.ts';
import {
  buildPublicSellerSummary,
  createNotificationRecord,
  serializeHandover,
  serializeListing,
  serializeRequest,
  serializeReview,
} from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';

export const handoverService = {
  async getById(ctx: TenantContext, user: User, handoverId: string) {
    const handover = await HandoverModel.findOne({
      tenantId: ctx.tenantId,
      id: handoverId,
    }).lean();
    if (!handover) {
      throw AppError.notFound('Handover not found.');
    }

    const isSeller = user.id === handover.sellerId;
    const isBuyer = user.id === handover.buyerId;
    const isAdmin = user.role === 'admin';
    if (!isSeller && !isBuyer && !isAdmin) {
      throw AppError.forbidden('You are not a participant in this handover.');
    }

    const [listing, request, seller, buyer, myReview, counterpartReview] = await Promise.all([
      ListingModel.findOne({ tenantId: ctx.tenantId, id: handover.listingId }).lean(),
      RequestModel.findOne({ tenantId: ctx.tenantId, id: handover.requestId }).lean(),
      UserModel.findOne({ tenantId: ctx.tenantId, id: handover.sellerId }).lean(),
      UserModel.findOne({ tenantId: ctx.tenantId, id: handover.buyerId }).lean(),
      ReviewModel.findOne({
        tenantId: ctx.tenantId,
        handoverId: handover.id,
        reviewerId: user.id,
      }).lean(),
      ReviewModel.findOne({
        tenantId: ctx.tenantId,
        handoverId: handover.id,
        reviewerId: { $ne: user.id },
        hidden: false,
      }).lean(),
    ]);

    const isOpen = handover.status === 'awaiting_plan' || handover.status === 'planned';
    const counterpartUser = isSeller ? buyer : seller;
    // FR-HAND-07: Contact phone visible ONLY to the two participants during an open handover
    const counterpartPhone =
      (isSeller || isBuyer) && isOpen && counterpartUser?.phone ? counterpartUser.phone : null;

    return {
      handover: serializeHandover(handover),
      listing: listing ? serializeListing(listing) : null,
      request: request ? serializeRequest(request) : null,
      seller: seller ? await buildPublicSellerSummary(ctx.tenantId, seller) : null,
      buyer: buyer ? await buildPublicSellerSummary(ctx.tenantId, buyer) : null,
      counterpartPhone,
      myReview: myReview ? serializeReview(myReview) : null,
      counterpartReview: counterpartReview ? serializeReview(counterpartReview) : null,
    };
  },

  async proposePlan(
    ctx: TenantContext,
    user: User,
    handoverId: string,
    payload: { location: string; scheduledAt: string; note?: string }
  ) {
    const scheduledMs = Date.parse(payload.scheduledAt);
    if (Number.isNaN(scheduledMs)) {
      throw AppError.badRequest('Please select a valid meetup date and time.');
    }
    const nowMs = Date.now();
    const minMs = nowMs + ctx.config.handoverWindowMinMinutes * 60 * 1000;
    const maxMs = nowMs + ctx.config.handoverWindowMaxDays * 24 * 60 * 60 * 1000;
    if (scheduledMs < minMs || scheduledMs > maxMs) {
      throw AppError.badRequest(
        `Meetup time must be at least ${ctx.config.handoverWindowMinMinutes} minutes ahead and within ${ctx.config.handoverWindowMaxDays} days.`
      );
    }

    return runInTransaction(async (session) => {
      const handover = await HandoverModel.findOne({
        tenantId: ctx.tenantId,
        id: handoverId,
      }).session(session);
      if (!handover) throw AppError.notFound('Handover not found.');
      if (handover.sellerId !== user.id && handover.buyerId !== user.id) {
        throw AppError.forbidden('Not a participant.');
      }
      if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') {
        throw AppError.conflict('Handover is already closed.', 'CLOSED');
      }

      const now = new Date();
      handover.plan = {
        location: payload.location,
        scheduledAt: new Date(scheduledMs),
        note: payload.note || undefined,
        proposedBy: user.id,
        proposedAt: now,
      };
      handover.status = 'awaiting_plan';
      handover.updatedAt = now;
      await handover.save({ session });

      const otherId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;
      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: otherId,
          type: 'handover_plan_proposed',
          message: `${user.name} proposed a campus meetup plan for ${handover.code}.`,
          targetRoute: `/handovers/${handover.id}`,
        },
        session
      );

      return { handover: serializeHandover(handover.toObject()) };
    });
  },

  async confirmPlan(ctx: TenantContext, user: User, handoverId: string) {
    return runInTransaction(async (session) => {
      const handover = await HandoverModel.findOne({
        tenantId: ctx.tenantId,
        id: handoverId,
      }).session(session);
      if (!handover) throw AppError.notFound('Handover not found.');
      if (handover.sellerId !== user.id && handover.buyerId !== user.id) {
        throw AppError.forbidden('Not a participant.');
      }
      if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') {
        throw AppError.conflict('Handover is already closed.');
      }
      if (!handover.plan) {
        throw AppError.conflict('No meetup plan has been proposed yet.');
      }
      if (handover.plan.proposedBy === user.id) {
        throw AppError.conflict('Only the other student can confirm your proposed meetup plan.');
      }

      const now = new Date();
      handover.plan.confirmedBy = user.id;
      handover.plan.confirmedAt = now;
      handover.status = 'planned';
      handover.updatedAt = now;
      await handover.save({ session });

      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: handover.listingId,
      }).session(session);

      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: handover.plan.proposedBy,
          type: 'handover_plan_confirmed',
          message: `${user.name} confirmed the handover plan for ${listing?.title || handover.code}.`,
          targetRoute: `/handovers/${handover.id}`,
        },
        session
      );

      return { handover: serializeHandover(handover.toObject()) };
    });
  },

  async confirmCompletion(ctx: TenantContext, user: User, handoverId: string) {
    try {
      return await runInTransaction(async (session) => {
        const handover = await HandoverModel.findOne({
          tenantId: ctx.tenantId,
          id: handoverId,
        }).session(session);
        if (!handover) throw AppError.notFound('Handover not found.');

        const isSeller = handover.sellerId === user.id;
        const isBuyer = handover.buyerId === user.id;
        if (!isSeller && !isBuyer) throw AppError.forbidden('Not a participant.');

        if (handover.status === 'completed') {
          return { handover: serializeHandover(handover.toObject()) };
        }
        if (handover.status === 'cancelled' || handover.status === 'failed') {
          throw AppError.conflict('Cancelled or failed handovers cannot be completed.');
        }

        const now = new Date();
        if (isSeller && !handover.sellerConfirmedAt) {
          handover.sellerConfirmedAt = now;
        }
        if (isBuyer && !handover.buyerConfirmedAt) {
          handover.buyerConfirmedAt = now;
        }
        handover.updatedAt = now;

        if (handover.sellerConfirmedAt && handover.buyerConfirmedAt) {
          if (!handover.plan) {
            handover.planSkipped = true;
          }
          handover.status = 'completed';
          handover.completedAt = now;
          handover.completedBy = 'mutual';
          await handover.save({ session });

          await RequestModel.updateOne(
            { tenantId: ctx.tenantId, id: handover.requestId },
            { $set: { status: 'completed', updatedAt: now } },
            { session }
          );
          await ListingModel.updateOne(
            { tenantId: ctx.tenantId, id: handover.listingId },
            { $set: { status: 'completed', updatedAt: now } },
            { session }
          );

          await Promise.all([
            createNotificationRecord(
              {
                tenantId: ctx.tenantId,
                userId: handover.sellerId,
                type: 'handover_completed',
                message: `Handover ${handover.code} is complete! You can now leave a review.`,
                targetRoute: `/handovers/${handover.id}`,
              },
              session
            ),
            createNotificationRecord(
              {
                tenantId: ctx.tenantId,
                userId: handover.buyerId,
                type: 'handover_completed',
                message: `Handover ${handover.code} is complete! You can now leave a review.`,
                targetRoute: `/handovers/${handover.id}`,
              },
              session
            ),
          ]);
        } else {
          await handover.save({ session });
          const otherId = isSeller ? handover.buyerId : handover.sellerId;
          await createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: otherId,
              type: 'handover_completion_confirmed',
              message: `${user.name} confirmed completion for ${handover.code}. Waiting for your confirmation.`,
              targetRoute: `/handovers/${handover.id}`,
            },
            session
          );
        }

        return { handover: serializeHandover(handover.toObject()) };
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      // On concurrent simultaneous completion confirmation, re-read authoritative state
      const current = await HandoverModel.findOne({ tenantId: ctx.tenantId, id: handoverId }).lean();
      if (current && current.status === 'completed') {
        return { handover: serializeHandover(current) };
      }
      throw err;
    }
  },

  async cancel(
    ctx: TenantContext,
    user: User,
    handoverId: string,
    payload: { outcome: 'cancelled' | 'failed'; reason: string }
  ) {
    return runInTransaction(async (session) => {
      const handover = await HandoverModel.findOne({
        tenantId: ctx.tenantId,
        id: handoverId,
      }).session(session);
      if (!handover) throw AppError.notFound('Handover not found.');
      if (handover.sellerId !== user.id && handover.buyerId !== user.id) {
        throw AppError.forbidden('Not a participant.');
      }
      if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') {
        throw AppError.conflict('Handover is already closed.');
      }

      const now = new Date();
      handover.status = payload.outcome;
      handover.closeReason = payload.reason;
      handover.closedBy = user.id;
      handover.updatedAt = now;
      await handover.save({ session });

      await RequestModel.updateOne(
        { tenantId: ctx.tenantId, id: handover.requestId },
        { $set: { status: 'cancelled', closeReason: payload.reason, updatedAt: now } },
        { session }
      );

      const listing = await ListingModel.findOneAndUpdate(
        { tenantId: ctx.tenantId, id: handover.listingId, status: 'reserved' },
        { $set: { status: 'approved', updatedAt: now } },
        { returnDocument: 'after', session }
      );

      if (listing) {
        const closedByAcceptance = await RequestModel.find({
          tenantId: ctx.tenantId,
          listingId: listing.id,
          status: 'closed',
          closeReason: 'Another buyer was accepted for this listing.',
        })
          .select('buyerId')
          .session(session);

        const notifiedBuyers = new Set<string>();
        for (const prev of closedByAcceptance) {
          if (!notifiedBuyers.has(prev.buyerId)) {
            notifiedBuyers.add(prev.buyerId);
            await createNotificationRecord(
              {
                tenantId: ctx.tenantId,
                userId: prev.buyerId,
                type: 'listing_reopened',
                message: `"${listing.title}" is available again on campus. Send a fresh request if still interested.`,
                targetRoute: `/listings/${listing.id}`,
              },
              session
            );
          }
        }
      }

      const otherId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;
      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: otherId,
          type: 'handover_closed',
          message: `${user.name} marked handover ${handover.code} as ${payload.outcome}: "${payload.reason}".`,
          targetRoute: `/handovers/${handover.id}`,
        },
        session
      );

      return { handover: serializeHandover(handover.toObject()) };
    });
  },
};
