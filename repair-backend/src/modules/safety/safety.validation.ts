import { z } from 'zod';

export const triggerSosSchema = z.object({
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  reason: z.string().max(300).optional(),
});

export const resolveSosSchema = z.object({
  status: z.enum(['RESOLVED', 'FALSE_ALARM']),
});

export const checkInSchema = z.object({
  ok: z.boolean(),
});

export const trustedContactSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
  relation: z.string().max(50).optional(),
});
