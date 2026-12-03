import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  DEFAULT_COLLEGE_NAME,
  DEFAULT_TENANT_ID,
  hashPassword,
  STITCH_IMAGES,
  store,
  verifyPassword,
} from './store.ts';
import type {
  AuditEvent,
  BundleItem,
  Listing,
  ListingRequest,
  ReLoopDatabase,
  User,
} from './types.ts';
import {
  isSafeInternalRoute,
  isValidCondition,
  isValidListingType,
  normalizePhone,
  validateAdminReason,
  validateCourse,
  validateEmail,
  validateEnrolment,
  validateGraduationYear,
  validateImageDataOrUrl,
  validateName,
  validateOptionalReason,
  validatePassword,
  validateYearOfStudy,
} from './validation.ts';

const SESSION_COOKIE = 'reloop_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

// Simple in-memory login throttle per IP/email
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginThrottle(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    return true;
  }
  return entry.count < 8;
}

function recordFailedLogin(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 5 * 60 * 1000 });
  } else {
    entry.count += 1;
  }
}

function clearLoginAttempts(key: string): void {
  loginAttempts.delete(key);
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      result[k] = v;
    }
  }
  return result;
}

function setSessionCookie(res: Response, sid: string): void {
  const isProd = process.env.NODE_ENV === 'production';
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(sid)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res: Response): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function sanitizeSelfUser(user: User) {
  return {
    id: user.id,
    tenantId: user.tenantId,
    name: user.name,
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
    verificationStatus: user.verificationStatus,
    college: user.college,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    enrolmentNumber: user.enrolmentNumber,
    course: user.course,
    yearOfStudy: user.yearOfStudy,
    graduationYear: user.graduationYear,
    showCoursePublicly: user.showCoursePublicly,
    createdAt: user.createdAt,
  };
}

function buildPublicSellerSummary(db: ReLoopDatabase, seller: User) {
  const visibleReviews = db.reviews.filter((r) => r.revieweeId === seller.id && !r.hidden);
  const reviewCount = visibleReviews.length;
  const avgRating =
    reviewCount > 0
      ? Number((visibleReviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount).toFixed(1))
      : null;
  const completedHandovers = db.handovers.filter(
    (h) => h.status === 'completed' && (h.sellerId === seller.id || h.buyerId === seller.id)
  ).length;

  return {
    id: seller.id,
    name: seller.name,
    avatarUrl: seller.avatarUrl,
    verificationStatus: seller.verificationStatus,
    college: seller.college,
    course: seller.showCoursePublicly ? seller.course : undefined,
    graduationYear: seller.showCoursePublicly ? seller.graduationYear : undefined,
    ratingAverage: avgRating,
    reviewCount,
    completedHandovers,
  };
}

function addNotification(
  db: ReLoopDatabase,
  userId: string,
  type: string,
  message: string,
  targetRoute: string
): void {
  db.notifications.unshift({
    id: `notif-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: DEFAULT_TENANT_ID,
    userId,
    type,
    message,
    targetRoute: isSafeInternalRoute(targetRoute),
    read: false,
    createdAt: new Date().toISOString(),
  });
}

function addAudit(
  db: ReLoopDatabase,
  actor: User,
  action: string,
  entityType: string,
  entityId: string,
  summary: string,
  reason?: string
): AuditEvent {
  const evt: AuditEvent = {
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    tenantId: DEFAULT_TENANT_ID,
    actorId: actor.id,
    actorName: actor.name,
    action,
    entityType,
    entityId,
    summary,
    reason,
    createdAt: new Date().toISOString(),
  };
  db.auditEvents.unshift(evt);
  return evt;
}

function closeOpenHandoverForRemoval(
  db: ReLoopDatabase,
  listing: Listing,
  reason: string,
  actorLabel: string
): void {
  const now = new Date().toISOString();
  const openHandovers = db.handovers.filter(
    (h) => h.listingId === listing.id && (h.status === 'awaiting_plan' || h.status === 'planned')
  );
  for (const handover of openHandovers) {
    handover.status = 'cancelled';
    handover.closeReason = reason;
    handover.closedBy = actorLabel;
    handover.updatedAt = now;

    const req = db.requests.find((r) => r.id === handover.requestId);
    if (req && req.status === 'accepted') {
      req.status = 'cancelled';
      req.closeReason = reason;
      req.updatedAt = now;
    }

    addNotification(
      db,
      handover.buyerId,
      'handover_cancelled',
      `Handover ${handover.code} for "${listing.title}" was closed because the listing was removed.`,
      '/dashboard'
    );
    if (listing.sellerId !== handover.sellerId) {
      // no-op
    }
  }

  // Close all pending requests on this listing
  const pendingReqs = db.requests.filter((r) => r.listingId === listing.id && r.status === 'pending');
  for (const r of pendingReqs) {
    r.status = 'closed';
    r.closeReason = 'Listing removed by campus moderation';
    r.updatedAt = now;
    addNotification(
      db,
      r.buyerId,
      'request_closed',
      `Your request on "${listing.title}" was closed because the listing is no longer available.`,
      '/browse'
    );
  }
}

interface AuthedRequest extends Request {
  currentUser?: User;
  currentSessionSid?: string;
}

function attachSession(req: AuthedRequest, res: Response, next: NextFunction): void {
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE];
  if (!sid) {
    next();
    return;
  }
  const db = store.getState();
  const session = db.sessions.find((s) => s.sid === sid);
  if (!session || new Date(session.expiresAt).getTime() < Date.now()) {
    clearSessionCookie(res);
    next();
    return;
  }
  const user = db.users.find((u) => u.id === session.userId && u.tenantId === DEFAULT_TENANT_ID);
  if (!user || user.accountStatus === 'blocked') {
    clearSessionCookie(res);
    next();
    return;
  }
  req.currentUser = user;
  req.currentSessionSid = sid;
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  next();
}

function requireVerifiedStudent(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  if (req.currentUser.role !== 'student') {
    res.status(403).json({ error: 'Administrators cannot perform student trading actions.' });
    return;
  }
  if (req.currentUser.verificationStatus !== 'verified') {
    res.status(403).json({
      error: 'Student verification is required before listing or requesting items.',
      verificationStatus: req.currentUser.verificationStatus,
    });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    res.status(401).json({ error: 'Administrator sign-in required.' });
    return;
  }
  if (req.currentUser.role !== 'admin') {
    res.status(403).json({ error: 'Administrator permission required.' });
    return;
  }
  next();
}

export function createApiRouter() {
  const router = express.Router();
  router.use(attachSession);

  // Health
  router.get('/health', (_req, res) => {
    res.json({ ok: true, tenant: DEFAULT_TENANT_ID, college: DEFAULT_COLLEGE_NAME });
  });

  // ── Auth ──────────────────────────────────────────────────────────────────
  router.get('/auth/me', (req: AuthedRequest, res) => {
    if (!req.currentUser) {
      res.json({ user: null, unreadNotifications: 0 });
      return;
    }
    const db = store.getState();
    const unreadNotifications =
      req.currentUser.role === 'student'
        ? db.notifications.filter((n) => n.userId === req.currentUser!.id && !n.read).length
        : 0;
    res.json({ user: sanitizeSelfUser(req.currentUser), unreadNotifications });
  });

  router.post('/auth/login', async (req: AuthedRequest, res) => {
    const email = validateEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const throttleKey = `${req.ip}:${email || 'unknown'}`;

    if (!checkLoginThrottle(throttleKey)) {
      res.status(429).json({ error: 'Too many failed sign-in attempts. Please wait a few minutes and try again.' });
      return;
    }

    if (!email || !password) {
      recordFailedLogin(throttleKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const db = store.getState();
    const user = db.users.find((u) => u.email === email && u.tenantId === DEFAULT_TENANT_ID);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      recordFailedLogin(throttleKey);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.accountStatus === 'blocked') {
      res.status(403).json({
        error: `Your account has been blocked by campus administration. Reason: ${user.blockedReason || 'Policy violation'}`,
      });
      return;
    }

    clearLoginAttempts(throttleKey);
    const sid = crypto.randomBytes(24).toString('hex');
    const csrfToken = crypto.randomBytes(16).toString('hex');
    await store.mutate((draft) => {
      draft.sessions.push({
        sid,
        tenantId: DEFAULT_TENANT_ID,
        userId: user.id,
        csrfToken,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      });
    });

    setSessionCookie(res, sid);
    const nextPath = isSafeInternalRoute(req.body?.next);
    res.json({ user: sanitizeSelfUser(user), next: nextPath });
  });

  router.post('/auth/demo-login', async (req: AuthedRequest, res) => {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const db = store.getState();
    const user = db.users.find((u) => u.id === userId && u.tenantId === DEFAULT_TENANT_ID);
    if (!user) {
      res.status(404).json({ error: 'Demo persona not found.' });
      return;
    }
    if (user.accountStatus === 'blocked') {
      res.status(403).json({ error: 'This account is currently blocked.' });
      return;
    }
    const sid = crypto.randomBytes(24).toString('hex');
    const csrfToken = crypto.randomBytes(16).toString('hex');
    await store.mutate((draft) => {
      draft.sessions.push({
        sid,
        tenantId: DEFAULT_TENANT_ID,
        userId: user.id,
        csrfToken,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      });
    });
    setSessionCookie(res, sid);
    res.json({ user: sanitizeSelfUser(user) });
  });

  router.post('/auth/register', async (req: AuthedRequest, res) => {
    const name = validateName(req.body?.name);
    const email = validateEmail(req.body?.email);
    const password = validatePassword(req.body?.password, email || undefined);
    const phoneCheck = normalizePhone(req.body?.phone);

    if (!name) {
      res.status(400).json({ error: 'Full name must be 2–100 characters.' });
      return;
    }
    if (!email) {
      res.status(400).json({ error: 'Please enter a valid email address (up to 190 characters).' });
      return;
    }
    if (!password) {
      res.status(400).json({
        error: 'Password must be 8–72 characters, include at least one letter and one digit, and differ from your email.',
      });
      return;
    }
    if (!phoneCheck.valid) {
      res.status(400).json({ error: 'Phone number must be a valid 10-digit Indian mobile number starting with 6–9.' });
      return;
    }

    try {
      const sid = crypto.randomBytes(24).toString('hex');
      const csrfToken = crypto.randomBytes(16).toString('hex');
      const createdUser = await store.mutate((draft) => {
        const exists = draft.users.some((u) => u.email === email && u.tenantId === DEFAULT_TENANT_ID);
        if (exists) {
          throw new Error('DUPLICATE_EMAIL');
        }
        const newUser: User = {
          id: `usr-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: DEFAULT_TENANT_ID,
          name,
          email,
          passwordHash: hashPassword(password),
          role: 'student',
          accountStatus: 'active',
          verificationStatus: 'not_submitted',
          college: DEFAULT_COLLEGE_NAME,
          phone: phoneCheck.value,
          showCoursePublicly: true,
          createdAt: new Date().toISOString(),
        };
        draft.users.push(newUser);
        draft.sessions.push({
          sid,
          tenantId: DEFAULT_TENANT_ID,
          userId: newUser.id,
          csrfToken,
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
        });
        return newUser;
      });
      setSessionCookie(res, sid);
      res.status(201).json({ user: sanitizeSelfUser(createdUser) });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_EMAIL') {
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to complete registration right now.' });
    }
  });

  router.post('/auth/logout', async (req: AuthedRequest, res) => {
    const sid = req.currentSessionSid;
    if (sid) {
      await store.mutate((draft) => {
        draft.sessions = draft.sessions.filter((s) => s.sid !== sid);
      });
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.patch('/auth/profile', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const name = req.body?.name !== undefined ? validateName(req.body.name) : user.name;
    if (!name) {
      res.status(400).json({ error: 'Display name must be 2–100 characters.' });
      return;
    }
    const phoneCheck =
      req.body?.phone !== undefined ? normalizePhone(req.body.phone) : { valid: true, value: user.phone };
    if (!phoneCheck.valid) {
      res.status(400).json({ error: 'Phone number must be a valid 10-digit Indian mobile number (6–9).' });
      return;
    }

    let graduationYear = user.graduationYear;
    if (req.body?.graduationYear !== undefined && req.body.graduationYear !== '') {
      const parsedGrad = validateGraduationYear(req.body.graduationYear);
      if (!parsedGrad) {
        res.status(400).json({ error: 'Graduation year must be between 2026 and 2032.' });
        return;
      }
      graduationYear = parsedGrad;
    }

    const updated = await store.mutate((draft) => {
      const target = draft.users.find((u) => u.id === user.id)!;
      target.name = name;
      target.phone = phoneCheck.value;
      if (typeof req.body?.showCoursePublicly === 'boolean') {
        target.showCoursePublicly = req.body.showCoursePublicly;
      }
      if (target.role === 'student' && graduationYear !== undefined) {
        target.graduationYear = graduationYear;
      }
      return target;
    });
    res.json({ user: sanitizeSelfUser(updated) });
  });

  router.post('/auth/change-password', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = validatePassword(req.body?.newPassword, user.email);
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (!newPassword) {
      res.status(400).json({
        error: 'New password must be 8–72 characters, contain a letter and a digit, and differ from your email.',
      });
      return;
    }
    await store.mutate((draft) => {
      const target = draft.users.find((u) => u.id === user.id)!;
      target.passwordHash = hashPassword(newPassword);
    });
    res.json({ ok: true });
  });

  // ── Categories & Browse ───────────────────────────────────────────────────
  router.get('/categories', (_req, res) => {
    const db = store.getState();
    res.json({
      categories: db.categories.filter((c) => c.active),
    });
  });

  router.get('/listings', (req: AuthedRequest, res) => {
    const db = store.getState();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const condition = typeof req.query.condition === 'string' ? req.query.condition.trim() : '';
    const clearance = req.query.clearance === 'true';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const pageSize = Math.min(24, Math.max(1, Number.parseInt(String(req.query.pageSize || '8'), 10) || 8));

    const userFavIds = new Set(
      req.currentUser ? db.favorites.filter((f) => f.userId === req.currentUser!.id).map((f) => f.listingId) : []
    );

    const approvedListings = db.listings.filter((l) => l.status === 'approved');

    let filtered = approvedListings.filter((l) => {
      if (q) {
        const hay = `${l.title} ${l.description} ${l.pickupArea} ${l.exchangeWanted || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (category && category !== 'all' && l.categoryId !== category) return false;
      if (type && type !== 'all' && l.listingType !== type) return false;
      if (condition && condition !== 'all' && l.condition !== condition) return false;
      if (clearance && !l.isClearance) return false;
      if (minPrice !== null && Number.isFinite(minPrice) && minPrice > 0) {
        if (l.listingType !== 'sell' || (l.price || 0) < minPrice) return false;
      }
      if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
        if (l.listingType !== 'sell' || (l.price || 0) > maxPrice) return false;
      }
      return true;
    });

    filtered = [...filtered].sort((a, b) => {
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
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || a.id.localeCompare(b.id);
    });

    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

    const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
    const userMap = new Map(db.users.map((u) => [u.id, u]));

    const items = paged.map((l) => {
      const seller = userMap.get(l.sellerId);
      return {
        ...l,
        categoryName: catMap.get(l.categoryId) || 'General',
        seller: seller ? buildPublicSellerSummary(db, seller) : null,
        isFavorited: userFavIds.has(l.id),
      };
    });

    // Data-derived Graduation Clearance hub counts
    const eligibleClearance = db.listings.filter(
      (l) => l.isClearance && (l.status === 'approved' || l.status === 'reserved' || l.status === 'completed')
    );
    const clearanceStats = {
      listed: eligibleClearance.length,
      available: eligibleClearance.filter((l) => l.status === 'approved').length,
      handedOver: eligibleClearance.filter((l) => l.status === 'completed').length,
      bundlesCount: eligibleClearance.filter((l) => l.isBundle).length,
    };

    res.json({
      items,
      pagination: {
        page: safePage,
        pageSize,
        totalItems,
        totalPages,
      },
      clearanceStats,
    });
  });

  router.get('/listings/:id', (req: AuthedRequest, res) => {
    const db = store.getState();
    const listing = db.listings.find((l) => l.id === req.params.id && l.tenantId === DEFAULT_TENANT_ID);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const isOwner = req.currentUser?.id === listing.sellerId;
    const isAdmin = req.currentUser?.role === 'admin';
    if (listing.status !== 'approved' && !isOwner && !isAdmin && listing.status !== 'reserved' && listing.status !== 'completed') {
      // Prevent probing pending/rejected/withdrawn/removed listings
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const seller = db.users.find((u) => u.id === listing.sellerId);
    if (!seller || (seller.accountStatus === 'blocked' && !isAdmin)) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const cat = db.categories.find((c) => c.id === listing.categoryId);
    const isFavorited = req.currentUser
      ? db.favorites.some((f) => f.userId === req.currentUser!.id && f.listingId === listing.id)
      : false;

    const myRequest = req.currentUser
      ? db.requests
          .filter((r) => r.listingId === listing.id && r.buyerId === req.currentUser!.id)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0] || null
      : null;

    const incomingRequests =
      isOwner || isAdmin
        ? db.requests
            .filter((r) => r.listingId === listing.id)
            .map((r) => {
              const buyer = db.users.find((u) => u.id === r.buyerId);
              return {
                ...r,
                buyer: buyer ? buildPublicSellerSummary(db, buyer) : null,
              };
            })
        : [];

    const activeHandover =
      isOwner || isAdmin || myRequest?.status === 'accepted' || myRequest?.status === 'completed'
        ? db.handovers.find((h) => h.listingId === listing.id && (h.status !== 'cancelled' && h.status !== 'failed')) || null
        : null;

    res.json({
      listing: {
        ...listing,
        categoryName: cat?.name || 'General',
        seller: buildPublicSellerSummary(db, seller),
        isFavorited,
      },
      myRequest,
      incomingRequests,
      activeHandoverId: activeHandover?.id || null,
    });
  });

  // ── Public Student Profile ────────────────────────────────────────────────
  router.get('/profiles/:id', (req, res) => {
    const db = store.getState();
    const target = db.users.find(
      (u) => u.id === req.params.id && u.tenantId === DEFAULT_TENANT_ID && u.role === 'student'
    );
    if (!target || target.accountStatus === 'blocked') {
      res.status(404).json({ error: 'Student profile not found.' });
      return;
    }

    const profile = buildPublicSellerSummary(db, target);
    const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
    const approvedListings = db.listings
      .filter((l) => l.sellerId === target.id && l.status === 'approved')
      .map((l) => ({
        ...l,
        categoryName: catMap.get(l.categoryId) || 'General',
        seller: profile,
      }));

    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const visibleReviews = db.reviews
      .filter((r) => r.revieweeId === target.id && !r.hidden)
      .map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        reviewerName: userMap.get(r.reviewerId)?.name || 'MET Student',
      }));

    res.json({
      profile,
      approvedListings,
      reviews: visibleReviews,
    });
  });

  // ── Student Verification ──────────────────────────────────────────────────
  router.get('/verification', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const submissions = db.verifications
      .filter((v) => v.userId === req.currentUser!.id)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime())
      .map(({ privateImageDataUrl: _hidden, ...safe }) => safe);
    res.json({
      verificationStatus: req.currentUser!.verificationStatus,
      submissions,
    });
  });

  router.post('/verification', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Only students can submit verification.' });
      return;
    }
    if (user.verificationStatus === 'pending') {
      res.status(409).json({ error: 'You already have a verification submission awaiting review.' });
      return;
    }
    if (user.verificationStatus === 'verified') {
      res.status(409).json({ error: 'Your student account is already verified.' });
      return;
    }

    const enrolmentNumber = validateEnrolment(req.body?.enrolmentNumber);
    const course = validateCourse(req.body?.course);
    const yearOfStudy = validateYearOfStudy(req.body?.yearOfStudy);
    const graduationYear = validateGraduationYear(req.body?.graduationYear);
    const consentAccepted = req.body?.consentAccepted === true;
    const idImage = req.body?.idImage;

    if (!enrolmentNumber) {
      res.status(400).json({ error: 'Enrolment number must be 4–40 characters (letters, digits, hyphen, slash).' });
      return;
    }
    if (!course) {
      res.status(400).json({ error: 'Course / programme must be 2–100 characters.' });
      return;
    }
    if (!yearOfStudy) {
      res.status(400).json({ error: 'Year of study must be between 1 and 6.' });
      return;
    }
    if (!graduationYear) {
      res.status(400).json({ error: 'Expected graduation year must be between 2026 and 2032.' });
      return;
    }
    if (!consentAccepted) {
      res.status(400).json({ error: 'You must accept the student verification consent statement.' });
      return;
    }
    if (!validateImageDataOrUrl(idImage)) {
      res.status(400).json({ error: 'Please upload a valid JPEG, PNG, or WebP ID card image (max 3 MB).' });
      return;
    }

    try {
      const result = await store.mutate((draft) => {
        const targetUser = draft.users.find((u) => u.id === user.id)!;
        if (targetUser.verificationStatus === 'pending') {
          throw new Error('ALREADY_PENDING');
        }
        const subId = `ver-${crypto.randomUUID().slice(0, 8)}`;
        const submission = {
          id: subId,
          tenantId: DEFAULT_TENANT_ID,
          userId: user.id,
          enrolmentNumber,
          course,
          yearOfStudy,
          graduationYear,
          consentAccepted: true,
          privateImageDataUrl: String(idImage),
          status: 'pending' as const,
          submittedAt: new Date().toISOString(),
        };
        draft.verifications.unshift(submission);
        targetUser.verificationStatus = 'pending';
        targetUser.enrolmentNumber = enrolmentNumber;
        targetUser.course = course;
        targetUser.yearOfStudy = yearOfStudy;
        targetUser.graduationYear = graduationYear;
        const { privateImageDataUrl: _hidden, ...safe } = submission;
        return { user: sanitizeSelfUser(targetUser), submission: safe };
      });
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_PENDING') {
        res.status(409).json({ error: 'A pending verification submission already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to save verification submission.' });
    }
  });

  // ── Create / Edit / Withdraw Listings ─────────────────────────────────────
  function validateListingPayload(body: Record<string, unknown>, db: ReLoopDatabase, user: User) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const categoryId = typeof body.categoryId === 'string' ? body.categoryId : '';
    const listingType = body.listingType;
    const condition = body.condition;
    const pickupArea = typeof body.pickupArea === 'string' ? body.pickupArea.trim() : '';
    const isClearance = body.isClearance === true;
    const isBundle = body.isBundle === true;

    if (title.length < 5 || title.length > 120) return { error: 'Listing title must be 5–120 characters.' };
    if (description.length < 20 || description.length > 2000) return { error: 'Description must be 20–2000 characters.' };
    const category = db.categories.find((c) => c.id === categoryId && c.active);
    if (!category) return { error: 'Please select an active category.' };
    if (!isValidListingType(listingType)) return { error: 'Invalid listing type.' };
    if (!isValidCondition(condition)) return { error: 'Invalid condition selected.' };
    if (pickupArea.length < 2 || pickupArea.length > 120) return { error: 'Campus pickup area is required.' };

    let price: number | undefined;
    let originalPrice: number | undefined;
    let exchangeWanted: string | undefined;

    if (listingType === 'sell') {
      const p = Number(body.price);
      if (!Number.isFinite(p) || p <= 0 || p > 99999.99) {
        return { error: 'Sell listings require a positive INR price up to ₹99,999.99.' };
      }
      price = Math.round(p * 100) / 100;
      if (body.originalPrice !== undefined && body.originalPrice !== '' && body.originalPrice !== null) {
        const op = Number(body.originalPrice);
        if (!Number.isFinite(op) || op < price) {
          return { error: 'Original price must be at least the asking price.' };
        }
        originalPrice = Math.round(op * 100) / 100;
      }
    } else if (listingType === 'exchange') {
      const ew = typeof body.exchangeWanted === 'string' ? body.exchangeWanted.trim() : '';
      if (ew.length < 5 || ew.length > 255) {
        return { error: 'Exchange listings require a wanted-item description (5–255 characters).' };
      }
      exchangeWanted = ew;
    }

    if (isClearance && !user.graduationYear) {
      return { error: 'Please add your expected graduation year to your profile before flagging Graduation Clearance.' };
    }

    const rawImages = Array.isArray(body.images) ? body.images : [];
    if (rawImages.length < 1 || rawImages.length > 5 || !rawImages.every(validateImageDataOrUrl)) {
      return { error: 'Please provide 1–5 valid JPEG, PNG, or WebP images.' };
    }

    let bundleItems: BundleItem[] = [];
    if (isBundle) {
      const rawItems = Array.isArray(body.bundleItems) ? body.bundleItems : [];
      if (rawItems.length < 2 || rawItems.length > 20) {
        return { error: 'A bundle must contain between 2 and 20 item rows.' };
      }
      for (const item of rawItems) {
        if (!item || typeof item !== 'object') return { error: 'Invalid bundle item entry.' };
        const rec = item as Record<string, unknown>;
        const itemName = typeof rec.name === 'string' ? rec.name.trim() : '';
        const qty = Number(rec.quantity);
        if (itemName.length < 2 || itemName.length > 120) {
          return { error: 'Each bundle item name must be 2–120 characters.' };
        }
        if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
          return { error: 'Each bundle item quantity must be between 1 and 99.' };
        }
        if (!isValidCondition(rec.condition)) {
          return { error: 'Each bundle item requires a valid condition.' };
        }
        const notes = typeof rec.notes === 'string' && rec.notes.trim() ? rec.notes.trim().slice(0, 255) : undefined;
        bundleItems.push({
          id: typeof rec.id === 'string' && rec.id ? rec.id : `bi-${crypto.randomUUID().slice(0, 6)}`,
          name: itemName,
          quantity: qty,
          condition: rec.condition,
          notes,
        });
      }
    }

    return {
      data: {
        title,
        description,
        categoryId,
        listingType,
        condition,
        price,
        originalPrice,
        exchangeWanted,
        pickupArea,
        images: rawImages.map(String),
        isClearance,
        graduationYear: isClearance ? user.graduationYear : undefined,
        isBundle,
        bundleItems,
      },
    };
  }

  router.post('/listings', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.currentUser!;
    const validated = validateListingPayload(req.body || {}, db, user);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const now = new Date().toISOString();
    const created = await store.mutate((draft) => {
      const listing: Listing = {
        id: `lst-${crypto.randomUUID().slice(0, 6)}`,
        tenantId: DEFAULT_TENANT_ID,
        sellerId: user.id,
        ...validated.data,
        status: 'pending_approval',
        viewsCount: 0,
        favoritesCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      draft.listings.unshift(listing);
      return listing;
    });

    res.status(201).json({ listing: created });
  });

  router.patch('/listings/:id', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const db = store.getState();
    const existing = db.listings.find((l) => l.id === req.params.id && l.tenantId === DEFAULT_TENANT_ID);
    if (!existing || existing.sellerId !== user.id) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (existing.status !== 'pending_approval' && existing.status !== 'rejected' && existing.status !== 'approved') {
      res.status(409).json({ error: 'This listing cannot be edited in its current state.' });
      return;
    }
    const hasLiveReq = db.requests.some(
      (r) => r.listingId === existing.id && (r.status === 'pending' || r.status === 'accepted')
    );
    if (hasLiveReq) {
      res.status(409).json({ error: 'Listings with pending or accepted requests cannot be edited.' });
      return;
    }

    const validated = validateListingPayload(req.body || {}, db, user);
    if ('error' in validated) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const updated = await store.mutate((draft) => {
      const target = draft.listings.find((l) => l.id === existing.id)!;
      Object.assign(target, validated.data);
      target.status = 'pending_approval';
      target.moderationReason = undefined;
      target.updatedAt = new Date().toISOString();
      return target;
    });

    res.json({ listing: updated });
  });

  router.post('/listings/:id/withdraw', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const reason = validateOptionalReason(req.body?.reason);
    if (reason === null) {
      res.status(400).json({ error: 'Withdrawal reason must be 255 characters or less.' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const listing = draft.listings.find((l) => l.id === req.params.id && l.sellerId === user.id);
        if (!listing) throw new Error('NOT_FOUND');
        if (listing.status === 'reserved') throw new Error('RESERVED');
        if (listing.status === 'completed' || listing.status === 'removed' || listing.status === 'withdrawn') {
          throw new Error('INVALID_STATE');
        }
        const now = new Date().toISOString();
        listing.status = 'withdrawn';
        listing.withdrawReason = reason || 'Withdrawn by seller';
        listing.updatedAt = now;

        const pendingReqs = draft.requests.filter((r) => r.listingId === listing.id && r.status === 'pending');
        for (const r of pendingReqs) {
          r.status = 'closed';
          r.closeReason = listing.withdrawReason;
          r.updatedAt = now;
          addNotification(
            draft,
            r.buyerId,
            'request_closed',
            `Your request on "${listing.title}" was closed because the seller withdrew the listing.`,
            '/browse'
          );
        }
        return listing;
      });
      res.json({ listing: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'RESERVED') {
        res.status(409).json({ error: 'Reserved listings cannot be withdrawn until the open handover is closed.' });
        return;
      }
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      res.status(409).json({ error: 'Listing cannot be withdrawn in its current state.' });
    }
  });

  // ── Favorites & Reports ───────────────────────────────────────────────────
  router.get('/favorites', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const userFavs = db.favorites.filter((f) => f.userId === req.currentUser!.id);
    const catMap = new Map(db.categories.map((c) => [c.id, c.name]));
    const userMap = new Map(db.users.map((u) => [u.id, u]));

    const items = userFavs
      .map((fav) => {
        const listing = db.listings.find((l) => l.id === fav.listingId);
        if (!listing) return null;
        const seller = userMap.get(listing.sellerId);
        return {
          favoriteId: fav.id,
          savedAt: fav.createdAt,
          listing: {
            ...listing,
            categoryName: catMap.get(listing.categoryId) || 'General',
            seller: seller ? buildPublicSellerSummary(db, seller) : null,
          },
        };
      })
      .filter(Boolean);

    res.json({ items });
  });

  router.post('/favorites/:listingId', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const listingId = req.params.listingId;
    const db = store.getState();
    const listing = db.listings.find((l) => l.id === listingId && l.tenantId === DEFAULT_TENANT_ID);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    const result = await store.mutate((draft) => {
      const exists = draft.favorites.some((f) => f.userId === user.id && f.listingId === listingId);
      if (!exists) {
        draft.favorites.push({
          id: `fav-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: DEFAULT_TENANT_ID,
          userId: user.id,
          listingId,
          createdAt: new Date().toISOString(),
        });
      }
      const count = draft.favorites.filter((f) => f.listingId === listingId).length;
      const targetListing = draft.listings.find((l) => l.id === listingId);
      if (targetListing) targetListing.favoritesCount = count;
      return { favorited: true, favoritesCount: count };
    });

    res.json(result);
  });

  router.delete('/favorites/:listingId', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const listingId = req.params.listingId;
    const result = await store.mutate((draft) => {
      draft.favorites = draft.favorites.filter((f) => !(f.userId === user.id && f.listingId === listingId));
      const count = draft.favorites.filter((f) => f.listingId === listingId).length;
      const targetListing = draft.listings.find((l) => l.id === listingId);
      if (targetListing) targetListing.favoritesCount = count;
      return { favorited: false, favoritesCount: count };
    });
    res.json(result);
  });

  router.post('/reports', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Only students can submit listing reports.' });
      return;
    }
    const listingId = typeof req.body?.listingId === 'string' ? req.body.listingId : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    const detail = typeof req.body?.detail === 'string' ? req.body.detail.trim().slice(0, 500) : undefined;

    if (!reason || reason.length < 3 || reason.length > 100) {
      res.status(400).json({ error: 'Please select a report reason.' });
      return;
    }

    try {
      const report = await store.mutate((draft) => {
        const listing = draft.listings.find((l) => l.id === listingId && l.status === 'approved');
        if (!listing) throw new Error('NOT_FOUND');
        const duplicate = draft.reports.some(
          (r) => r.listingId === listingId && r.reporterId === user.id && r.status === 'open'
        );
        if (duplicate) throw new Error('DUPLICATE');
        const created = {
          id: `rep-${crypto.randomUUID().slice(0, 6)}`,
          code: `#REP-${Math.floor(100 + Math.random() * 900)}`,
          tenantId: DEFAULT_TENANT_ID,
          listingId,
          reporterId: user.id,
          reason,
          detail,
          status: 'open' as const,
          createdAt: new Date().toISOString(),
        };
        draft.reports.unshift(created);
        return created;
      });
      res.status(201).json({ report });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE') {
        res.status(409).json({ error: 'You already have an open report for this listing.' });
        return;
      }
      res.status(404).json({ error: 'Listing not available to report.' });
    }
  });

  // ── Buyer Requests & Exactly-One-Buyer Acceptance ─────────────────────────
  router.post('/requests', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const buyer = req.currentUser!;
    const listingId = typeof req.body?.listingId === 'string' ? req.body.listingId : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (message.length < 10 || message.length > 500) {
      res.status(400).json({ error: 'Message to seller must be 10–500 characters.' });
      return;
    }

    try {
      const created = await store.mutate((draft) => {
        const listing = draft.listings.find((l) => l.id === listingId && l.tenantId === DEFAULT_TENANT_ID);
        if (!listing || listing.status !== 'approved') {
          throw new Error('UNAVAILABLE');
        }
        if (listing.sellerId === buyer.id) {
          throw new Error('SELF_REQUEST');
        }
        const hasLive = draft.requests.some(
          (r) => r.listingId === listingId && r.buyerId === buyer.id && (r.status === 'pending' || r.status === 'accepted')
        );
        if (hasLive) {
          throw new Error('DUPLICATE_LIVE');
        }
        const wasDeclined = draft.requests.some(
          (r) => r.listingId === listingId && r.buyerId === buyer.id && r.status === 'rejected'
        );
        if (wasDeclined) {
          throw new Error('PREVIOUSLY_DECLINED');
        }

        const requestType =
          listing.listingType === 'sell' ? 'buy' : listing.listingType === 'donate' ? 'claim' : 'exchange';

        let offerPrice: number | undefined;
        let exchangeOffer: string | undefined;

        if (listing.listingType === 'sell') {
          if (req.body?.offerPrice !== undefined && req.body.offerPrice !== '' && req.body.offerPrice !== null) {
            const op = Number(req.body.offerPrice);
            if (!Number.isFinite(op) || op <= 0 || op > (listing.price || 0)) {
              throw new Error('INVALID_OFFER');
            }
            offerPrice = Math.round(op * 100) / 100;
          } else {
            offerPrice = listing.price;
          }
        } else if (listing.listingType === 'exchange') {
          const eo = typeof req.body?.exchangeOffer === 'string' ? req.body.exchangeOffer.trim() : '';
          if (eo.length < 3 || eo.length > 255) {
            throw new Error('INVALID_EXCHANGE_OFFER');
          }
          exchangeOffer = eo;
        }

        const now = new Date().toISOString();
        const requestRecord: ListingRequest = {
          id: `req-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: DEFAULT_TENANT_ID,
          listingId,
          buyerId: buyer.id,
          sellerId: listing.sellerId,
          requestType,
          offerPrice,
          exchangeOffer,
          message,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        draft.requests.unshift(requestRecord);

        addNotification(
          draft,
          listing.sellerId,
          'request_submitted',
          `New ${requestType} request from ${buyer.name} on "${listing.title}".`,
          `/listings/${listing.id}`
        );

        return requestRecord;
      });
      res.status(201).json({ request: created });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'SELF_REQUEST') {
        res.status(400).json({ error: 'You cannot request your own listing.' });
        return;
      }
      if (code === 'DUPLICATE_LIVE') {
        res.status(409).json({ error: 'You already have an active request for this listing.' });
        return;
      }
      if (code === 'PREVIOUSLY_DECLINED') {
        res.status(403).json({ error: 'Your previous request on this listing was declined by the seller.' });
        return;
      }
      if (code === 'INVALID_OFFER') {
        res.status(400).json({ error: 'Offer price must be positive and at or below the asking price.' });
        return;
      }
      if (code === 'INVALID_EXCHANGE_OFFER') {
        res.status(400).json({ error: 'Please specify what item you are offering to exchange (3–255 chars).' });
        return;
      }
      res.status(409).json({ error: 'This listing is no longer available for requests.' });
    }
  });

  router.post('/requests/:id/cancel', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const buyer = req.currentUser!;
    try {
      const updated = await store.mutate((draft) => {
        const request = draft.requests.find((r) => r.id === req.params.id && r.buyerId === buyer.id);
        if (!request) throw new Error('NOT_FOUND');
        if (request.status !== 'pending') throw new Error('NOT_PENDING');
        request.status = 'cancelled';
        request.updatedAt = new Date().toISOString();
        const listing = draft.listings.find((l) => l.id === request.listingId);
        if (listing) {
          addNotification(
            draft,
            listing.sellerId,
            'request_cancelled',
            `${buyer.name} cancelled their pending request on "${listing.title}".`,
            `/listings/${listing.id}`
          );
        }
        return request;
      });
      res.json({ request: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_PENDING') {
        res.status(409).json({ error: 'Only pending requests can be cancelled here.' });
        return;
      }
      res.status(404).json({ error: 'Request not found.' });
    }
  });

  router.post('/requests/:id/accept', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const seller = req.currentUser!;
    try {
      const result = await store.mutate((draft) => {
        const winner = draft.requests.find((r) => r.id === req.params.id);
        if (!winner || winner.sellerId !== seller.id) throw new Error('NOT_FOUND');
        if (winner.status !== 'pending') throw new Error('REQUEST_NOT_PENDING');

        const listing = draft.listings.find((l) => l.id === winner.listingId);
        if (!listing || listing.status !== 'approved') throw new Error('LISTING_NOT_APPROVED');

        const existingOpenHandover = draft.handovers.some(
          (h) => h.listingId === listing.id && (h.status === 'awaiting_plan' || h.status === 'planned')
        );
        if (existingOpenHandover) throw new Error('HANDOVER_EXISTS');

        const now = new Date().toISOString();
        winner.status = 'accepted';
        winner.updatedAt = now;
        listing.status = 'reserved';
        listing.updatedAt = now;

        const handoverId = `hnd-${crypto.randomUUID().slice(0, 6)}`;
        const handoverCode = `#HND-${Math.floor(1050 + Math.random() * 8900)}`;
        const handover = {
          id: handoverId,
          code: handoverCode,
          tenantId: DEFAULT_TENANT_ID,
          listingId: listing.id,
          requestId: winner.id,
          sellerId: seller.id,
          buyerId: winner.buyerId,
          status: 'awaiting_plan' as const,
          createdAt: now,
          updatedAt: now,
        };
        draft.handovers.unshift(handover);

        // Close all competing pending requests consistently
        const competing = draft.requests.filter(
          (r) => r.listingId === listing.id && r.id !== winner.id && r.status === 'pending'
        );
        for (const comp of competing) {
          comp.status = 'closed';
          comp.closeReason = 'Another buyer was accepted for this listing.';
          comp.updatedAt = now;
          addNotification(
            draft,
            comp.buyerId,
            'request_closed',
            `Another buyer was accepted for "${listing.title}". Your request is now closed.`,
            '/browse'
          );
        }

        addNotification(
          draft,
          winner.buyerId,
          'request_accepted',
          `Your request for "${listing.title}" was accepted! Coordinate campus handover ${handoverCode}.`,
          `/handovers/${handover.id}`
        );

        return { request: winner, handover };
      });

      res.json(result);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'Request not found.' });
        return;
      }
      res.status(409).json({
        error: 'This listing is no longer available or another buyer has already been accepted.',
      });
    }
  });

  router.post('/requests/:id/decline', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const seller = req.currentUser!;
    const reason = validateOptionalReason(req.body?.reason);
    if (reason === null) {
      res.status(400).json({ error: 'Decline reason must be 255 characters or less.' });
      return;
    }
    try {
      const updated = await store.mutate((draft) => {
        const request = draft.requests.find((r) => r.id === req.params.id && r.sellerId === seller.id);
        if (!request) throw new Error('NOT_FOUND');
        if (request.status !== 'pending') throw new Error('NOT_PENDING');
        request.status = 'rejected';
        request.decisionReason = reason;
        request.updatedAt = new Date().toISOString();
        const listing = draft.listings.find((l) => l.id === request.listingId);
        if (listing) {
          addNotification(
            draft,
            request.buyerId,
            'request_declined',
            `Your request for "${listing.title}" was declined by the seller.`,
            '/dashboard'
          );
        }
        return request;
      });
      res.json({ request: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'NOT_PENDING') {
        res.status(409).json({ error: 'Only pending requests can be declined.' });
        return;
      }
      res.status(404).json({ error: 'Request not found.' });
    }
  });

  // ── Handovers & Two-Party Completion ──────────────────────────────────────
  router.get('/handovers/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = store.getState();
    const user = req.currentUser!;
    const handover = db.handovers.find((h) => h.id === req.params.id && h.tenantId === DEFAULT_TENANT_ID);
    if (!handover) {
      res.status(404).json({ error: 'Handover not found.' });
      return;
    }

    const isSeller = user.id === handover.sellerId;
    const isBuyer = user.id === handover.buyerId;
    const isAdmin = user.role === 'admin';
    if (!isSeller && !isBuyer && !isAdmin) {
      res.status(403).json({ error: 'You are not a participant in this handover.' });
      return;
    }

    const listing = db.listings.find((l) => l.id === handover.listingId);
    const request = db.requests.find((r) => r.id === handover.requestId);
    const seller = db.users.find((u) => u.id === handover.sellerId);
    const buyer = db.users.find((u) => u.id === handover.buyerId);

    const isOpen = handover.status === 'awaiting_plan' || handover.status === 'planned';
    const counterpartUser = isSeller ? buyer : seller;
    // FR-HAND-07: Contact phone visible ONLY to the two participants during an open handover
    const counterpartPhone =
      (isSeller || isBuyer) && isOpen && counterpartUser?.phone ? counterpartUser.phone : null;

    const myReview = db.reviews.find((r) => r.handoverId === handover.id && r.reviewerId === user.id) || null;
    const counterpartReview =
      db.reviews.find((r) => r.handoverId === handover.id && r.reviewerId !== user.id && !r.hidden) || null;

    res.json({
      handover,
      listing: listing || null,
      request: request || null,
      seller: seller ? buildPublicSellerSummary(db, seller) : null,
      buyer: buyer ? buildPublicSellerSummary(db, buyer) : null,
      counterpartPhone,
      myReview,
      counterpartReview,
    });
  });

  router.post('/handovers/:id/plan', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const location = typeof req.body?.location === 'string' ? req.body.location.trim() : '';
    const scheduledAtRaw = typeof req.body?.scheduledAt === 'string' ? req.body.scheduledAt : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 255) : undefined;

    if (location.length < 3 || location.length > 150) {
      res.status(400).json({ error: 'Campus meetup location must be 3–150 characters.' });
      return;
    }
    const scheduledMs = Date.parse(scheduledAtRaw);
    if (Number.isNaN(scheduledMs)) {
      res.status(400).json({ error: 'Please select a valid meetup date and time.' });
      return;
    }
    const nowMs = Date.now();
    const minMs = nowMs + 15 * 60 * 1000;
    const maxMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    if (scheduledMs < minMs || scheduledMs > maxMs) {
      res.status(400).json({ error: 'Meetup time must be at least 15 minutes ahead and within 30 days.' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const handover = draft.handovers.find((h) => h.id === req.params.id);
        if (!handover) throw new Error('NOT_FOUND');
        if (handover.sellerId !== user.id && handover.buyerId !== user.id) throw new Error('FORBIDDEN');
        if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') throw new Error('CLOSED');

        const now = new Date().toISOString();
        handover.plan = {
          location,
          scheduledAt: new Date(scheduledMs).toISOString(),
          note,
          proposedBy: user.id,
          proposedAt: now,
        };
        handover.status = 'awaiting_plan';
        handover.updatedAt = now;

        const otherId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;
        addNotification(
          draft,
          otherId,
          'handover_plan_proposed',
          `${user.name} proposed a campus meetup plan for ${handover.code}.`,
          `/handovers/${handover.id}`
        );

        return handover;
      });
      res.json({ handover: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'FORBIDDEN') res.status(403).json({ error: 'Not a participant.' });
      else if (code === 'CLOSED') res.status(409).json({ error: 'Handover is already closed.' });
      else res.status(404).json({ error: 'Handover not found.' });
    }
  });

  router.post('/handovers/:id/confirm-plan', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    try {
      const updated = await store.mutate((draft) => {
        const handover = draft.handovers.find((h) => h.id === req.params.id);
        if (!handover) throw new Error('NOT_FOUND');
        if (handover.sellerId !== user.id && handover.buyerId !== user.id) throw new Error('FORBIDDEN');
        if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') throw new Error('CLOSED');
        if (!handover.plan) throw new Error('NO_PLAN');
        if (handover.plan.proposedBy === user.id) throw new Error('PROPOSER_CANNOT_CONFIRM');

        const now = new Date().toISOString();
        handover.plan.confirmedBy = user.id;
        handover.plan.confirmedAt = now;
        handover.status = 'planned';
        handover.updatedAt = now;

        const listing = draft.listings.find((l) => l.id === handover.listingId);
        addNotification(
          draft,
          handover.plan.proposedBy,
          'handover_plan_confirmed',
          `${user.name} confirmed the handover plan for ${listing?.title || handover.code}.`,
          `/handovers/${handover.id}`
        );

        return handover;
      });
      res.json({ handover: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'PROPOSER_CANNOT_CONFIRM') {
        res.status(409).json({ error: 'Only the other student can confirm your proposed meetup plan.' });
        return;
      }
      res.status(409).json({ error: 'Unable to confirm meetup plan.' });
    }
  });

  router.post('/handovers/:id/confirm-completion', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    try {
      const updated = await store.mutate((draft) => {
        const handover = draft.handovers.find((h) => h.id === req.params.id);
        if (!handover) throw new Error('NOT_FOUND');
        const isSeller = handover.sellerId === user.id;
        const isBuyer = handover.buyerId === user.id;
        if (!isSeller && !isBuyer) throw new Error('FORBIDDEN');
        if (handover.status === 'completed') return handover; // idempotent retry
        if (handover.status === 'cancelled' || handover.status === 'failed') throw new Error('CLOSED');

        const now = new Date().toISOString();
        if (isSeller && !handover.sellerConfirmedAt) {
          handover.sellerConfirmedAt = now;
        }
        if (isBuyer && !handover.buyerConfirmedAt) {
          handover.buyerConfirmedAt = now;
        }
        handover.updatedAt = now;

        const listing = draft.listings.find((l) => l.id === handover.listingId);
        const request = draft.requests.find((r) => r.id === handover.requestId);

        if (handover.sellerConfirmedAt && handover.buyerConfirmedAt) {
          if (!handover.plan || handover.status === 'awaiting_plan') {
            handover.planSkipped = !handover.plan;
          }
          handover.status = 'completed';
          handover.completedAt = now;
          handover.completedBy = 'mutual';
          if (request) {
            request.status = 'completed';
            request.updatedAt = now;
          }
          if (listing) {
            listing.status = 'completed';
            listing.updatedAt = now;
          }
          addNotification(
            draft,
            handover.sellerId,
            'handover_completed',
            `Handover ${handover.code} is complete! You can now leave a review.`,
            `/handovers/${handover.id}`
          );
          addNotification(
            draft,
            handover.buyerId,
            'handover_completed',
            `Handover ${handover.code} is complete! You can now leave a review.`,
            `/handovers/${handover.id}`
          );
        } else {
          const otherId = isSeller ? handover.buyerId : handover.sellerId;
          addNotification(
            draft,
            otherId,
            'handover_completion_confirmed',
            `${user.name} confirmed completion for ${handover.code}. Waiting for your confirmation.`,
            `/handovers/${handover.id}`
          );
        }

        return handover;
      });
      res.json({ handover: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'FORBIDDEN') res.status(403).json({ error: 'Not a participant.' });
      else if (code === 'CLOSED') res.status(409).json({ error: 'Cancelled or failed handovers cannot be completed.' });
      else res.status(404).json({ error: 'Handover not found.' });
    }
  });

  router.post('/handovers/:id/cancel', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const outcome = req.body?.outcome === 'failed' ? 'failed' : 'cancelled';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 5 || reason.length > 255) {
      res.status(400).json({ error: 'Please enter a reason (5–255 characters).' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const handover = draft.handovers.find((h) => h.id === req.params.id);
        if (!handover) throw new Error('NOT_FOUND');
        if (handover.sellerId !== user.id && handover.buyerId !== user.id) throw new Error('FORBIDDEN');
        if (handover.status !== 'awaiting_plan' && handover.status !== 'planned') throw new Error('CLOSED');

        const now = new Date().toISOString();
        handover.status = outcome;
        handover.closeReason = reason;
        handover.closedBy = user.id;
        handover.updatedAt = now;

        const request = draft.requests.find((r) => r.id === handover.requestId);
        if (request) {
          request.status = 'cancelled';
          request.closeReason = reason;
          request.updatedAt = now;
        }

        const listing = draft.listings.find((l) => l.id === handover.listingId);
        if (listing && listing.status === 'reserved') {
          listing.status = 'approved';
          listing.updatedAt = now;

          // Notify previously closed buyers (not reviving old closed requests)
          const closedByAcceptance = draft.requests.filter(
            (r) =>
              r.listingId === listing.id &&
              r.status === 'closed' &&
              r.closeReason === 'Another buyer was accepted for this listing.'
          );
          const notifiedBuyers = new Set<string>();
          for (const prev of closedByAcceptance) {
            if (!notifiedBuyers.has(prev.buyerId)) {
              notifiedBuyers.add(prev.buyerId);
              addNotification(
                draft,
                prev.buyerId,
                'listing_reopened',
                `"${listing.title}" is available again on campus. Send a fresh request if still interested.`,
                `/listings/${listing.id}`
              );
            }
          }
        }

        const otherId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;
        addNotification(
          draft,
          otherId,
          'handover_closed',
          `${user.name} marked handover ${handover.code} as ${outcome}: "${reason}".`,
          `/handovers/${handover.id}`
        );

        return handover;
      });
      res.json({ handover: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'FORBIDDEN') res.status(403).json({ error: 'Not a participant.' });
      else if (code === 'CLOSED') res.status(409).json({ error: 'Handover is already closed.' });
      else res.status(404).json({ error: 'Handover not found.' });
    }
  });

  // ── Reviews ───────────────────────────────────────────────────────────────
  router.post('/reviews', requireVerifiedStudent, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    const handoverId = typeof req.body?.handoverId === 'string' ? req.body.handoverId : '';
    const rating = Number(req.body?.rating);
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : undefined;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
      return;
    }
    if (comment && comment.length > 500) {
      res.status(400).json({ error: 'Review comment must be 500 characters or fewer.' });
      return;
    }

    try {
      const created = await store.mutate((draft) => {
        const handover = draft.handovers.find((h) => h.id === handoverId);
        if (!handover) throw new Error('NOT_FOUND');
        if (handover.sellerId !== user.id && handover.buyerId !== user.id) throw new Error('FORBIDDEN');
        if (handover.status !== 'completed') throw new Error('NOT_COMPLETED');

        const dup = draft.reviews.some((r) => r.handoverId === handoverId && r.reviewerId === user.id);
        if (dup) throw new Error('DUPLICATE');

        // Derive counterparty strictly from handover (never trust client revieweeId)
        const revieweeId = handover.sellerId === user.id ? handover.buyerId : handover.sellerId;
        const review = {
          id: `rev-${crypto.randomUUID().slice(0, 8)}`,
          tenantId: DEFAULT_TENANT_ID,
          handoverId,
          listingId: handover.listingId,
          reviewerId: user.id,
          revieweeId,
          rating,
          comment: comment || undefined,
          hidden: false,
          createdAt: new Date().toISOString(),
        };
        draft.reviews.unshift(review);

        addNotification(
          draft,
          revieweeId,
          'review_created',
          `${user.name} left a ${rating}-star review for handover ${handover.code}.`,
          `/profile/${revieweeId}`
        );

        return review;
      });
      res.status(201).json({ review: created });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'DUPLICATE') res.status(409).json({ error: 'You have already reviewed this handover.' });
      else if (code === 'NOT_COMPLETED') res.status(409).json({ error: 'Reviews unlock only after handover completion.' });
      else if (code === 'FORBIDDEN') res.status(403).json({ error: 'Not a participant.' });
      else res.status(404).json({ error: 'Handover not found.' });
    }
  });

  // ── Student Dashboard & Notifications ─────────────────────────────────────
  router.get('/dashboard/student', requireAuth, (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    if (user.role !== 'student') {
      res.status(403).json({ error: 'Student workspace is only available to student accounts.' });
      return;
    }
    const db = store.getState();
    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const catMap = new Map(db.categories.map((c) => [c.id, c.name]));

    const myListings = db.listings
      .filter((l) => l.sellerId === user.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((l) => ({
        ...l,
        categoryName: catMap.get(l.categoryId) || 'General',
        pendingRequestsCount: db.requests.filter((r) => r.listingId === l.id && r.status === 'pending').length,
      }));

    const myRequests = db.requests
      .filter((r) => r.buyerId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => {
        const listing = db.listings.find((l) => l.id === r.listingId);
        const seller = userMap.get(r.sellerId);
        const handover = db.handovers.find((h) => h.requestId === r.id);
        return {
          ...r,
          listingTitle: listing?.title || 'Listing',
          listingImage: listing?.images[0],
          listingType: listing?.listingType,
          listingPrice: listing?.price,
          sellerName: seller?.name || 'Student',
          handoverId: handover?.id || null,
        };
      });

    const incomingRequests = db.requests
      .filter((r) => r.sellerId === user.id && r.status === 'pending')
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => {
        const listing = db.listings.find((l) => l.id === r.listingId);
        const buyer = userMap.get(r.buyerId);
        return {
          ...r,
          listingTitle: listing?.title || 'Listing',
          listingPrice: listing?.price,
          buyer: buyer ? buildPublicSellerSummary(db, buyer) : null,
        };
      });

    const myHandovers = db.handovers
      .filter((h) => h.sellerId === user.id || h.buyerId === user.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((h) => {
        const listing = db.listings.find((l) => l.id === h.listingId);
        const counterpart = userMap.get(h.sellerId === user.id ? h.buyerId : h.sellerId);
        const alreadyReviewed = db.reviews.some((r) => r.handoverId === h.id && r.reviewerId === user.id);
        return {
          ...h,
          listingTitle: listing?.title || 'Listing',
          listingImage: listing?.images[0],
          counterpartName: counterpart?.name || 'Student',
          myRole: h.sellerId === user.id ? 'seller' : 'buyer',
          alreadyReviewed,
        };
      });

    const openHandovers = myHandovers.filter((h) => h.status === 'awaiting_plan' || h.status === 'planned');
    const reviewsDue = myHandovers.filter((h) => h.status === 'completed' && !h.alreadyReviewed);
    const favoritesCount = db.favorites.filter((f) => f.userId === user.id).length;
    const notifications = db.notifications
      .filter((n) => n.userId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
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
      notifications,
    });
  });

  router.post('/notifications/:id/read', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    await store.mutate((draft) => {
      const notif = draft.notifications.find((n) => n.id === req.params.id && n.userId === user.id);
      if (notif) notif.read = true;
    });
    res.json({ ok: true });
  });

  router.post('/notifications/read-all', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.currentUser!;
    await store.mutate((draft) => {
      for (const n of draft.notifications) {
        if (n.userId === user.id) n.read = true;
      }
    });
    res.json({ ok: true });
  });

  // ── Admin Console (Strict Role Guard) ─────────────────────────────────────
  router.get('/admin/overview', requireAdmin, (_req, res) => {
    const db = store.getState();
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const pendingVerifications = db.verifications.filter((v) => v.status === 'pending');
    const pendingListings = db.listings.filter((l) => l.status === 'pending_approval');
    const openReports = db.reports.filter((r) => r.status === 'open');
    const mutuallyConfirmed = db.handovers.filter(
      (h) => h.status === 'completed' && h.completedBy === 'mutual'
    ).length;
    const forceCompleted = db.handovers.filter(
      (h) => h.status === 'completed' && h.completedBy === 'admin_force'
    ).length;

    const listingMap = new Map(db.listings.map((l) => [l.id, l]));
    const staleHandovers = db.handovers
      .filter(
        (h) =>
          (h.status === 'awaiting_plan' || h.status === 'planned') &&
          nowMs - new Date(h.createdAt).getTime() > sevenDaysMs
      )
      .map((h) => ({
        ...h,
        listingTitle: listingMap.get(h.listingId)?.title || 'Listing',
        ageDays: Math.floor((nowMs - new Date(h.createdAt).getTime()) / (24 * 60 * 60 * 1000)),
      }));

    res.json({
      stats: {
        pendingVerifications: pendingVerifications.length,
        pendingListings: pendingListings.length,
        pendingBundles: pendingListings.filter((l) => l.isBundle).length,
        openReports: openReports.length,
        mutuallyConfirmed,
        forceCompleted,
      },
      staleHandovers,
      openReports: openReports.map((r) => ({
        ...r,
        listingTitle: listingMap.get(r.listingId)?.title || 'Listing',
      })),
      recentAuditEvents: db.auditEvents.slice(0, 12),
    });
  });

  router.get('/admin/verifications', requireAdmin, (_req, res) => {
    const db = store.getState();
    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const items = db.verifications
      .filter((v) => v.status === 'pending')
      .map(({ privateImageDataUrl, ...v }) => {
        const student = userMap.get(v.userId);
        return {
          ...v,
          hasPrivateImage: Boolean(privateImageDataUrl),
          studentName: student?.name || 'Student',
          studentEmail: student?.email || '',
          isResubmission: db.verifications.some(
            (other) => other.userId === v.userId && other.status === 'rejected'
          ),
        };
      });
    res.json({ items });
  });

  // Private ID stream endpoint with Cache-Control: no-store
  router.get('/admin/verifications/:id/id-image', requireAdmin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const db = store.getState();
    const sub = db.verifications.find((v) => v.id === req.params.id && v.status === 'pending');
    if (!sub || !sub.privateImageDataUrl) {
      res.status(404).json({ error: 'Private ID evidence is unavailable or purged.' });
      return;
    }
    res.json({ imageUrl: sub.privateImageDataUrl });
  });

  router.post('/admin/verifications/:id/decide', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'rejected' ? 'rejected' : null;
    if (!decision) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }

    let reason: string | undefined;
    if (decision === 'rejected') {
      const checked = validateAdminReason(req.body?.reason);
      if (!checked) {
        res.status(400).json({ error: 'Rejection reason is mandatory (10–255 characters).' });
        return;
      }
      reason = checked;
    } else {
      const opt = validateOptionalReason(req.body?.reason);
      if (opt === null) {
        res.status(400).json({ error: 'Approval note must be 255 characters or less.' });
        return;
      }
      reason = opt;
    }

    try {
      const result = await store.mutate((draft) => {
        const sub = draft.verifications.find((v) => v.id === req.params.id);
        if (!sub) throw new Error('NOT_FOUND');
        if (sub.status !== 'pending') throw new Error('ALREADY_DECIDED');

        const student = draft.users.find((u) => u.id === sub.userId);
        if (!student) throw new Error('NOT_FOUND');

        const now = new Date().toISOString();
        sub.status = decision;
        sub.decidedBy = admin.id;
        sub.decidedAt = now;
        if (decision === 'rejected') sub.rejectionReason = reason;
        else sub.adminNote = reason;
        // Purge private ID image after decision per FR-VER-04
        delete sub.privateImageDataUrl;

        student.verificationStatus = decision === 'approved' ? 'verified' : 'rejected';

        addNotification(
          draft,
          student.id,
          decision === 'approved' ? 'verification_approved' : 'verification_rejected',
          decision === 'approved'
            ? 'Your MET student ID verification was approved! You can now create listings and request items.'
            : `Your verification submission was rejected: ${reason}`,
          decision === 'approved' ? '/dashboard' : '/verification'
        );

        const audit = addAudit(
          draft,
          admin,
          decision === 'approved' ? 'VERIFICATION_APPROVED' : 'VERIFICATION_REJECTED',
          'verification',
          sub.id,
          `${student.name} verification ${decision}. Private ID purged.`,
          reason
        );

        return { status: sub.status, audit };
      });
      res.json(result);
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_DECIDED') {
        res.status(409).json({ error: 'This verification submission is no longer pending.' });
        return;
      }
      res.status(404).json({ error: 'Verification submission not found.' });
    }
  });

  router.get('/admin/listings', requireAdmin, (req, res) => {
    const db = store.getState();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'pending_approval';
    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const catMap = new Map(db.categories.map((c) => [c.id, c.name]));

    const items = db.listings
      .filter((l) => (statusFilter === 'all' ? true : l.status === statusFilter))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((l) => ({
        ...l,
        categoryName: catMap.get(l.categoryId) || 'General',
        sellerName: userMap.get(l.sellerId)?.name || 'Student',
        sellerVerified: userMap.get(l.sellerId)?.verificationStatus === 'verified',
      }));
    res.json({ items });
  });

  router.post('/admin/listings/:id/moderate', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const action = req.body?.action;
    if (action !== 'approve' && action !== 'reject' && action !== 'remove') {
      res.status(400).json({ error: 'Invalid moderation action.' });
      return;
    }

    let reason: string | undefined;
    if (action === 'reject' || action === 'remove') {
      const checked = validateAdminReason(req.body?.reason);
      if (!checked) {
        res.status(400).json({ error: 'Moderation reason is required (10–255 characters).' });
        return;
      }
      reason = checked;
    }

    try {
      const result = await store.mutate((draft) => {
        const listing = draft.listings.find((l) => l.id === req.params.id);
        if (!listing) throw new Error('NOT_FOUND');

        const now = new Date().toISOString();
        const prevStatus = listing.status;

        if (action === 'approve') {
          if (listing.status !== 'pending_approval') throw new Error('NOT_PENDING');
          listing.status = 'approved';
          listing.moderationReason = undefined;
          listing.moderatedBy = admin.id;
          listing.moderatedAt = now;
          listing.updatedAt = now;
          addNotification(
            draft,
            listing.sellerId,
            'listing_approved',
            `Your listing "${listing.title}" was approved by campus moderation.`,
            `/listings/${listing.id}`
          );
          addAudit(
            draft,
            admin,
            'LISTING_APPROVED',
            'listing',
            listing.id,
            `"${listing.title}" moved ${prevStatus} → approved.`
          );
        } else if (action === 'reject') {
          if (listing.status !== 'pending_approval') throw new Error('NOT_PENDING');
          listing.status = 'rejected';
          listing.moderationReason = reason;
          listing.moderatedBy = admin.id;
          listing.moderatedAt = now;
          listing.updatedAt = now;
          addNotification(
            draft,
            listing.sellerId,
            'listing_rejected',
            `Your listing "${listing.title}" was rejected: ${reason}`,
            `/edit-listing/${listing.id}`
          );
          addAudit(
            draft,
            admin,
            'LISTING_REJECTED',
            'listing',
            listing.id,
            `"${listing.title}" rejected.`,
            reason
          );
        } else {
          if (listing.status === 'removed' || listing.status === 'completed') throw new Error('INVALID_STATE');
          listing.status = 'removed';
          listing.moderationReason = reason;
          listing.moderatedBy = admin.id;
          listing.moderatedAt = now;
          listing.updatedAt = now;
          closeOpenHandoverForRemoval(draft, listing, reason!, admin.name);
          // Resolve any open reports on this listing
          for (const rep of draft.reports) {
            if (rep.listingId === listing.id && rep.status === 'open') {
              rep.status = 'action_taken';
              rep.resolutionNote = reason;
              rep.resolvedBy = admin.id;
              rep.resolvedAt = now;
            }
          }
          addNotification(
            draft,
            listing.sellerId,
            'listing_removed',
            `Your listing "${listing.title}" was removed by moderation: ${reason}`,
            '/dashboard'
          );
          addAudit(
            draft,
            admin,
            'LISTING_REMOVED',
            'listing',
            listing.id,
            `"${listing.title}" removed from marketplace.`,
            reason
          );
        }

        return listing;
      });
      res.json({ listing: result });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'NOT_PENDING') res.status(409).json({ error: 'Listing is no longer pending approval.' });
      else if (code === 'INVALID_STATE') res.status(409).json({ error: 'Listing cannot be removed in its current state.' });
      else res.status(404).json({ error: 'Listing not found.' });
    }
  });

  router.get('/admin/students', requireAdmin, (req, res) => {
    const db = store.getState();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const verStatus = typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : 'all';
    const accStatus = typeof req.query.accountStatus === 'string' ? req.query.accountStatus : 'all';

    const students = db.users
      .filter((u) => u.role === 'student')
      .filter((u) => {
        if (q) {
          const hay = `${u.name} ${u.email} ${u.enrolmentNumber || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (verStatus !== 'all' && u.verificationStatus !== verStatus) return false;
        if (accStatus !== 'all' && u.accountStatus !== accStatus) return false;
        return true;
      })
      .map(sanitizeSelfUser);

    res.json({ items: students });
  });

  router.post('/admin/students/:id/status', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const action = req.body?.action === 'block' ? 'block' : req.body?.action === 'unblock' ? 'unblock' : null;
    if (!action) {
      res.status(400).json({ error: 'Invalid student account action.' });
      return;
    }
    const reason = validateAdminReason(req.body?.reason);
    if (!reason) {
      res.status(400).json({ error: 'Reason is mandatory (10–255 characters).' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const student = draft.users.find((u) => u.id === req.params.id);
        if (!student) throw new Error('NOT_FOUND');
        if (student.role === 'admin' || student.id === admin.id) throw new Error('CANNOT_BLOCK_ADMIN');

        const now = new Date().toISOString();
        if (action === 'block') {
          student.accountStatus = 'blocked';
          student.blockedReason = reason;
          student.blockedAt = now;
          // Invalidate active sessions
          draft.sessions = draft.sessions.filter((s) => s.userId !== student.id);

          // Seller cascade: remove active/pending listings and close open handovers/requests
          for (const listing of draft.listings) {
            if (
              listing.sellerId === student.id &&
              (listing.status === 'approved' || listing.status === 'pending_approval' || listing.status === 'reserved')
            ) {
              listing.status = 'removed';
              listing.moderationReason = `Seller blocked: ${reason}`;
              listing.moderatedBy = admin.id;
              listing.moderatedAt = now;
              listing.updatedAt = now;
              closeOpenHandoverForRemoval(draft, listing, `Seller account blocked: ${reason}`, admin.name);
            }
          }

          // Buyer cascade: cancel pending requests and open handovers where student is buyer
          for (const r of draft.requests) {
            if (r.buyerId === student.id && r.status === 'pending') {
              r.status = 'cancelled';
              r.closeReason = 'Buyer account blocked';
              r.updatedAt = now;
            }
          }
          for (const h of draft.handovers) {
            if (h.buyerId === student.id && (h.status === 'awaiting_plan' || h.status === 'planned')) {
              h.status = 'cancelled';
              h.closeReason = `Buyer account blocked: ${reason}`;
              h.closedBy = admin.name;
              h.updatedAt = now;
              const reqRec = draft.requests.find((r) => r.id === h.requestId);
              if (reqRec) {
                reqRec.status = 'cancelled';
                reqRec.closeReason = h.closeReason;
                reqRec.updatedAt = now;
              }
              const l = draft.listings.find((item) => item.id === h.listingId);
              if (l && l.status === 'reserved') {
                l.status = 'approved';
                l.updatedAt = now;
                addNotification(
                  draft,
                  l.sellerId,
                  'handover_cancelled',
                  `Handover ${h.code} was cancelled and "${l.title}" reopened to Approved.`,
                  `/listings/${l.id}`
                );
              }
            }
          }

          addAudit(
            draft,
            admin,
            'STUDENT_BLOCKED',
            'user',
            student.id,
            `Blocked ${student.name} and executed seller/buyer cascade.`,
            reason
          );
        } else {
          student.accountStatus = 'active';
          student.blockedReason = undefined;
          student.blockedAt = undefined;
          addAudit(
            draft,
            admin,
            'STUDENT_UNBLOCKED',
            'user',
            student.id,
            `Unblocked ${student.name} (removed listings and cancelled requests remain closed).`,
            reason
          );
        }
        return sanitizeSelfUser(student);
      });
      res.json({ student: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'CANNOT_BLOCK_ADMIN') {
        res.status(403).json({ error: 'Cannot block administrator accounts.' });
        return;
      }
      res.status(404).json({ error: 'Student not found.' });
    }
  });

  router.get('/admin/handovers', requireAdmin, (_req, res) => {
    const db = store.getState();
    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const listingMap = new Map(db.listings.map((l) => [l.id, l]));
    const nowMs = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    const handovers = db.handovers
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((h) => ({
        ...h,
        listingTitle: listingMap.get(h.listingId)?.title || 'Listing',
        sellerName: userMap.get(h.sellerId)?.name || 'Seller',
        buyerName: userMap.get(h.buyerId)?.name || 'Buyer',
        isStale:
          (h.status === 'awaiting_plan' || h.status === 'planned') &&
          nowMs - new Date(h.createdAt).getTime() > sevenDaysMs,
        ageDays: Math.floor((nowMs - new Date(h.createdAt).getTime()) / (24 * 60 * 60 * 1000)),
      }));

    res.json({ items: handovers });
  });

  router.post('/admin/handovers/:id/force', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const action =
      req.body?.action === 'force_complete'
        ? 'force_complete'
        : req.body?.action === 'force_cancel'
        ? 'force_cancel'
        : null;
    if (!action) {
      res.status(400).json({ error: 'Invalid force action.' });
      return;
    }
    const note = validateAdminReason(req.body?.note);
    if (!note) {
      res.status(400).json({ error: 'Mandatory audit note required (10–255 characters).' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const h = draft.handovers.find((item) => item.id === req.params.id);
        if (!h) throw new Error('NOT_FOUND');
        if (h.status !== 'awaiting_plan' && h.status !== 'planned') throw new Error('ALREADY_CLOSED');

        const now = new Date().toISOString();
        const reqRec = draft.requests.find((r) => r.id === h.requestId);
        const listing = draft.listings.find((l) => l.id === h.listingId);

        if (action === 'force_complete') {
          h.status = 'completed';
          h.completedAt = now;
          h.completedBy = 'admin_force';
          h.adminForceNote = note;
          h.updatedAt = now;
          if (reqRec) {
            reqRec.status = 'completed';
            reqRec.updatedAt = now;
          }
          if (listing) {
            listing.status = 'completed';
            listing.updatedAt = now;
          }
          addNotification(
            draft,
            h.sellerId,
            'handover_force_completed',
            `Admin force-completed handover ${h.code}: ${note}`,
            `/handovers/${h.id}`
          );
          addNotification(
            draft,
            h.buyerId,
            'handover_force_completed',
            `Admin force-completed handover ${h.code}: ${note}`,
            `/handovers/${h.id}`
          );
          addAudit(
            draft,
            admin,
            'HANDOVER_FORCE_COMPLETED',
            'handover',
            h.code,
            `Force-completed handover ${h.code}.`,
            note
          );
        } else {
          h.status = 'cancelled';
          h.closeReason = note;
          h.closedBy = admin.name;
          h.adminForceNote = note;
          h.updatedAt = now;
          if (reqRec) {
            reqRec.status = 'cancelled';
            reqRec.closeReason = note;
            reqRec.updatedAt = now;
          }
          if (listing && listing.status === 'reserved') {
            listing.status = 'approved';
            listing.updatedAt = now;
          }
          addNotification(
            draft,
            h.sellerId,
            'handover_force_cancelled',
            `Admin force-cancelled handover ${h.code}: ${note}`,
            `/handovers/${h.id}`
          );
          addNotification(
            draft,
            h.buyerId,
            'handover_force_cancelled',
            `Admin force-cancelled handover ${h.code}: ${note}`,
            `/handovers/${h.id}`
          );
          addAudit(
            draft,
            admin,
            'HANDOVER_FORCE_CANCELLED',
            'handover',
            h.code,
            `Force-cancelled handover ${h.code} and reopened listing.`,
            note
          );
        }
        return h;
      });
      res.json({ handover: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_CLOSED') {
        res.status(409).json({ error: 'Only open handovers can be force-actioned.' });
        return;
      }
      res.status(404).json({ error: 'Handover not found.' });
    }
  });

  router.get('/admin/reports', requireAdmin, (_req, res) => {
    const db = store.getState();
    const listingMap = new Map(db.listings.map((l) => [l.id, l]));
    const userMap = new Map(db.users.map((u) => [u.id, u]));

    const items = db.reports
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => ({
        ...r,
        listingTitle: listingMap.get(r.listingId)?.title || 'Listing',
        listingStatus: listingMap.get(r.listingId)?.status || 'unknown',
        reporterName: userMap.get(r.reporterId)?.name || 'Student',
      }));
    res.json({ items });
  });

  router.post('/admin/reports/:id/resolve', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const action =
      req.body?.action === 'dismiss'
        ? 'dismiss'
        : req.body?.action === 'remove_listing'
        ? 'remove_listing'
        : null;
    if (!action) {
      res.status(400).json({ error: 'Invalid report resolution action.' });
      return;
    }
    const note = validateAdminReason(req.body?.note);
    if (!note) {
      res.status(400).json({ error: 'Resolution note is mandatory (10–255 characters).' });
      return;
    }

    try {
      const updated = await store.mutate((draft) => {
        const rep = draft.reports.find((r) => r.id === req.params.id);
        if (!rep) throw new Error('NOT_FOUND');
        if (rep.status !== 'open') throw new Error('ALREADY_RESOLVED');

        const now = new Date().toISOString();
        const listing = draft.listings.find((l) => l.id === rep.listingId);

        if (action === 'remove_listing' && listing && listing.status !== 'removed' && listing.status !== 'completed') {
          listing.status = 'removed';
          listing.moderationReason = note;
          listing.moderatedBy = admin.id;
          listing.moderatedAt = now;
          listing.updatedAt = now;
          closeOpenHandoverForRemoval(draft, listing, note, admin.name);
          addNotification(
            draft,
            listing.sellerId,
            'listing_removed',
            `Your listing "${listing.title}" was removed after report review: ${note}`,
            '/dashboard'
          );
        }

        // Update all open reports on that listing consistently
        for (const other of draft.reports) {
          if (other.listingId === rep.listingId && other.status === 'open') {
            other.status = action === 'dismiss' ? 'dismissed' : 'action_taken';
            other.resolutionNote = note;
            other.resolvedBy = admin.id;
            other.resolvedAt = now;
          }
        }

        addAudit(
          draft,
          admin,
          action === 'dismiss' ? 'REPORT_DISMISSED' : 'REPORT_LISTING_REMOVED',
          'report',
          rep.code,
          action === 'dismiss'
            ? `Dismissed report ${rep.code} on "${listing?.title || rep.listingId}".`
            : `Removed listing "${listing?.title || rep.listingId}" via report ${rep.code}.`,
          note
        );

        return rep;
      });
      res.json({ report: updated });
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_RESOLVED') {
        res.status(409).json({ error: 'This report has already been resolved.' });
        return;
      }
      res.status(404).json({ error: 'Report not found.' });
    }
  });

  router.get('/admin/reviews', requireAdmin, (_req, res) => {
    const db = store.getState();
    const userMap = new Map(db.users.map((u) => [u.id, u]));
    const listingMap = new Map(db.listings.map((l) => [l.id, l]));

    const items = db.reviews
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((r) => ({
        ...r,
        reviewerName: userMap.get(r.reviewerId)?.name || 'Student',
        revieweeName: userMap.get(r.revieweeId)?.name || 'Student',
        listingTitle: listingMap.get(r.listingId)?.title || 'Listing',
      }));
    res.json({ items });
  });

  router.post('/admin/reviews/:id/visibility', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const hidden = req.body?.hidden === true;
    let reason: string | undefined;
    if (hidden) {
      const checked = validateAdminReason(req.body?.reason);
      if (!checked) {
        res.status(400).json({ error: 'A 10–255 character reason is required when hiding a review.' });
        return;
      }
      reason = checked;
    }

    const updated = await store.mutate((draft) => {
      const rev = draft.reviews.find((r) => r.id === req.params.id);
      if (!rev) return null;
      rev.hidden = hidden;
      rev.hideReason = hidden ? reason : undefined;
      rev.moderatedBy = admin.id;
      addAudit(
        draft,
        admin,
        hidden ? 'REVIEW_HIDDEN' : 'REVIEW_UNHIDDEN',
        'review',
        rev.id,
        `${hidden ? 'Hid' : 'Restored'} review on handover ${rev.handoverId}.`,
        reason
      );
      return rev;
    });

    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ review: updated });
  });

  router.get('/admin/categories', requireAdmin, (_req, res) => {
    const db = store.getState();
    res.json({ items: db.categories });
  });

  router.post('/admin/categories', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    const name = validateName(req.body?.name);
    if (!name) {
      res.status(400).json({ error: 'Category name must be 2–100 characters.' });
      return;
    }
    try {
      const created = await store.mutate((draft) => {
        const dup = draft.categories.some((c) => c.name.toLowerCase() === name.toLowerCase());
        if (dup) throw new Error('DUPLICATE');
        const cat = {
          id: `cat-${crypto.randomUUID().slice(0, 6)}`,
          tenantId: DEFAULT_TENANT_ID,
          name,
          active: true,
          createdAt: new Date().toISOString(),
        };
        draft.categories.push(cat);
        addAudit(draft, admin, 'CATEGORY_CREATED', 'category', cat.id, `Added category "${cat.name}".`);
        return cat;
      });
      res.status(201).json({ category: created });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE') {
        res.status(409).json({ error: 'A category with that name already exists.' });
        return;
      }
      res.status(500).json({ error: 'Unable to create category.' });
    }
  });

  router.patch('/admin/categories/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const admin = req.currentUser!;
    try {
      const updated = await store.mutate((draft) => {
        const cat = draft.categories.find((c) => c.id === req.params.id);
        if (!cat) throw new Error('NOT_FOUND');
        if (req.body?.name !== undefined) {
          const name = validateName(req.body.name);
          if (!name) throw new Error('INVALID_NAME');
          const dup = draft.categories.some(
            (c) => c.id !== cat.id && c.name.toLowerCase() === name.toLowerCase()
          );
          if (dup) throw new Error('DUPLICATE');
          cat.name = name;
        }
        if (typeof req.body?.active === 'boolean') {
          cat.active = req.body.active;
        }
        addAudit(
          draft,
          admin,
          'CATEGORY_UPDATED',
          'category',
          cat.id,
          `Category "${cat.name}" is now ${cat.active ? 'active' : 'inactive'}.`
        );
        return cat;
      });
      res.json({ category: updated });
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'DUPLICATE') res.status(409).json({ error: 'Category name already exists.' });
      else if (code === 'INVALID_NAME') res.status(400).json({ error: 'Invalid category name.' });
      else res.status(404).json({ error: 'Category not found.' });
    }
  });

  return router;
}
