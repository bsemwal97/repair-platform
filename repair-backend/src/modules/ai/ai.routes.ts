import { Router, Request } from 'express';
import rateLimit from 'express-rate-limit';
import { aiController } from './ai.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  estimateCostSchema,
  suggestMaterialsSchema,
  smartPricingSchema,
  chatbotSchema,
  complaintAnalysisSchema,
  imageDamageSchema,
  jobSummarySchema,
  voiceBookingSchema,
} from './ai.validation';
import { Role } from '@prisma/client';

// AI calls cost money per request — keyed per authenticated user (not per-IP)
// so the limit can't be diluted by multiple accounts sharing one network
// (offices, NAT, mobile carriers) and isn't unfairly shared by unrelated
// users behind the same IP. Runs after `authenticate`, so req.user is always
// set for these routes; the IP fallback only matters if that ever changes.
function perUserKey(req: Request): string {
  return req.user?.id ?? req.ip ?? 'unknown';
}

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: perUserKey,
  message: { success: false, message: 'Too many AI requests, please slow down.' },
});

const router = Router();

router.post(
  '/estimate-cost',
  authenticate,
  aiRateLimiter,
  validate(estimateCostSchema),
  aiController.estimateCost
);
router.post(
  '/suggest-materials',
  authenticate,
  aiRateLimiter,
  validate(suggestMaterialsSchema),
  aiController.suggestMaterials
);
router.post(
  '/smart-pricing',
  authenticate,
  authorize(Role.WORKER, Role.CONTRACTOR),
  aiRateLimiter,
  validate(smartPricingSchema),
  aiController.smartPricing
);
router.post('/chat', authenticate, aiRateLimiter, validate(chatbotSchema), aiController.chat);
router.post(
  '/analyze-complaint',
  authenticate,
  aiRateLimiter,
  validate(complaintAnalysisSchema),
  aiController.analyzeComplaint
);
router.post(
  '/detect-image-damage',
  authenticate,
  aiRateLimiter,
  validate(imageDamageSchema),
  aiController.detectImageDamage
);
router.post(
  '/job-summary',
  authenticate,
  aiRateLimiter,
  validate(jobSummarySchema),
  aiController.generateJobSummary
);
router.get('/fraud-check/:userId?', authenticate, authorize(Role.ADMIN), aiController.detectFraud);
router.post(
  '/voice-booking',
  authenticate,
  aiRateLimiter,
  validate(voiceBookingSchema),
  aiController.voiceBooking
);

export default router;
