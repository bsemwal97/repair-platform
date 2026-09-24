import { Router } from 'express';
import { workerController } from './worker.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { updateWorkerProfileSchema, addPortfolioItemSchema } from './worker.validation';
import { Role } from '@prisma/client';

const router = Router();

router.get('/search', workerController.searchAvailable); // public browsing

router.get('/me', authenticate, authorize(Role.WORKER), workerController.getMyProfile);
router.patch(
  '/me',
  authenticate,
  authorize(Role.WORKER),
  validate(updateWorkerProfileSchema),
  workerController.updateMyProfile
);
router.post(
  '/me/portfolio',
  authenticate,
  authorize(Role.WORKER),
  validate(addPortfolioItemSchema),
  workerController.addPortfolioItem
);
router.delete(
  '/me/portfolio',
  authenticate,
  authorize(Role.WORKER),
  validate(addPortfolioItemSchema),
  workerController.removePortfolioItem
);

export default router;
