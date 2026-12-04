import express from 'express';
import { isDatabaseReady } from './config/database.ts';
import { adminController } from './controllers/admin.controller.ts';
import { authController } from './controllers/auth.controller.ts';
import { listingController, verificationController } from './controllers/listing.controller.ts';
import {
  communityController,
  handoverController,
  requestController,
} from './controllers/transaction.controller.ts';
import {
  attachSession,
  requireAdmin,
  requireAuth,
  requireStudent,
  requireVerifiedStudent,
} from './middlewares/auth.ts';
import { requireCsrf } from './middlewares/csrf.ts';
import { authRateLimiter, writeRateLimiter } from './middlewares/rateLimiter.ts';
import type { AppRequest } from './middlewares/requestContext.ts';
import { resolveTenant } from './middlewares/tenantResolver.ts';
import { validateBody } from './middlewares/validate.ts';
import { asyncHandler } from './utils/asyncHandler.ts';
import {
  adminHandoverForceSchema,
  adminListingModerateSchema,
  adminReportResolveSchema,
  adminReviewVisibilitySchema,
  adminStudentStatusSchema,
  adminVerificationDecideSchema,
  categoryCreateSchema,
  categoryUpdateSchema,
  changePasswordSchema,
  demoLoginSchema,
  handoverCancelSchema,
  handoverPlanSchema,
  listingReportSchema,
  loginSchema,
  profileUpdateSchema,
  registerSchema,
  requestCreateSchema,
  reviewCreateSchema,
  verificationSubmitSchema,
} from './validators/schemas.ts';

export function createApiRouter() {
  const router = express.Router();

  // Tenant resolution + session attachment + CSRF verification
  router.use(resolveTenant);
  router.use(attachSession);
  router.use(requireCsrf);

  // Health check
  router.get('/health', (req: AppRequest, res) => {
    const dbReady = isDatabaseReady();
    res.status(dbReady ? 200 : 503).json({
      ok: dbReady,
      tenant: req.tenantContext?.tenantId,
      college: req.tenantContext?.collegeName,
      db: dbReady ? 'connected' : 'disconnected',
    });
  });

  // Public media delivery (approved listing media only)
  router.get('/media/public/:tenantId/:filename', asyncHandler(listingController.servePublicMedia));

  // ── Auth ──────────────────────────────────────────────────────────────────
  router.get('/auth/me', asyncHandler(authController.getMe));
  router.post(
    '/auth/login',
    authRateLimiter,
    validateBody(loginSchema),
    asyncHandler(authController.login)
  );
  router.post(
    '/auth/demo-login',
    authRateLimiter,
    validateBody(demoLoginSchema),
    asyncHandler(authController.demoLogin)
  );
  router.post(
    '/auth/register',
    authRateLimiter,
    validateBody(registerSchema),
    asyncHandler(authController.register)
  );
  router.post('/auth/logout', asyncHandler(authController.logout));
  router.patch(
    '/auth/profile',
    requireAuth,
    validateBody(profileUpdateSchema),
    asyncHandler(authController.updateProfile)
  );
  router.post(
    '/auth/change-password',
    requireAuth,
    validateBody(changePasswordSchema),
    asyncHandler(authController.changePassword)
  );

  // ── Categories & Browse (Public) ──────────────────────────────────────────
  router.get('/categories', asyncHandler(listingController.getCategories));
  router.get('/listings', asyncHandler(listingController.browse));
  router.get('/listings/:id', asyncHandler(listingController.getDetail));
  router.get('/profiles/:id', asyncHandler(listingController.getPublicProfile));

  // ── Student Verification ──────────────────────────────────────────────────
  router.get('/verification', requireStudent, asyncHandler(verificationController.getStatus));
  router.post(
    '/verification',
    writeRateLimiter,
    requireStudent,
    validateBody(verificationSubmitSchema),
    asyncHandler(verificationController.submit)
  );

  // ── Listings CRUD ─────────────────────────────────────────────────────────
  router.post(
    '/listings',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(listingController.create)
  );
  router.patch(
    '/listings/:id',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(listingController.update)
  );
  router.post(
    '/listings/:id/withdraw',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(listingController.withdraw)
  );

  // ── Favorites & Reports ───────────────────────────────────────────────────
  router.get('/favorites', requireStudent, asyncHandler(communityController.getFavorites));
  router.post(
    '/favorites/:listingId',
    writeRateLimiter,
    requireStudent,
    asyncHandler(communityController.addFavorite)
  );
  router.delete(
    '/favorites/:listingId',
    writeRateLimiter,
    requireStudent,
    asyncHandler(communityController.removeFavorite)
  );
  router.post(
    '/reports',
    writeRateLimiter,
    requireStudent,
    validateBody(listingReportSchema),
    asyncHandler(communityController.createReport)
  );

  // ── Buyer Requests ────────────────────────────────────────────────────────
  router.post(
    '/requests',
    writeRateLimiter,
    requireVerifiedStudent,
    validateBody(requestCreateSchema),
    asyncHandler(requestController.create)
  );
  router.post(
    '/requests/:id/cancel',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(requestController.cancel)
  );
  router.post(
    '/requests/:id/accept',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(requestController.accept)
  );
  router.post(
    '/requests/:id/decline',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(requestController.decline)
  );

  // ── Handovers & Reviews ───────────────────────────────────────────────────
  router.get('/handovers/:id', requireAuth, asyncHandler(handoverController.getById));
  router.post(
    '/handovers/:id/plan',
    writeRateLimiter,
    requireVerifiedStudent,
    validateBody(handoverPlanSchema),
    asyncHandler(handoverController.proposePlan)
  );
  router.post(
    '/handovers/:id/confirm-plan',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(handoverController.confirmPlan)
  );
  router.post(
    '/handovers/:id/confirm-completion',
    writeRateLimiter,
    requireVerifiedStudent,
    asyncHandler(handoverController.confirmCompletion)
  );
  router.post(
    '/handovers/:id/cancel',
    writeRateLimiter,
    requireVerifiedStudent,
    validateBody(handoverCancelSchema),
    asyncHandler(handoverController.cancel)
  );
  router.post(
    '/reviews',
    writeRateLimiter,
    requireVerifiedStudent,
    validateBody(reviewCreateSchema),
    asyncHandler(communityController.createReview)
  );

  // ── Student Dashboard & Notifications ─────────────────────────────────────
  router.get(
    '/dashboard/student',
    requireStudent,
    asyncHandler(communityController.getStudentDashboard)
  );
  router.post(
    '/notifications/:id/read',
    requireStudent,
    asyncHandler(communityController.markNotificationRead)
  );
  router.post(
    '/notifications/read-all',
    requireStudent,
    asyncHandler(communityController.markAllNotificationsRead)
  );

  // ── Admin Console ─────────────────────────────────────────────────────────
  router.get('/admin/overview', requireAdmin, asyncHandler(adminController.getOverview));
  router.get('/admin/verifications', requireAdmin, asyncHandler(adminController.getVerifications));
  router.get(
    '/admin/verifications/:id/id-image',
    requireAdmin,
    asyncHandler(adminController.getVerificationImage)
  );
  router.post(
    '/admin/verifications/:id/decide',
    requireAdmin,
    validateBody(adminVerificationDecideSchema),
    asyncHandler(adminController.decideVerification)
  );
  router.get('/admin/listings', requireAdmin, asyncHandler(adminController.getListings));
  router.post(
    '/admin/listings/:id/moderate',
    requireAdmin,
    validateBody(adminListingModerateSchema),
    asyncHandler(adminController.moderateListing)
  );
  router.get('/admin/students', requireAdmin, asyncHandler(adminController.getStudents));
  router.post(
    '/admin/students/:id/status',
    requireAdmin,
    validateBody(adminStudentStatusSchema),
    asyncHandler(adminController.updateStudentStatus)
  );
  router.get('/admin/handovers', requireAdmin, asyncHandler(adminController.getHandovers));
  router.post(
    '/admin/handovers/:id/force',
    requireAdmin,
    validateBody(adminHandoverForceSchema),
    asyncHandler(adminController.forceHandoverAction)
  );
  router.get('/admin/reports', requireAdmin, asyncHandler(adminController.getReports));
  router.post(
    '/admin/reports/:id/resolve',
    requireAdmin,
    validateBody(adminReportResolveSchema),
    asyncHandler(adminController.resolveReport)
  );
  router.get('/admin/reviews', requireAdmin, asyncHandler(adminController.getReviews));
  router.post(
    '/admin/reviews/:id/visibility',
    requireAdmin,
    validateBody(adminReviewVisibilitySchema),
    asyncHandler(adminController.setReviewVisibility)
  );
  router.get('/admin/categories', requireAdmin, asyncHandler(adminController.getCategories));
  router.post(
    '/admin/categories',
    requireAdmin,
    validateBody(categoryCreateSchema),
    asyncHandler(adminController.createCategory)
  );
  router.patch(
    '/admin/categories/:id',
    requireAdmin,
    validateBody(categoryUpdateSchema),
    asyncHandler(adminController.updateCategory)
  );

  return router;
}
