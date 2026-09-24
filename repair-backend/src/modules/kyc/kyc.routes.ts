import { Router } from 'express';
import { kycController } from './kyc.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import { submitKycSchema, reviewKycSchema } from './kyc.validation';
import { Role } from '@prisma/client';

const router = Router();

router.post('/', authenticate, validate(submitKycSchema), kycController.submit);
router.get('/me', authenticate, kycController.listMine);

// Admin-only: view decrypted value + approve/reject
router.get('/:id/reveal', authenticate, authorize(Role.ADMIN), kycController.reveal);
router.patch(
  '/:id/review',
  authenticate,
  authorize(Role.ADMIN),
  validate(reviewKycSchema),
  kycController.review
);

export default router;
