import { z } from 'zod';

export const createBookingSchema = z
  .object({
    category: z.string().min(2),
    type: z.enum(['INSTANT', 'SCHEDULED', 'EMERGENCY']),
    pricingType: z.enum(['HOURLY', 'DAILY', 'PROJECT_BASED']),
    materialIncluded: z.boolean().default(false),
    addressText: z.string().min(5),
    latitude: z.number().optional(),
    longitude: z.number().optional(),
    scheduledAt: z.string().datetime().optional(), // required when type === SCHEDULED
    estimatedCost: z.number().positive(),
    preferredWorkerId: z.string().uuid().optional(), // omit for INSTANT to auto-match later
  })
  .refine((data) => data.type !== 'SCHEDULED' || !!data.scheduledAt, {
    message: 'scheduledAt is required for SCHEDULED bookings',
    path: ['scheduledAt'],
  });

export const assignWorkerSchema = z.object({
  workerId: z.string().uuid(),
  role: z.enum(['LEAD', 'ASSISTANT']).default('ASSISTANT'),
});

export const cancelBookingSchema = z.object({
  reason: z.string().min(3).max(300),
});

export const verifyJobOtpSchema = z.object({
  code: z.string().length(6),
});

export const verifyCompletionOtpSchema = z.object({
  code: z.string().length(6),
  finalCost: z.number().positive().optional(),
});
