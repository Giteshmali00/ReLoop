import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.ts';
import { SessionModel, UserModel } from '../models/index.ts';
import type { User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { asyncHandler } from '../utils/asyncHandler.ts';
import type { AppRequest } from './requestContext.ts';

export const SESSION_COOKIE = 'reloop_sid';
export const CSRF_COOKIE = 'reloop_csrf';

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const rawVal = part.slice(idx + 1).trim();
      try {
        result[k] = decodeURIComponent(rawVal);
      } catch {
        result[k] = rawVal;
      }
    }
  }
  return result;
}

export function setSessionCookies(res: Response, sid: string, csrfToken: string): void {
  const maxAge = Math.floor(env.sessionTtlMs / 1000);
  const secureAttr = env.isProduction ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secureAttr}`,
    `${CSRF_COOKIE}=${encodeURIComponent(csrfToken)}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secureAttr}`,
  ]);
}

export function clearSessionCookies(res: Response): void {
  const secureAttr = env.isProduction ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`,
    `${CSRF_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${secureAttr}`,
  ]);
}

function toDomainUser(doc: {
  id: string;
  tenantId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: User['role'];
  accountStatus: User['accountStatus'];
  blockedReason?: string;
  blockedAt?: Date;
  verificationStatus: User['verificationStatus'];
  college: string;
  phone?: string;
  avatarUrl?: string;
  enrolmentNumber?: string;
  course?: string;
  yearOfStudy?: number;
  graduationYear?: number;
  showCoursePublicly: boolean;
  createdAt: Date;
}): User {
  return {
    id: doc.id,
    tenantId: doc.tenantId,
    name: doc.name,
    email: doc.email,
    passwordHash: doc.passwordHash,
    role: doc.role,
    accountStatus: doc.accountStatus,
    blockedReason: doc.blockedReason,
    blockedAt: doc.blockedAt ? doc.blockedAt.toISOString() : undefined,
    verificationStatus: doc.verificationStatus,
    college: doc.college,
    phone: doc.phone,
    avatarUrl: doc.avatarUrl,
    enrolmentNumber: doc.enrolmentNumber,
    course: doc.course,
    yearOfStudy: doc.yearOfStudy,
    graduationYear: doc.graduationYear,
    showCoursePublicly: doc.showCoursePublicly,
    createdAt: doc.createdAt.toISOString(),
  };
}

export const attachSession = asyncHandler(
  async (req: AppRequest, res: Response, next: NextFunction) => {
    const cookies = parseCookies(req);
    const sid = cookies[SESSION_COOKIE];
    const tenantId = req.tenantContext?.tenantId;
    if (!sid || !tenantId) {
      next();
      return;
    }

    const session = await SessionModel.findOne({ sid, tenantId }).lean();
    if (!session || session.expiresAt.getTime() < Date.now()) {
      if (session) {
        await SessionModel.deleteOne({ sid, tenantId });
      }
      clearSessionCookies(res);
      next();
      return;
    }

    // Reload live user state on every authenticated request so blocks & verification updates apply immediately
    const userDoc = await UserModel.findOne({ id: session.userId, tenantId }).lean();
    if (!userDoc || userDoc.accountStatus === 'blocked') {
      await SessionModel.deleteOne({ sid, tenantId });
      clearSessionCookies(res);
      next();
      return;
    }

    req.currentUser = toDomainUser(userDoc);
    req.currentSessionSid = sid;
    req.currentCsrfToken = session.csrfToken;
    next();
  }
);

export function requireAuth(req: AppRequest, _res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    throw AppError.unauthorized('Authentication required. Please sign in to continue.');
  }
  next();
}

export function requireStudent(req: AppRequest, _res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    throw AppError.unauthorized('Authentication required. Please sign in to continue.');
  }
  if (req.currentUser.role !== 'student') {
    throw AppError.forbidden('Administrators cannot perform student actions.', 'FORBIDDEN');
  }
  next();
}

export function requireVerifiedStudent(req: AppRequest, _res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    throw AppError.unauthorized('Authentication required. Please sign in to continue.');
  }
  if (req.currentUser.role !== 'student') {
    throw AppError.forbidden('Administrators cannot perform student trading actions.', 'FORBIDDEN');
  }
  if (req.currentUser.verificationStatus !== 'verified') {
    throw AppError.forbidden(
      'Student verification is required before listing or requesting items.',
      'VERIFICATION_REQUIRED',
      { verificationStatus: req.currentUser.verificationStatus }
    );
  }
  next();
}

export function requireAdmin(req: AppRequest, _res: Response, next: NextFunction): void {
  if (!req.currentUser) {
    throw AppError.unauthorized('Administrator sign-in required.');
  }
  if (req.currentUser.role !== 'admin') {
    throw AppError.forbidden('Administrator permission required.', 'FORBIDDEN');
  }
  next();
}
