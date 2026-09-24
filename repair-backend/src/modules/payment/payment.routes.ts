import { Router } from 'express';
import { paymentController } from './payment.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { createPaymentSchema, confirmPaymentSchema } from './payment.validation';
import { Role } from '@prisma/client';

const router = Router();

router.post(
  '/bookings/:bookingId/initiate',
  authenticate,
  authorize(Role.CUSTOMER),
  validate(createPaymentSchema),
  paymentController.initiate
);
router.get('/bookings/:bookingId', authenticate, paymentController.listForBooking);

router.post('/:id/confirm', authenticate, validate(confirmPaymentSchema), paymentController.confirm);
router.post('/:id/release', authenticate, authorize(Role.ADMIN), paymentController.release);
router.post('/:id/refund', authenticate, authorize(Role.ADMIN), paymentController.refund);

export default router;
