import { z } from 'zod';

export const giveConsentSchema = z.object({
  estimatedDurationMin: z.number().int().positive().optional(),
});

export const pingLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracyM: z.number().positive().optional(),
});

export const checkInSchema = z.object({
  ok: z.boolean(),
});
