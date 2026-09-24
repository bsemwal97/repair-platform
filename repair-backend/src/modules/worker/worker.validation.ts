import { z } from 'zod';

export const updateWorkerProfileSchema = z.object({
  categories: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  experienceYrs: z.number().int().min(0).max(60).optional(),
  bio: z.string().max(1000).optional(),
  hourlyRate: z.number().positive().optional(),
  dailyRate: z.number().positive().optional(),
  serviceRadiusKm: z.number().int().min(1).max(100).optional(),
  baseLatitude: z.number().min(-90).max(90).optional(),
  baseLongitude: z.number().min(-180).max(180).optional(),
  isAvailable: z.boolean().optional(),
  emergencyAvailable: z.boolean().optional(),
  workingHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  workingHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
});

export const addPortfolioItemSchema = z.object({
  type: z.enum(['IMAGE', 'VIDEO', 'CERTIFICATE']),
  url: z.string().url(),
});
