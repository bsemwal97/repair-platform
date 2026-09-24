import { Router } from 'express';
import { reviewController } from './review.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { submitReviewSchema } from './review.validation';

const router = Router();

// Public — browse a worker's review history (e.g. shown on their profile).
router.get('/workers/:workerId', reviewController.listForWorker);

router.post(
  '/bookings/:bookingId',
  authenticate,
  validate(submitReviewSchema),
  reviewController.submitReview
);
router.get('/bookings/:bookingId', authenticate, reviewController.getForBooking);
router.get('/mine/given', authenticate, reviewController.listMyReviewsGiven);

export default router;
