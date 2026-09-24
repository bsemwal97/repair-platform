import { Router } from 'express';
import { safetyController } from './safety.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  triggerSosSchema,
  resolveSosSchema,
  checkInSchema,
  trustedContactSchema,
} from './safety.validation';
import { Role } from '@prisma/client';

const router = Router();

// SOS
router.post(
  '/bookings/:bookingId/sos',
  authenticate,
  validate(triggerSosSchema),
  safetyController.triggerSos
);
router.get('/bookings/:bookingId/sos', authenticate, safetyController.listForBooking);
router.patch('/sos/:id/acknowledge', authenticate, safetyController.acknowledge);
router.patch('/sos/:id/resolve', authenticate, validate(resolveSosSchema), safetyController.resolve);

// Check-in ("Everything OK?")
router.post(
  '/bookings/:bookingId/check-in',
  authenticate,
  validate(checkInSchema),
  safetyController.checkIn
);

// Automated monitoring — admin/system trigger until a scheduler is wired up
router.post(
  '/bookings/:bookingId/run-check',
  authenticate,
  authorize(Role.ADMIN),
  safetyController.runSafetyCheck
);

// Trusted contacts
router.post(
  '/trusted-contacts',
  authenticate,
  validate(trustedContactSchema),
  safetyController.addTrustedContact
);
router.get('/trusted-contacts', authenticate, safetyController.listTrustedContacts);
router.delete('/trusted-contacts/:id', authenticate, safetyController.removeTrustedContact);

export default router;
