import crypto from 'node:crypto';
import { runInTransaction } from '../config/database.ts';
import { HandoverModel, ListingModel, RequestModel } from '../models/index.ts';
import {
  createNotificationRecord,
  serializeHandover,
  serializeRequest,
} from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { newId } from '../utils/crypto.ts';
import { validateOptionalReason } from '../validators/schemas.ts';

export const requestService = {
  async create(
    ctx: TenantContext,
    buyer: User,
    payload: { listingId: string; message: string; offerPrice?: unknown; exchangeOffer?: unknown }
  ) {
    return runInTransaction(async (session) => {
      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: payload.listingId,
      }).session(session);

      if (!listing || listing.status !== 'approved') {
        throw AppError.conflict(
          'This listing is no longer available for requests.',
          'LISTING_UNAVAILABLE'
        );
      }
      if (listing.sellerId === buyer.id) {
        throw AppError.badRequest('You cannot request your own listing.');
      }

      const hasLive = await RequestModel.exists({
        tenantId: ctx.tenantId,
        listingId: listing.id,
        buyerId: buyer.id,
        status: { $in: ['pending', 'accepted'] },
      }).session(session);
      if (hasLive) {
        throw AppError.conflict(
          'You already have an active request for this listing.',
          'DUPLICATE_REQUEST'
        );
      }

      const wasDeclined = await RequestModel.exists({
        tenantId: ctx.tenantId,
        listingId: listing.id,
        buyerId: buyer.id,
        status: 'rejected',
      }).session(session);
      if (wasDeclined) {
        throw AppError.forbidden(
          'Your previous request on this listing was declined by the seller.',
          'PREVIOUSLY_DECLINED'
        );
      }

      const requestType =
        listing.listingType === 'sell'
          ? 'buy'
          : listing.listingType === 'donate'
          ? 'claim'
          : 'exchange';

      let offerPrice: number | undefined;
      let exchangeOffer: string | undefined;

      if (listing.listingType === 'sell') {
        if (
          payload.offerPrice !== undefined &&
          payload.offerPrice !== '' &&
          payload.offerPrice !== null
        ) {
          const op = Number(payload.offerPrice);
          if (!Number.isFinite(op) || op <= 0 || op > (listing.price || 0)) {
            throw AppError.badRequest(
              'Offer price must be positive and at or below the asking price.'
            );
          }
          offerPrice = Math.round(op * 100) / 100;
        } else {
          offerPrice = listing.price;
        }
      } else if (listing.listingType === 'exchange') {
        const eo =
          typeof payload.exchangeOffer === 'string' ? payload.exchangeOffer.trim() : '';
        if (eo.length < 3 || eo.length > 255) {
          throw AppError.badRequest(
            'Please specify what item you are offering to exchange (3–255 chars).'
          );
        }
        exchangeOffer = eo;
      }

      const now = new Date();
      const [created] = await RequestModel.create(
        [
          {
            id: newId('req', 4),
            tenantId: ctx.tenantId,
            listingId: listing.id,
            buyerId: buyer.id,
            sellerId: listing.sellerId,
            requestType,
            offerPrice,
            exchangeOffer,
            message: payload.message,
            status: 'pending',
            createdAt: now,
            updatedAt: now,
          },
        ],
        { session }
      );

      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: listing.sellerId,
          type: 'request_submitted',
          message: `New ${requestType} request from ${buyer.name} on "${listing.title}".`,
          targetRoute: `/listings/${listing.id}`,
        },
        session
      );

      return { request: serializeRequest(created.toObject()) };
    });
  },

  async cancel(ctx: TenantContext, buyer: User, requestId: string) {
    return runInTransaction(async (session) => {
      const reqDoc = await RequestModel.findOne({
        tenantId: ctx.tenantId,
        id: requestId,
        buyerId: buyer.id,
      }).session(session);
      if (!reqDoc) {
        throw AppError.notFound('Request not found.');
      }
      if (reqDoc.status !== 'pending') {
        throw AppError.conflict('Only pending requests can be cancelled here.', 'INVALID_STATE');
      }

      reqDoc.status = 'cancelled';
      reqDoc.updatedAt = new Date();
      await reqDoc.save({ session });

      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: reqDoc.listingId,
      }).session(session);
      if (listing) {
        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: listing.sellerId,
            type: 'request_cancelled',
            message: `${buyer.name} cancelled their pending request on "${listing.title}".`,
            targetRoute: `/listings/${listing.id}`,
          },
          session
        );
      }

      return { request: serializeRequest(reqDoc.toObject()) };
    });
  },

  async accept(ctx: TenantContext, seller: User, requestId: string) {
    try {
      return await runInTransaction(async (session) => {
        const winner = await RequestModel.findOne({
          tenantId: ctx.tenantId,
          id: requestId,
          sellerId: seller.id,
        }).session(session);
        if (!winner) {
          throw AppError.notFound('Request not found.');
        }
        if (winner.status !== 'pending') {
          throw AppError.conflict(
            'This listing is no longer available or another buyer has already been accepted.',
            'REQUEST_NOT_PENDING'
          );
        }

        // Atomic CAS serialization point: only transitions if listing is currently approved
        const now = new Date();
        const reservedListing = await ListingModel.findOneAndUpdate(
          {
            tenantId: ctx.tenantId,
            id: winner.listingId,
            sellerId: seller.id,
            status: 'approved',
          },
          { $set: { status: 'reserved', updatedAt: now } },
          { returnDocument: 'after', session }
        );
        if (!reservedListing) {
          throw AppError.conflict(
            'This listing is no longer available or another buyer has already been accepted.',
            'LISTING_NOT_APPROVED'
          );
        }

        const acceptedWinner = await RequestModel.findOneAndUpdate(
          { tenantId: ctx.tenantId, id: winner.id, status: 'pending' },
          { $set: { status: 'accepted', updatedAt: now } },
          { returnDocument: 'after', session }
        );
        if (!acceptedWinner) {
          throw AppError.conflict(
            'This listing is no longer available or another buyer has already been accepted.',
            'REQUEST_NOT_PENDING'
          );
        }

        const handoverId = newId('hnd', 4);
        const handoverCode = `#HND-${crypto.randomInt(1050, 9950)}`;
        const [handover] = await HandoverModel.create(
          [
            {
              id: handoverId,
              code: handoverCode,
              tenantId: ctx.tenantId,
              listingId: reservedListing.id,
              requestId: acceptedWinner.id,
              sellerId: seller.id,
              buyerId: acceptedWinner.buyerId,
              status: 'awaiting_plan',
              createdAt: now,
              updatedAt: now,
            },
          ],
          { session }
        );

        const competing = await RequestModel.find({
          tenantId: ctx.tenantId,
          listingId: reservedListing.id,
          id: { $ne: acceptedWinner.id },
          status: 'pending',
        }).session(session);

        if (competing.length > 0) {
          await RequestModel.updateMany(
            {
              tenantId: ctx.tenantId,
              listingId: reservedListing.id,
              id: { $ne: acceptedWinner.id },
              status: 'pending',
            },
            {
              $set: {
                status: 'closed',
                closeReason: 'Another buyer was accepted for this listing.',
                updatedAt: now,
              },
            },
            { session }
          );

          for (const comp of competing) {
            await createNotificationRecord(
              {
                tenantId: ctx.tenantId,
                userId: comp.buyerId,
                type: 'request_closed',
                message: `Another buyer was accepted for "${reservedListing.title}". Your request is now closed.`,
                targetRoute: '/browse',
              },
              session
            );
          }
        }

        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: acceptedWinner.buyerId,
            type: 'request_accepted',
            message: `Your request for "${reservedListing.title}" was accepted! Coordinate campus handover ${handoverCode}.`,
            targetRoute: `/handovers/${handover.id}`,
          },
          session
        );

        return {
          request: serializeRequest(acceptedWinner.toObject()),
          handover: serializeHandover(handover.toObject()),
        };
      });
    } catch (err) {
      if (err instanceof AppError) throw err;
      // MongoDB WriteConflict or DuplicateKey from concurrent accept races -> clean 409
      throw AppError.conflict(
        'This listing is no longer available or another buyer has already been accepted.',
        'CONCURRENT_ACCEPT'
      );
    }
  },

  async decline(ctx: TenantContext, seller: User, requestId: string, rawReason?: unknown) {
    const reason = validateOptionalReason(rawReason);
    if (reason === null) {
      throw AppError.badRequest('Decline reason must be 255 characters or less.');
    }

    return runInTransaction(async (session) => {
      const reqDoc = await RequestModel.findOne({
        tenantId: ctx.tenantId,
        id: requestId,
        sellerId: seller.id,
      }).session(session);
      if (!reqDoc) {
        throw AppError.notFound('Request not found.');
      }
      if (reqDoc.status !== 'pending') {
        throw AppError.conflict('Only pending requests can be declined.', 'INVALID_STATE');
      }

      reqDoc.status = 'rejected';
      reqDoc.decisionReason = reason;
      reqDoc.updatedAt = new Date();
      await reqDoc.save({ session });

      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: reqDoc.listingId,
      }).session(session);
      if (listing) {
        await createNotificationRecord(
          {
            tenantId: ctx.tenantId,
            userId: reqDoc.buyerId,
            type: 'request_declined',
            message: `Your request for "${listing.title}" was declined by the seller.`,
            targetRoute: '/dashboard',
          },
          session
        );
      }

      return { request: serializeRequest(reqDoc.toObject()) };
    });
  },
};
