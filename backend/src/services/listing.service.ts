import { runInTransaction } from '../config/database.ts';
import { storageAdapter } from '../integrations/storage.ts';
import {
  CategoryModel,
  FavoriteModel,
  HandoverModel,
  ListingModel,
  RequestModel,
  ReviewModel,
  UserModel,
} from '../models/index.ts';
import {
  buildPublicSellerSummaries,
  buildPublicSellerSummary,
  createNotificationRecord,
  serializeCategory,
  serializeListing,
  serializeRequest,
} from '../repositories/helpers.ts';
import type { BundleItem, ListingCondition, ListingType, TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { newId } from '../utils/crypto.ts';
import {
  inspectAndReencodeDataUrl,
  isAllowedExternalPilotImageUrl,
  isLocalPublicMediaUrl,
} from '../utils/imageProcessor.ts';
import {
  isValidCondition,
  isValidListingType,
  validateOptionalReason,
} from '../validators/schemas.ts';

const MAX_LISTING_PHOTO_BYTES = 2 * 1024 * 1024;

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function validateAndProcessListingPayload(
  ctx: TenantContext,
  body: Record<string, unknown>,
  user: User
) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const categoryId = typeof body.categoryId === 'string' ? body.categoryId : '';
  const listingType = body.listingType;
  const condition = body.condition;
  const pickupArea = typeof body.pickupArea === 'string' ? body.pickupArea.trim() : '';
  const isClearance = body.isClearance === true;
  const isBundle = body.isBundle === true;

  if (title.length < 5 || title.length > 120) {
    throw AppError.badRequest('Listing title must be 5–120 characters.');
  }
  if (description.length < 20 || description.length > 2000) {
    throw AppError.badRequest('Description must be 20–2000 characters.');
  }

  const category = await CategoryModel.findOne({
    tenantId: ctx.tenantId,
    id: categoryId,
    active: true,
  }).lean();
  if (!category) {
    throw AppError.badRequest('Please select an active category.');
  }
  if (!isValidListingType(listingType)) {
    throw AppError.badRequest('Invalid listing type.');
  }
  if (!isValidCondition(condition)) {
    throw AppError.badRequest('Invalid condition selected.');
  }
  if (pickupArea.length < 2 || pickupArea.length > 120) {
    throw AppError.badRequest('Campus pickup area is required.');
  }

  let price: number | undefined;
  let originalPrice: number | undefined;
  let exchangeWanted: string | undefined;

  if (listingType === 'sell') {
    const p = Number(body.price);
    if (!Number.isFinite(p) || p <= 0 || p > 99999.99) {
      throw AppError.badRequest('Sell listings require a positive INR price up to ₹99,999.99.');
    }
    price = Math.round(p * 100) / 100;
    if (body.originalPrice !== undefined && body.originalPrice !== '' && body.originalPrice !== null) {
      const op = Number(body.originalPrice);
      if (!Number.isFinite(op) || op < price) {
        throw AppError.badRequest('Original price must be at least the asking price.');
      }
      originalPrice = Math.round(op * 100) / 100;
    }
  } else if (listingType === 'exchange') {
    const ew = typeof body.exchangeWanted === 'string' ? body.exchangeWanted.trim() : '';
    if (ew.length < 5 || ew.length > 255) {
      throw AppError.badRequest('Exchange listings require a wanted-item description (5–255 characters).');
    }
    exchangeWanted = ew;
  }

  if (isClearance && !user.graduationYear) {
    throw AppError.badRequest(
      'Please add your expected graduation year to your profile before flagging Graduation Clearance.'
    );
  }

  const rawImages = Array.isArray(body.images) ? body.images : [];
  if (rawImages.length < 1 || rawImages.length > ctx.config.maxPhotosPerListing) {
    throw AppError.badRequest(`Please provide 1–${ctx.config.maxPhotosPerListing} valid JPEG, PNG, or WebP images.`);
  }

  const processedImageUrls: string[] = [];
  const uploadedPublicKeys: string[] = [];
  try {
    for (let idx = 0; idx < rawImages.length; idx += 1) {
      const img = rawImages[idx];
      if (typeof img !== 'string') {
        throw AppError.badRequest('Please provide valid JPEG, PNG, or WebP images.');
      }
      if (isAllowedExternalPilotImageUrl(img) || isLocalPublicMediaUrl(img)) {
        processedImageUrls.push(img);
      } else if (img.startsWith('data:image/')) {
        const processed = await inspectAndReencodeDataUrl(
          img,
          MAX_LISTING_PHOTO_BYTES,
          `Listing photo ${idx + 1}`
        );
        const stored = await storageAdapter.putObject(
          'public',
          ctx.tenantId,
          processed.extension,
          processed.buffer
        );
        uploadedPublicKeys.push(stored.key);
        processedImageUrls.push(stored.publicUrl!);
      } else {
        throw AppError.badRequest('Please provide 1–5 valid JPEG, PNG, or WebP images.');
      }
    }
  } catch (err) {
    await Promise.all(uploadedPublicKeys.map((k) => storageAdapter.deleteObject('public', k).catch(() => undefined)));
    throw err;
  }

  const bundleItems: BundleItem[] = [];
  if (isBundle) {
    const rawItems = Array.isArray(body.bundleItems) ? body.bundleItems : [];
    if (rawItems.length < 2 || rawItems.length > 20) {
      await Promise.all(uploadedPublicKeys.map((k) => storageAdapter.deleteObject('public', k).catch(() => undefined)));
      throw AppError.badRequest('A bundle must contain between 2 and 20 item rows.');
    }
    for (const item of rawItems) {
      if (!item || typeof item !== 'object') {
        throw AppError.badRequest('Invalid bundle item entry.');
      }
      const rec = item as Record<string, unknown>;
      const itemName = typeof rec.name === 'string' ? rec.name.trim() : '';
      const qty = Number(rec.quantity);
      if (itemName.length < 2 || itemName.length > 120) {
        throw AppError.badRequest('Each bundle item name must be 2–120 characters.');
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
        throw AppError.badRequest('Each bundle item quantity must be between 1 and 99.');
      }
      if (!isValidCondition(rec.condition)) {
        throw AppError.badRequest('Each bundle item requires a valid condition.');
      }
      const notes =
        typeof rec.notes === 'string' && rec.notes.trim() ? rec.notes.trim().slice(0, 255) : undefined;
      bundleItems.push({
        id: typeof rec.id === 'string' && rec.id ? rec.id : newId('bi', 3),
        name: itemName,
        quantity: qty,
        condition: rec.condition as ListingCondition,
        notes,
      });
    }
  }

  return {
    uploadedPublicKeys,
    data: {
      title,
      description,
      categoryId,
      listingType: listingType as ListingType,
      condition: condition as ListingCondition,
      price,
      originalPrice,
      exchangeWanted,
      pickupArea,
      images: processedImageUrls,
      isClearance,
      graduationYear: isClearance ? user.graduationYear : undefined,
      isBundle,
      bundleItems,
    },
  };
}

export const listingService = {
  async getActiveCategories(ctx: TenantContext) {
    const docs = await CategoryModel.find({ tenantId: ctx.tenantId, active: true })
      .sort({ name: 1 })
      .lean();
    return { categories: docs.map(serializeCategory) };
  },

  async browse(
    ctx: TenantContext,
    query: Record<string, unknown>,
    currentUser?: User
  ) {
    const q = typeof query.q === 'string' ? query.q.trim() : '';
    const category = typeof query.category === 'string' ? query.category.trim() : '';
    const type = typeof query.type === 'string' ? query.type.trim() : '';
    const condition = typeof query.condition === 'string' ? query.condition.trim() : '';
    const clearance = query.clearance === 'true';
    const minPriceRaw = query.minPrice ? Number(query.minPrice) : null;
    const maxPriceRaw = query.maxPrice ? Number(query.maxPrice) : null;
    const sort = typeof query.sort === 'string' ? query.sort : 'newest';
    const page = Math.max(1, Number.parseInt(String(query.page || '1'), 10) || 1);
    const pageSize = Math.min(24, Math.max(1, Number.parseInt(String(query.pageSize || '8'), 10) || 8));

    const filter: Record<string, unknown> = {
      tenantId: ctx.tenantId,
      status: 'approved',
    };

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { title: rx },
        { description: rx },
        { pickupArea: rx },
        { exchangeWanted: rx },
      ];
    }
    if (category && category !== 'all') filter.categoryId = category;
    if (type && type !== 'all') filter.listingType = type;
    if (condition && condition !== 'all') filter.condition = condition;
    if (clearance) filter.isClearance = true;

    const minPrice = minPriceRaw !== null && Number.isFinite(minPriceRaw) && minPriceRaw > 0 ? minPriceRaw : null;
    const maxPrice = maxPriceRaw !== null && Number.isFinite(maxPriceRaw) && maxPriceRaw > 0 ? maxPriceRaw : null;
    if (minPrice !== null || maxPrice !== null) {
      filter.listingType = 'sell';
      const priceCond: Record<string, number> = {};
      if (minPrice !== null) priceCond.$gte = minPrice;
      if (maxPrice !== null) priceCond.$lte = maxPrice;
      filter.price = priceCond;
    }

    // Exclude listings whose sellers are blocked
    const activeSellers = await UserModel.find({
      tenantId: ctx.tenantId,
      accountStatus: 'active',
    })
      .select('id')
      .lean();
    const activeSellerIds = activeSellers.map((u) => u.id);
    filter.sellerId = { $in: activeSellerIds };

    const allMatched = await ListingModel.find(filter).lean();

    const sorted = [...allMatched].sort((a, b) => {
      if (sort === 'price_asc') {
        const pa = a.listingType === 'sell' ? a.price ?? 0 : a.listingType === 'donate' ? -1 : Number.MAX_SAFE_INTEGER;
        const pb = b.listingType === 'sell' ? b.price ?? 0 : b.listingType === 'donate' ? -1 : Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
      } else if (sort === 'price_desc') {
        const pa = a.listingType === 'sell' ? a.price ?? 0 : -1;
        const pb = b.listingType === 'sell' ? b.price ?? 0 : -1;
        if (pa !== pb) return pb - pa;
      } else if (sort === 'popular') {
        const popA = a.favoritesCount * 3 + a.viewsCount;
        const popB = b.favoritesCount * 3 + b.viewsCount;
        if (popA !== popB) return popB - popA;
      }
      return b.createdAt.getTime() - a.createdAt.getTime() || a.id.localeCompare(b.id);
    });

    const totalItems = sorted.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

    const [categories, sellers, userFavs, clearanceDocs] = await Promise.all([
      CategoryModel.find({ tenantId: ctx.tenantId }).lean(),
      UserModel.find({ tenantId: ctx.tenantId, id: { $in: paged.map((l) => l.sellerId) } }).lean(),
      currentUser
        ? FavoriteModel.find({ tenantId: ctx.tenantId, userId: currentUser.id }).select('listingId').lean()
        : Promise.resolve([]),
      ListingModel.find({
        tenantId: ctx.tenantId,
        isClearance: true,
        status: { $in: ['approved', 'reserved', 'completed'] },
      })
        .select('status isBundle')
        .lean(),
    ]);

    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const sellerSummaryMap = await buildPublicSellerSummaries(ctx.tenantId, sellers);
    const userFavSet = new Set(userFavs.map((f) => f.listingId));

    const items = paged.map((l) => ({
      ...serializeListing(l),
      categoryName: catMap.get(l.categoryId) || 'General',
      seller: sellerSummaryMap.get(l.sellerId) || null,
      isFavorited: userFavSet.has(l.id),
    }));

    const clearanceStats = {
      listed: clearanceDocs.length,
      available: clearanceDocs.filter((l) => l.status === 'approved').length,
      handedOver: clearanceDocs.filter((l) => l.status === 'completed').length,
      bundlesCount: clearanceDocs.filter((l) => l.isBundle).length,
    };

    return {
      items,
      pagination: { page: safePage, pageSize, totalItems, totalPages },
      clearanceStats,
    };
  },

  async getDetail(ctx: TenantContext, id: string, currentUser?: User) {
    const listing = await ListingModel.findOne({ tenantId: ctx.tenantId, id }).lean();
    if (!listing) {
      throw AppError.notFound('Listing not found.');
    }

    const isOwner = currentUser?.id === listing.sellerId;
    const isAdmin = currentUser?.role === 'admin';
    if (
      listing.status !== 'approved' &&
      !isOwner &&
      !isAdmin &&
      listing.status !== 'reserved' &&
      listing.status !== 'completed'
    ) {
      throw AppError.notFound('Listing not found.');
    }

    const seller = await UserModel.findOne({ tenantId: ctx.tenantId, id: listing.sellerId }).lean();
    if (!seller || (seller.accountStatus === 'blocked' && !isAdmin)) {
      throw AppError.notFound('Listing not found.');
    }

    if (listing.status === 'approved' && !isOwner && !isAdmin) {
      await ListingModel.updateOne(
        { tenantId: ctx.tenantId, id: listing.id, status: 'approved' },
        { $inc: { viewsCount: 1 } }
      );
      listing.viewsCount += 1;
    }

    const [cat, favDoc, myRequestDoc, incomingReqDocs, activeHandoverDoc, sellerSummary] =
      await Promise.all([
        CategoryModel.findOne({ tenantId: ctx.tenantId, id: listing.categoryId }).lean(),
        currentUser
          ? FavoriteModel.exists({ tenantId: ctx.tenantId, userId: currentUser.id, listingId: listing.id })
          : Promise.resolve(null),
        currentUser
          ? RequestModel.findOne({
              tenantId: ctx.tenantId,
              listingId: listing.id,
              buyerId: currentUser.id,
            })
              .sort({ createdAt: -1 })
              .lean()
          : Promise.resolve(null),
        isOwner || isAdmin
          ? RequestModel.find({ tenantId: ctx.tenantId, listingId: listing.id })
              .sort({ createdAt: -1 })
              .lean()
          : Promise.resolve([]),
        HandoverModel.findOne({
          tenantId: ctx.tenantId,
          listingId: listing.id,
          status: { $nin: ['cancelled', 'failed'] },
        }).lean(),
        buildPublicSellerSummary(ctx.tenantId, seller),
      ]);

    const buyerIds = incomingReqDocs.map((r) => r.buyerId);
    const buyers = buyerIds.length
      ? await UserModel.find({ tenantId: ctx.tenantId, id: { $in: buyerIds } }).lean()
      : [];
    const buyerMap = await buildPublicSellerSummaries(ctx.tenantId, buyers);

    const incomingRequests = incomingReqDocs.map((r) => ({
      ...serializeRequest(r),
      buyer: buyerMap.get(r.buyerId) || null,
    }));

    const canSeeHandover =
      isOwner ||
      isAdmin ||
      myRequestDoc?.status === 'accepted' ||
      myRequestDoc?.status === 'completed';

    return {
      listing: {
        ...serializeListing(listing),
        categoryName: cat?.name || 'General',
        seller: sellerSummary,
        isFavorited: Boolean(favDoc),
      },
      myRequest: myRequestDoc ? serializeRequest(myRequestDoc) : null,
      incomingRequests,
      activeHandoverId: canSeeHandover ? activeHandoverDoc?.id || null : null,
    };
  },

  async getPublicProfile(ctx: TenantContext, id: string) {
    const target = await UserModel.findOne({
      tenantId: ctx.tenantId,
      id,
      role: 'student',
    }).lean();
    if (!target || target.accountStatus === 'blocked') {
      throw AppError.notFound('Student profile not found.');
    }

    const [profile, approvedDocs, categories, visibleReviewDocs] = await Promise.all([
      buildPublicSellerSummary(ctx.tenantId, target),
      ListingModel.find({ tenantId: ctx.tenantId, sellerId: target.id, status: 'approved' })
        .sort({ createdAt: -1 })
        .lean(),
      CategoryModel.find({ tenantId: ctx.tenantId }).lean(),
      ReviewModel.find({ tenantId: ctx.tenantId, revieweeId: target.id, hidden: false })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const reviewerIds = visibleReviewDocs.map((r) => r.reviewerId);
    const reviewers = reviewerIds.length
      ? await UserModel.find({ tenantId: ctx.tenantId, id: { $in: reviewerIds } })
          .select('id name')
          .lean()
      : [];
    const reviewerMap = new Map(reviewers.map((u) => [u.id, u.name]));

    return {
      profile,
      approvedListings: approvedDocs.map((l) => ({
        ...serializeListing(l),
        categoryName: catMap.get(l.categoryId) || 'General',
        seller: profile,
      })),
      reviews: visibleReviewDocs.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
        reviewerName: reviewerMap.get(r.reviewerId) || 'MET Student',
      })),
    };
  },

  async create(ctx: TenantContext, user: User, body: Record<string, unknown>) {
    const { uploadedPublicKeys, data } = await validateAndProcessListingPayload(ctx, body, user);
    try {
      const now = new Date();
      const [created] = await ListingModel.create([
        {
          id: newId('lst', 4),
          tenantId: ctx.tenantId,
          sellerId: user.id,
          ...data,
          status: 'pending_approval',
          viewsCount: 0,
          favoritesCount: 0,
          createdAt: now,
          updatedAt: now,
        },
      ]);
      return { listing: serializeListing(created.toObject()) };
    } catch (err) {
      await Promise.all(
        uploadedPublicKeys.map((k) => storageAdapter.deleteObject('public', k).catch(() => undefined))
      );
      throw err;
    }
  },

  async update(ctx: TenantContext, user: User, listingId: string, body: Record<string, unknown>) {
    const existing = await ListingModel.findOne({
      tenantId: ctx.tenantId,
      id: listingId,
      sellerId: user.id,
    }).lean();
    if (!existing) {
      throw AppError.notFound('Listing not found.');
    }
    if (
      existing.status !== 'pending_approval' &&
      existing.status !== 'rejected' &&
      existing.status !== 'approved'
    ) {
      throw AppError.conflict('This listing cannot be edited in its current state.', 'INVALID_STATE');
    }

    const hasLiveReq = await RequestModel.exists({
      tenantId: ctx.tenantId,
      listingId: existing.id,
      status: { $in: ['pending', 'accepted'] },
    });
    if (hasLiveReq) {
      throw AppError.conflict(
        'Listings with pending or accepted requests cannot be edited.',
        'INVALID_STATE'
      );
    }

    const { uploadedPublicKeys, data } = await validateAndProcessListingPayload(ctx, body, user);
    try {
      const updated = await runInTransaction(async (session) => {
        const liveCheck = await RequestModel.exists({
          tenantId: ctx.tenantId,
          listingId: existing.id,
          status: { $in: ['pending', 'accepted'] },
        }).session(session);
        if (liveCheck) {
          throw AppError.conflict(
            'Listings with pending or accepted requests cannot be edited.',
            'INVALID_STATE'
          );
        }

        const doc = await ListingModel.findOneAndUpdate(
          {
            tenantId: ctx.tenantId,
            id: existing.id,
            sellerId: user.id,
            status: { $in: ['pending_approval', 'rejected', 'approved'] },
          },
          {
            $set: {
              ...data,
              status: 'pending_approval',
              updatedAt: new Date(),
            },
            $unset: { moderationReason: 1 },
          },
          { returnDocument: 'after', session }
        ).lean();
        if (!doc) {
          throw AppError.conflict('This listing cannot be edited in its current state.');
        }
        return doc;
      });
      return { listing: serializeListing(updated) };
    } catch (err) {
      await Promise.all(
        uploadedPublicKeys.map((k) => storageAdapter.deleteObject('public', k).catch(() => undefined))
      );
      throw err;
    }
  },

  async withdraw(ctx: TenantContext, user: User, listingId: string, rawReason?: unknown) {
    const reason = validateOptionalReason(rawReason);
    if (reason === null) {
      throw AppError.badRequest('Withdrawal reason must be 255 characters or less.');
    }

    const updated = await runInTransaction(async (session) => {
      const listing = await ListingModel.findOne({
        tenantId: ctx.tenantId,
        id: listingId,
        sellerId: user.id,
      }).session(session);
      if (!listing) {
        throw AppError.notFound('Listing not found.');
      }
      if (listing.status === 'reserved') {
        throw AppError.conflict(
          'Reserved listings cannot be withdrawn until the open handover is closed.',
          'RESERVED'
        );
      }
      if (
        listing.status === 'completed' ||
        listing.status === 'removed' ||
        listing.status === 'withdrawn'
      ) {
        throw AppError.conflict('Listing cannot be withdrawn in its current state.', 'INVALID_STATE');
      }

      const now = new Date();
      listing.status = 'withdrawn';
      listing.withdrawReason = reason || 'Withdrawn by seller';
      listing.updatedAt = now;
      await listing.save({ session });

      const pendingReqs = await RequestModel.find({
        tenantId: ctx.tenantId,
        listingId: listing.id,
        status: 'pending',
      }).session(session);

      if (pendingReqs.length > 0) {
        await RequestModel.updateMany(
          { tenantId: ctx.tenantId, listingId: listing.id, status: 'pending' },
          {
            $set: {
              status: 'closed',
              closeReason: listing.withdrawReason,
              updatedAt: now,
            },
          },
          { session }
        );
        for (const r of pendingReqs) {
          await createNotificationRecord(
            {
              tenantId: ctx.tenantId,
              userId: r.buyerId,
              type: 'request_closed',
              message: `Your request on "${listing.title}" was closed because the seller withdrew the listing.`,
              targetRoute: '/browse',
            },
            session
          );
        }
      }

      return listing.toObject();
    });

    return { listing: serializeListing(updated) };
  },
};
