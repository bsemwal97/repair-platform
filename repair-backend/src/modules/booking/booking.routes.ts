import { Router } from 'express';
import { bookingController } from './booking.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createBookingSchema,
  assignWorkerSchema,
  cancelBookingSchema,
  verifyJobOtpSchema,
  verifyCompletionOtpSchema,
} from './booking.validation';
import { Role } from '@prisma/client';

const router = Router();

router.post(
  '/',
  authenticate,
  authorize(Role.CUSTOMER),
  validate(createBookingSchema),
  bookingController.create
);

router.get('/me', authenticate, authorize(Role.CUSTOMER), bookingController.listMine);
router.get(
  '/worker/me',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  bookingController.listAssignedToMe
);
router.get('/:id', authenticate, bookingController.getOne);

router.patch(
  '/:id/accept',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  bookingController.accept
);

router.post(
  '/:id/assign-worker',
  authenticate,
  authorize(Role.CONTRACTOR, Role.WORKER),
  validate(assignWorkerSchema),
  bookingController.assignWorker
);

router.post(
  '/:id/start/request-otp',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  bookingController.requestStartOtp
);
router.post(
  '/:id/start/verify-otp',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  validate(verifyJobOtpSchema),
  bookingController.verifyStartOtp
);

router.post(
  '/:id/complete/request-otp',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  bookingController.requestCompletionOtp
);
router.post(
  '/:id/complete/verify-otp',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  validate(verifyCompletionOtpSchema),
  bookingController.verifyCompletionOtp
);

router.patch(
  '/:id/cancel',
  authenticate,
  validate(cancelBookingSchema),
  bookingController.cancel
);

export default router;
