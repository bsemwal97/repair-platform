import { Router } from 'express';
import { adminController } from './admin.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { updateUserStatusSchema, moderateProductSchema } from './admin.validation';
import { Role } from '@prisma/client';

const router = Router();

// Every route in this module is ADMIN-only.
router.use(authenticate, authorize(Role.ADMIN));

// User Management
router.get('/users', adminController.listUsers);
router.patch('/users/:userId/status', validate(updateUserStatusSchema), adminController.updateUserStatus);

// KYC Approval Queue
router.get('/kyc/pending', adminController.listPendingKyc);

// Marketplace Moderation
router.get('/marketplace/products', adminController.listAllProducts);
router.patch(
  '/marketplace/products/:productId/moderate',
  validate(moderateProductSchema),
  adminController.moderateProduct
);

// Safety / Emergency Dashboard
router.get('/safety/active-alerts', adminController.listActiveSosAlerts);

// Reports / Earnings / Analytics
router.get('/reports/earnings', adminController.getEarningsReport);
router.get('/reports/bookings-by-category', adminController.getBookingsByCategoryReport);
router.get('/analytics/overview', adminController.getPlatformOverview);

// System Observability
router.get('/system/queue-status', adminController.getQueueStatus);

export default router;
