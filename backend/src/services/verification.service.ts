import { runInTransaction } from '../config/database.ts';
import { storageAdapter } from '../integrations/storage.ts';
import { UserModel, VerificationModel } from '../models/index.ts';
import { sanitizeSelfUser, serializeVerificationSafe } from '../repositories/helpers.ts';
import type { TenantContext, User } from '../types.ts';
import { AppError } from '../utils/appError.ts';
import { newId } from '../utils/crypto.ts';
import { inspectAndReencodeDataUrl, isAllowedExternalPilotImageUrl } from '../utils/imageProcessor.ts';
import {
  validateCourse,
  validateEnrolment,
  validateGraduationYear,
  validateYearOfStudy,
} from '../validators/schemas.ts';

const MAX_ID_IMAGE_BYTES = 3 * 1024 * 1024;

export const verificationService = {
  async getStatus(ctx: TenantContext, user: User) {
    const docs = await VerificationModel.find({ tenantId: ctx.tenantId, userId: user.id })
      .sort({ submittedAt: -1 })
      .lean();
    return {
      verificationStatus: user.verificationStatus,
      submissions: docs.map(serializeVerificationSafe),
    };
  },

  async submit(
    ctx: TenantContext,
    user: User,
    payload: {
      enrolmentNumber?: unknown;
      course?: unknown;
      yearOfStudy?: unknown;
      graduationYear?: unknown;
      consentAccepted?: unknown;
      idImage?: unknown;
    }
  ) {
    if (user.role !== 'student') {
      throw AppError.forbidden('Only students can submit verification.');
    }
    if (user.verificationStatus === 'pending') {
      throw AppError.conflict(
        'You already have a verification submission awaiting review.',
        'ALREADY_PENDING'
      );
    }
    if (user.verificationStatus === 'verified') {
      throw AppError.conflict('Your student account is already verified.', 'ALREADY_VERIFIED');
    }

    const enrolmentNumber = validateEnrolment(payload.enrolmentNumber);
    const course = validateCourse(payload.course);
    const yearOfStudy = validateYearOfStudy(payload.yearOfStudy);
    const graduationYear = validateGraduationYear(payload.graduationYear);
    const consentAccepted = payload.consentAccepted === true;
    const rawIdImage = typeof payload.idImage === 'string' ? payload.idImage : '';

    if (!enrolmentNumber) {
      throw AppError.badRequest(
        'Enrolment number must be 4–40 characters (letters, digits, hyphen, slash).'
      );
    }
    if (!course) {
      throw AppError.badRequest('Course / programme must be 2–100 characters.');
    }
    if (!yearOfStudy) {
      throw AppError.badRequest('Year of study must be between 1 and 6.');
    }
    if (!graduationYear) {
      throw AppError.badRequest('Expected graduation year must be between 2026 and 2032.');
    }
    if (!consentAccepted) {
      throw AppError.badRequest('You must accept the student verification consent statement.');
    }

    let privateImageKey: string | undefined;
    let privateImageMime: string | undefined;

    if (rawIdImage.startsWith('data:image/')) {
      const processed = await inspectAndReencodeDataUrl(
        rawIdImage,
        MAX_ID_IMAGE_BYTES,
        'ID card image'
      );
      const stored = await storageAdapter.putObject(
        'private',
        ctx.tenantId,
        processed.extension,
        processed.buffer
      );
      privateImageKey = stored.key;
      privateImageMime = processed.mimeType;
    } else if (isAllowedExternalPilotImageUrl(rawIdImage)) {
      // Sample pilot image URL support
      privateImageKey = `pilot-url:${rawIdImage}`;
      privateImageMime = 'image/jpeg';
    } else {
      throw AppError.badRequest('Please upload a valid JPEG, PNG, or WebP ID card image (max 3 MB).');
    }

    try {
      return await runInTransaction(async (session) => {
        const targetUser = await UserModel.findOneAndUpdate(
          {
            tenantId: ctx.tenantId,
            id: user.id,
            verificationStatus: { $in: ['not_submitted', 'rejected'] },
          },
          {
            $set: {
              verificationStatus: 'pending',
              enrolmentNumber,
              course,
              yearOfStudy,
              graduationYear,
            },
          },
          { returnDocument: 'after', session }
        ).lean();

        if (!targetUser) {
          throw AppError.conflict(
            'A pending verification submission already exists or account is already verified.',
            'ALREADY_PENDING'
          );
        }

        const subId = newId('ver', 4);
        const [submission] = await VerificationModel.create(
          [
            {
              id: subId,
              tenantId: ctx.tenantId,
              userId: user.id,
              enrolmentNumber,
              course,
              yearOfStudy,
              graduationYear,
              consentAccepted: true,
              privateImageKey,
              privateImageMime,
              status: 'pending',
              submittedAt: new Date(),
            },
          ],
          { session }
        );

        return {
          user: sanitizeSelfUser(targetUser),
          submission: serializeVerificationSafe(submission.toObject()),
        };
      });
    } catch (err) {
      // Clean up private uploaded file if transaction aborted (no orphaned ID files)
      if (privateImageKey && !privateImageKey.startsWith('pilot-url:')) {
        await storageAdapter.deleteObject('private', privateImageKey).catch(() => undefined);
      }
      throw err;
    }
  },
};
