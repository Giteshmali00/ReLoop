import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { NotificationModel, SessionModel, UserModel } from '../models/index.ts';
import { sanitizeSelfUser } from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { generateOpaqueToken, hashPassword, newId, verifyPassword } from '../utils/crypto.ts';
import {
  isSafeInternalRoute,
  normalizePhone,
  validateEmail,
  validateGraduationYear,
  validateName,
  validatePassword,
} from '../validators/schemas.ts';

// Sliding window login throttle per IP + email
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkLoginThrottle(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt < now) return true;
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

export function resetLoginThrottleForTests(): void {
  loginAttempts.clear();
}

async function createSessionForUser(tenantId: string, userId: string) {
  const sid = generateOpaqueToken(24);
  const csrfToken = generateOpaqueToken(16);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + env.sessionTtlMs);
  await SessionModel.create({
    sid,
    tenantId,
    userId,
    csrfToken,
    createdAt: now,
    expiresAt,
  });
  return { sid, csrfToken };
}

export const authService = {
  async getMe(ctx: TenantContext, user?: User, csrfToken?: string) {
    if (!user) {
      return { user: null, unreadNotifications: 0, csrfToken: null };
    }
    const unreadNotifications =
      user.role === 'student'
        ? await NotificationModel.countDocuments({
            tenantId: ctx.tenantId,
            userId: user.id,
            read: false,
          })
        : 0;
    return {
      user: sanitizeSelfUser(user),
      unreadNotifications,
      csrfToken: csrfToken || null,
    };
  },

  async login(
    ctx: TenantContext,
    ip: string,
    payload: { email?: string; password?: string; next?: string },
    previousSid?: string
  ) {
    const email = validateEmail(payload.email);
    const password = typeof payload.password === 'string' ? payload.password : '';
    const throttleKey = `${ctx.tenantId}:${ip}:${email || 'unknown'}`;

    if (!checkLoginThrottle(throttleKey)) {
      logger.warn('auth.login_throttled', { tenantId: ctx.tenantId, requestId: ctx.requestId });
      throw AppError.tooManyRequests(
        'Too many failed sign-in attempts. Please wait a few minutes and try again.'
      );
    }

    if (!email || !password) {
      recordFailedLogin(throttleKey);
      throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const userDoc = await UserModel.findOne({ tenantId: ctx.tenantId, email }).lean();
    if (!userDoc || !verifyPassword(password, userDoc.passwordHash)) {
      recordFailedLogin(throttleKey);
      throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (userDoc.accountStatus === 'blocked') {
      throw AppError.forbidden(
        `Your account has been blocked by campus administration. Reason: ${userDoc.blockedReason || 'Policy violation'}`,
        'ACCOUNT_BLOCKED'
      );
    }

    clearLoginAttempts(throttleKey);

    // Rotate any existing session
    if (previousSid) {
      await SessionModel.deleteOne({ tenantId: ctx.tenantId, sid: previousSid });
    }

    const { sid, csrfToken } = await createSessionForUser(ctx.tenantId, userDoc.id);
    const nextPath = isSafeInternalRoute(payload.next);

    return {
      user: sanitizeSelfUser(userDoc),
      next: nextPath,
      sid,
      csrfToken,
    };
  },

  async demoLogin(ctx: TenantContext, userId: string, previousSid?: string) {
    if (!env.enableDemoAuth) {
      throw AppError.forbidden('Demo sign-in is disabled in this environment.', 'DEMO_DISABLED');
    }

    const userDoc = await UserModel.findOne({ tenantId: ctx.tenantId, id: userId }).lean();
    if (!userDoc) {
      throw AppError.notFound('Demo persona not found.');
    }
    if (userDoc.accountStatus === 'blocked') {
      throw AppError.forbidden('This account is currently blocked.', 'ACCOUNT_BLOCKED');
    }

    if (previousSid) {
      await SessionModel.deleteOne({ tenantId: ctx.tenantId, sid: previousSid });
    }

    const { sid, csrfToken } = await createSessionForUser(ctx.tenantId, userDoc.id);
    return {
      user: sanitizeSelfUser(userDoc),
      sid,
      csrfToken,
    };
  },

  async register(
    ctx: TenantContext,
    payload: { name?: unknown; email?: unknown; password?: unknown; phone?: unknown }
  ) {
    const name = validateName(payload.name);
    const email = validateEmail(payload.email);
    const password = validatePassword(payload.password, email || undefined);
    const phoneCheck = normalizePhone(payload.phone);

    if (!name) {
      throw AppError.badRequest('Full name must be 2–100 characters.');
    }
    if (!email) {
      throw AppError.badRequest('Please enter a valid email address (up to 190 characters).');
    }
    if (!password) {
      throw AppError.badRequest(
        'Password must be 8–72 characters, include at least one letter and one digit, and differ from your email.'
      );
    }
    if (!phoneCheck.valid) {
      throw AppError.badRequest(
        'Phone number must be a valid 10-digit Indian mobile number starting with 6–9.'
      );
    }

    const existing = await UserModel.exists({ tenantId: ctx.tenantId, email });
    if (existing) {
      throw AppError.conflict('An account with this email address already exists.', 'DUPLICATE_EMAIL');
    }

    const userDoc = await UserModel.create({
      id: newId('usr', 4),
      tenantId: ctx.tenantId,
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'student',
      accountStatus: 'active',
      verificationStatus: 'not_submitted',
      college: ctx.collegeName,
      phone: phoneCheck.value,
      showCoursePublicly: true,
      createdAt: new Date(),
    });

    const { sid, csrfToken } = await createSessionForUser(ctx.tenantId, userDoc.id);
    return {
      user: sanitizeSelfUser(userDoc.toObject()),
      sid,
      csrfToken,
    };
  },

  async logout(ctx: TenantContext, sid?: string) {
    if (sid) {
      await SessionModel.deleteOne({ tenantId: ctx.tenantId, sid });
    }
    return { ok: true };
  },

  async updateProfile(
    ctx: TenantContext,
    user: User,
    payload: {
      name?: unknown;
      phone?: unknown;
      graduationYear?: unknown;
      showCoursePublicly?: unknown;
    }
  ) {
    const name = payload.name !== undefined ? validateName(payload.name) : user.name;
    if (!name) {
      throw AppError.badRequest('Display name must be 2–100 characters.');
    }

    const phoneCheck =
      payload.phone !== undefined ? normalizePhone(payload.phone) : { valid: true, value: user.phone };
    if (!phoneCheck.valid) {
      throw AppError.badRequest('Phone number must be a valid 10-digit Indian mobile number (6–9).');
    }

    let graduationYear = user.graduationYear;
    if (payload.graduationYear !== undefined && payload.graduationYear !== '') {
      const parsedGrad = validateGraduationYear(payload.graduationYear);
      if (!parsedGrad) {
        throw AppError.badRequest('Graduation year must be between 2026 and 2032.');
      }
      graduationYear = parsedGrad;
    }

    const updateFields: Record<string, unknown> = {
      name,
      phone: phoneCheck.value,
    };
    if (typeof payload.showCoursePublicly === 'boolean') {
      updateFields.showCoursePublicly = payload.showCoursePublicly;
    }
    // Enrolment & course identity fields cannot be modified here; only student graduationYear is editable
    if (user.role === 'student' && graduationYear !== undefined) {
      updateFields.graduationYear = graduationYear;
    }

    const updated = await UserModel.findOneAndUpdate(
      { tenantId: ctx.tenantId, id: user.id },
      { $set: updateFields },
      { returnDocument: 'after' }
    ).lean();

    if (!updated) {
      throw AppError.notFound('User not found.');
    }
    return { user: sanitizeSelfUser(updated) };
  },

  async changePassword(
    ctx: TenantContext,
    user: User,
    currentSid: string | undefined,
    payload: { currentPassword?: unknown; newPassword?: unknown }
  ) {
    const currentPassword =
      typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
    const newPassword = validatePassword(payload.newPassword, user.email);

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      throw AppError.badRequest('Current password is incorrect.');
    }
    if (!newPassword) {
      throw AppError.badRequest(
        'New password must be 8–72 characters, contain a letter and a digit, and differ from your email.'
      );
    }

    await UserModel.updateOne(
      { tenantId: ctx.tenantId, id: user.id },
      { $set: { passwordHash: hashPassword(newPassword) } }
    );

    // Rotate session and invalidate any other active sessions for this user
    await SessionModel.deleteMany({ tenantId: ctx.tenantId, userId: user.id });
    if (currentSid) {
      const { sid, csrfToken } = await createSessionForUser(ctx.tenantId, user.id);
      return { ok: true, sid, csrfToken };
    }
    return { ok: true };
  },
};
