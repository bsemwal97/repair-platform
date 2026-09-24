import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { otpController } from './otp.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { validate } from '../../middleware/validate.middleware';
import { sendOtpSchema, verifyOtpSchema } from './otp.validation';

const otpSendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many OTP requests, please try again later.' },
});

const router = Router();

router.post('/send', authenticate, otpSendLimiter, validate(sendOtpSchema), otpController.send);
router.post('/verify', authenticate, validate(verifyOtpSchema), otpController.verify);

export default router;
