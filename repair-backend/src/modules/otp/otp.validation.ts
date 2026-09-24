import { z } from 'zod';

export const sendOtpSchema = z.object({
  channel: z.enum(['SMS', 'EMAIL']),
  purpose: z.enum(['PHONE_VERIFICATION', 'EMAIL_VERIFICATION', 'LOGIN_2FA', 'PASSWORD_RESET']),
});

export const verifyOtpSchema = z.object({
  channel: z.enum(['SMS', 'EMAIL']),
  purpose: z.enum(['PHONE_VERIFICATION', 'EMAIL_VERIFICATION', 'LOGIN_2FA', 'PASSWORD_RESET']),
  code: z.string().length(6, 'OTP must be 6 digits'),
});
