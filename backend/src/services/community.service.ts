import crypto from 'node:crypto';
import { runInTransaction } from '../config/database.ts';
import {
  CategoryModel,
  FavoriteModel,
  HandoverModel,
  ListingModel,
  NotificationModel,
  ReportModel,
  RequestModel,
  ReviewModel,
  UserModel,
} from '../models/index.ts';
import {
  buildPublicSellerSummaries,
  createNotificationRecord,
  serializeHandover,
  serializeListing,
  serializeNotification,
  serializeReport,
  serializeRequest,
  serializeReview,
} from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { newId } from '../utils/crypto.ts';

export const communityService = {
  async getFavorites(ctx: TenantContext, user: User) {
    const favs = await FavoriteModel.find({ tenantId: ctx.tenantId, userId: user.id })
      .sort({ createdAt: -1 })
      .lean();
    if (favs.length === 0) return { items: [] };

    const listingIds = favs.map((f) => f.listingId);
    const [listings, categories] = await Promise.all([
      ListingModel.find({ tenantId: ctx.tenantId, id: { $in: listingIds } }).lean(),
      CategoryModel.find({ tenantId: ctx.tenantId }).lean(),
    ]);

    const listingMap = new Map(listings.map((l) => [l.id, l]));
    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const sellers = await UserModel.find({
      tenantId: ctx.tenantId,
      id: { $in: listings.map((l) => l.sellerId) },
    }).lean();
    const sellerMap = await buildPublicSellerSummaries(ctx.tenantId, sellers);

    const items = favs
      .map((fav) => {
        const listing = listingMap.get(fav.listingId);
        if (!listing) return null;
        return {
          favoriteId: fav.id,
          savedAt: fav.createdAt.toISOString(),
          listing: {
            ...serializeListing(listing),
            categoryName: catMap.get(listing.categoryId) || 'General',
            seller: sellerMap.get(listing.sellerId) || null,
          },
        };
      })
      .filter(Boolean);

    return { items };
  },

  async addFavorite(ctx: TenantContext, user: User, listingId: string) {
    const listing = await ListingModel.exists({ tenantId: ctx.tenantId, id: listingId });
    if (!listing) {
      throw AppError.notFound('Listing not found.');
    }

    return runInTransaction(async (session) => {
      await FavoriteModel.updateOne(
        { tenantId: ctx.tenantId, userId: user.id, listingId },
        {
          $setOnInsert: {
            id: newId('fav', 4),
            tenantId: ctx.tenantId,
            userId: user.id,
            listingId,
            createdAt: new Date(),
          },
        },
        { upsert: true, session }
      );

      const count = await FavoriteModel.countDocuments({
        tenantId: ctx.tenantId,
        listingId,
      }).session(session);

      await ListingModel.updateOne(
        { tenantId: ctx.tenantId, id: listingId },
        { $set: { favoritesCount: count } },
        { session }
      );

      return { favorited: true, favoritesCount: count };
    });
  },

  async removeFavorite(ctx: TenantContext, user: User, listingId: string) {
    return runInTransaction(async (session) => {
      await FavoriteModel.deleteOne({
        tenantId: ctx.tenantId,
        userId: user.id,
        listingId,
      }).session(session);

      const count = await FavoriteModel.countDocuments({
        tenantId: ctx.tenantId,
        listingId,
      }).session(session);

      await ListingModel.updateOne(
        { tenantId: ctx.tenantId, id: listingId },
        { $set: { favoritesCount: count } },
        { session }
      );

      return { favorited: false, favoritesCount: count };
    });
  },

  async createReport(
    ctx: TenantContext,
    user: User,
    payload: { listingId: string; reason: string; detail?: string }
  ) {
    if (user.role !== 'student') {
      throw AppError.forbidden('Only students can submit listing reports.');
    }

    return runInTransaction(async (session) => {
      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: payload.listingId,
        status: 'approved',
      }).session(session);
      if (!listing) {
        throw AppError.notFound('Listing not available to report.');
      }

      const duplicate = await ReportModel.exists({
        tenantId: ctx.tenantId,
        listingId: payload.listingId,
        reporterId: user.id,
        status: 'open',
      }).session(session);
      if (duplicate) {
        throw AppError.conflict(
          'You already have an open report for this listing.',
          'DUPLICATE_REPORT'
        );
      }

      const [created] = await ReportModel.create(
        [
          {
            id: newId('rep', 3),
            code: `#REP-${crypto.randomInt(100, 999)}`,
            tenantId: ctx.tenantId,
            listingId: payload.listingId,
            reporterId: user.id,
            reason: payload.reason,
            detail: payload.detail || undefined,
            status: 'open',
            createdAt: new Date(),
          },
        ],
        { session }
      );

      return { report: serializeReport(created.toObject()) };
    });
  },

  async createReview(
    ctx: TenantContext,
    user: User,
    payload: { handoverId: string; rating: number; comment?: string }
  ) {
    return runInTransaction(async (session) => {
      const handover = await HandoverModel.findOne({
        tenantId: ctx.tenantId,
        id: payload.handoverId,
      }).session(session);
      if (!handover) throw AppError.notFound('Handover not found.');
      if (handover.sellerId !== user.id && handover.buyerId !== user.id) {
        throw AppError.forbidden('Not a participant.');
      }
      if (handover.status !== 'completed') {
        throw AppError.conflict('Reviews unlock only after handover completion.');
      }

      const dup = await ReviewModel.exists({
        tenantId: ctx.tenantId,
        handoverId: handover.id,
        reviewerId: user.id,
      }).session(session);
      if (dup) {
        throw AppError.conflict('You have already reviewed this handover.');
      }

      // Derive counterparty strictly server-side
      const revieweeId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;

      const [created] = await ReviewModel.create(
        [
          {
            id: newId('rev', 4),
            tenantId: ctx.tenantId,
            handoverId: handover.id,
            listingId: handover.listingId,
            reviewerId: user.id,
            revieweeId,
            rating: payload.rating,
            comment: payload.comment || undefined,
            hidden: false,
            createdAt: new Date(),
          },
        ],
        { session }
      );

      await createNotificationRecord(
        {
          tenantId: ctx.tenantId,
          userId: revieweeId,
          type: 'review_created',
          message: `${user.name} left a ${payload.rating}-star review for handover ${handover.code}.`,
          targetRoute: `/profile/${revieweeId}`,
        },
        session
      );

      return { review: serializeReview(created.toObject()) };
    });
  },

  async getStudentDashboard(ctx: TenantContext, user: User) {
    const [
      myListingDocs,
      myRequestDocs,
      incomingReqDocs,
      myHandoverDocs,
      favoritesCount,
      notificationDocs,
      categories,
    ] = await Promise.all([
      ListingModel.find({ tenantId: ctx.tenantId, sellerId: user.id })
        .sort({ updatedAt: -1 })
        .lean(),
      RequestModel.find({ tenantId: ctx.tenantId, buyerId: user.id })
        .sort({ createdAt: -1 })
        .lean(),
      RequestModel.find({ tenantId: ctx.tenantId, sellerId: user.id, status: 'pending' })
        .sort({ createdAt: -1 })
        .lean(),
      HandoverModel.find({
        tenantId: ctx.tenantId,
        $or: [{ sellerId: user.id }, { buyerId: user.id }],
      })
        .sort({ updatedAt: -1 })
        .lean(),
      FavoriteModel.countDocuments({ tenantId: ctx.tenantId, userId: user.id }),
      NotificationModel.find({ tenantId: ctx.tenantId, userId: user.id })
        .sort({ createdAt: -1 })
        .lean(),
      CategoryModel.find({ tenantId: ctx.tenantId }).lean(),
    ]);

    const catMap = new Map(categories.map((c) => [c.id, c.name]));

    const relatedListingIds = Array.from(
      new Set([
        ...myListingDocs.map((l) => l.id),
        ...myRequestDocs.map((r) => r.listingId),
        ...incomingReqDocs.map((r) => r.listingId),
        ...myHandoverDocs.map((h) => h.listingId),
      ])
    );
    const relatedUserIds = Array.from(
      new Set([
        ...myRequestDocs.map((r) => r.sellerId),
        ...incomingReqDocs.map((r) => r.buyerId),
        ...myHandoverDocs.map((h) => (h.sellerId === user.id ? h.buyerId : h.sellerId)),
      ])
    );

    const [relatedListings, relatedUsers, pendingForMyListings, myReviews] = await Promise.all([
      relatedListingIds.length
        ? ListingModel.find({ tenantId: ctx.tenantId, id: { $in: relatedListingIds } }).lean()
        : Promise.resolve([]),
      relatedUserIds.length
        ? UserModel.find({ tenantId: ctx.tenantId, id: { $in: relatedUserIds } }).lean()
        : Promise.resolve([]),
      myListingDocs.length
        ? RequestModel.find({
            tenantId: ctx.tenantId,
            listingId: { $in: myListingDocs.map((l) => l.id) },
            status: 'pending',
          })
            .select('listingId')
            .lean()
        : Promise.resolve([]),
      myHandoverDocs.length
        ? ReviewModel.find({
            tenantId: ctx.tenantId,
            handoverId: { $in: myHandoverDocs.map((h) => h.id) },
            reviewerId: user.id,
          })
            .select('handoverId')
            .lean()
        : Promise.resolve([]),
    ]);

    const listingMap = new Map(relatedListings.map((l) => [l.id, l]));
    const userMap = new Map(relatedUsers.map((u) => [u.id, u]));
    const buyerSummaryMap = await buildPublicSellerSummaries(
      ctx.tenantId,
      relatedUsers.filter((u) => incomingReqDocs.some((r) => r.buyerId === u.id))
    );

    const pendingCountMap = new Map<string, number>();
    for (const r of pendingForMyListings) {
      pendingCountMap.set(r.listingId, (pendingCountMap.get(r.listingId) || 0) + 1);
    }
    const handoverByReqMap = new Map(myHandoverDocs.map((h) => [h.requestId, h.id]));
    const reviewedHandoverIds = new Set(myReviews.map((r) => r.handoverId));

    const myListings = myListingDocs.map((l) => ({
      ...serializeListing(l),
      categoryName: catMap.get(l.categoryId) || 'General',
      pendingRequestsCount: pendingCountMap.get(l.id) || 0,
    }));

    const myRequests = myRequestDocs.map((r) => {
      const listing = listingMap.get(r.listingId);
      const seller = userMap.get(r.sellerId);
      return {
        ...serializeRequest(r),
        listingTitle: listing?.title || 'Listing',
        listingImage: listing?.images[0],
        listingType: listing?.listingType,
        listingPrice: listing?.price,
        sellerName: seller?.name || 'Student',
        handoverId: handoverByReqMap.get(r.id) || null,
      };
    });

    const incomingRequests = incomingReqDocs.map((r) => {
      const listing = listingMap.get(r.listingId);
      return {
        ...serializeRequest(r),
        listingTitle: listing?.title || 'Listing',
        listingPrice: listing?.price,
        buyer: buyerSummaryMap.get(r.buyerId) || null,
      };
    });

    const myHandovers = myHandoverDocs.map((h) => {
      const listing = listingMap.get(h.listingId);
      const counterpart = userMap.get(h.sellerId === user.id ? h.buyerId : h.sellerId);
      return {
        ...serializeHandover(h),
        listingTitle: listing?.title || 'Listing',
        listingImage: listing?.images[0],
        counterpartName: counterpart?.name || 'Student',
        myRole: (h.sellerId === user.id ? 'seller' : 'buyer') as 'seller' | 'buyer',
        alreadyReviewed: reviewedHandoverIds.has(h.id),
      };
    });

    const openHandovers = myHandovers.filter(
      (h) => h.status === 'awaiting_plan' || h.status === 'planned'
    );
    const reviewsDue = myHandovers.filter(
      (h) => h.status === 'completed' && !h.alreadyReviewed
    );

    return {
      counts: {
        myListingsTotal: myListings.length,
        myListingsApproved: myListings.filter((l) => l.status === 'approved').length,
        myListingsPending: myListings.filter((l) => l.status === 'pending_approval').length,
        myRequestsTotal: myRequests.length,
        myRequestsAccepted: myRequests.filter((r) => r.status === 'accepted').length,
        myRequestsPending: myRequests.filter((r) => r.status === 'pending').length,
        favoritesCount,
        reviewsDueCount: reviewsDue.length,
      },
      myListings,
      myRequests,
      incomingRequests,
      openHandovers,
      reviewsDue,
      notifications: notificationDocs.map(serializeNotification),
    };
  },

  async markNotificationRead(ctx: TenantContext, user: User, notificationId: string) {
    await NotificationModel.updateOne(
      { tenantId: ctx.tenantId, id: notificationId, userId: user.id },
      { $set: { read: true } }
    );
    return { ok: true };
  },

  async markAllNotificationsRead(ctx: TenantContext, user: User) {
    await NotificationModel.updateMany(
      { tenantId: ctx.tenantId, userId: user.id, read: false },
      { $set: { read: true } }
    );
    return { ok: true };
  },
};
