import { z } from 'zod';
import {
  isAllowedExternalPilotImageUrl,
  isLocalPublicMediaUrl,
} from '../utils/imageProcessor.ts';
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
  validateName,
  validateOptionalReason,
  validatePassword,
  validateYearOfStudy,
} from '../validation.ts';

export {
  isSafeInternalRoute,
  isValidCondition,
  isValidListingType,
  normalizePhone,
  validateAdminReason,
  validateCourse,
  validateEmail,
  validateEnrolment,
  validateGraduationYear,
  validateName,
  validateOptionalReason,
  validatePassword,
  validateYearOfStudy,
};

export function isValidImageInput(raw: unknown): raw is string {
  if (typeof raw !== 'string' || !raw) return false;
  if (isAllowedExternalPilotImageUrl(raw) || isLocalPublicMediaUrl(raw)) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    const approxBytes = Math.ceil((raw.length * 3) / 4);
    return approxBytes <= 4.5 * 1024 * 1024;
  }
  return false;
}

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be 2–100 characters.').max(100, 'Full name must be 2–100 characters.'),
  email: z.string().trim().max(190),
  password: z.string(),
  phone: z.string().optional(),
});

export const loginSchema = z.object({
  email: z.string().optional().default(''),
  password: z.string().optional().default(''),
  next: z.string().optional(),
});

export const demoLoginSchema = z.object({
  userId: z.string().min(1, 'Demo persona ID is required.'),
});

export const profileUpdateSchema = z.object({
  name: z.string().optional(),
  phone: z.string().optional(),
  graduationYear: z.union([z.number(), z.string()]).optional(),
  showCoursePublicly: z.boolean().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string(),
});

export const verificationSubmitSchema = z.object({
  enrolmentNumber: z.string(),
  course: z.string(),
  yearOfStudy: z.union([z.number(), z.string()]),
  graduationYear: z.union([z.number(), z.string()]),
  consentAccepted: z.boolean(),
  idImage: z.string().min(1, 'ID card image is required.'),
});

export const listingReportSchema = z.object({
  listingId: z.string().min(1, 'Listing ID is required.'),
  reason: z.string().trim().min(3, 'Please select a report reason.').max(100),
  detail: z.string().trim().max(500).optional(),
});

export const requestCreateSchema = z.object({
  listingId: z.string().min(1, 'Listing ID is required.'),
  message: z.string().trim().min(10, 'Message to seller must be 10–500 characters.').max(500, 'Message to seller must be 10–500 characters.'),
  offerPrice: z.union([z.number(), z.string(), z.null()]).optional(),
  exchangeOffer: z.string().optional(),
});

export const handoverPlanSchema = z.object({
  location: z.string().trim().min(3, 'Campus meetup location must be 3–150 characters.').max(150, 'Campus meetup location must be 3–150 characters.'),
  scheduledAt: z.string().min(1, 'Please select a valid meetup date and time.'),
  note: z.string().trim().max(255).optional(),
});

export const handoverCancelSchema = z.object({
  outcome: z.enum(['cancelled', 'failed']).optional().default('cancelled'),
  reason: z.string().trim().min(5, 'Please enter a reason (5–255 characters).').max(255, 'Please enter a reason (5–255 characters).'),
});

export const reviewCreateSchema = z.object({
  handoverId: z.string().min(1, 'Handover ID is required.'),
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5 stars.').max(5, 'Rating must be between 1 and 5 stars.'),
  comment: z.string().trim().max(500, 'Review comment must be 500 characters or fewer.').optional(),
});

export const adminVerificationDecideSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  reason: z.string().optional(),
});

export const adminListingModerateSchema = z.object({
  action: z.enum(['approve', 'reject', 'remove']),
  reason: z.string().optional(),
});

export const adminStudentStatusSchema = z.object({
  action: z.enum(['block', 'unblock']),
  reason: z.string(),
});

export const adminHandoverForceSchema = z.object({
  action: z.enum(['force_complete', 'force_cancel']),
  note: z.string(),
});

export const adminReportResolveSchema = z.object({
  action: z.enum(['dismiss', 'remove_listing']),
  note: z.string(),
});

export const adminReviewVisibilitySchema = z.object({
  hidden: z.boolean(),
  reason: z.string().optional(),
});

export const categoryCreateSchema = z.object({
  name: z.string(),
});

export const categoryUpdateSchema = z.object({
  name: z.string().optional(),
  active: z.boolean().optional(),
});
