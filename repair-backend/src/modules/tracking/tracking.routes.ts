import { Router } from 'express';
import { trackingController } from './tracking.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { giveConsentSchema, pingLocationSchema } from './tracking.validation';

const router = Router();

router.post(
  '/bookings/:bookingId/consent',
  authenticate,
  validate(giveConsentSchema),
  trackingController.giveConsent
);
router.post('/bookings/:bookingId/arrival', authenticate, trackingController.recordArrival);
router.post(
  '/bookings/:bookingId/ping',
  authenticate,
  validate(pingLocationSchema),
  trackingController.ping
);
router.post('/bookings/:bookingId/break/start', authenticate, trackingController.startBreak);
router.post('/bookings/:bookingId/break/end', authenticate, trackingController.endBreak);
router.post('/bookings/:bookingId/finish', authenticate, trackingController.recordFinish);
router.get('/bookings/:bookingId/route', authenticate, trackingController.getRouteHistory);
router.get('/bookings/:bookingId/live', authenticate, trackingController.getLiveStatus);

export default router;
