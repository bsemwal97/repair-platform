import { z } from 'zod';

export const estimateCostSchema = z.object({
  category: z.string().min(2),
  description: z.string().min(10).max(1000),
  pricingType: z.enum(['HOURLY', 'DAILY', 'PROJECT_BASED']),
  city: z.string().optional(),
});

export const suggestMaterialsSchema = z.object({
  category: z.string().min(2),
  description: z.string().min(10).max(1000),
});

export const smartPricingSchema = z.object({
  category: z.string().min(2),
  city: z.string().min(2),
  experienceYrs: z.number().int().min(0).optional(),
  demandLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
});

export const chatbotSchema = z.object({
  message: z.string().min(1).max(1000),
  conversationHistory: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
    .max(20)
    .optional(),
});

export const complaintAnalysisSchema = z.object({
  complaintText: z.string().min(5).max(2000),
});

export const imageDamageSchema = z.object({
  imageUrl: z.string().url(),
  category: z.string().optional(),
});

export const jobSummarySchema = z.object({
  bookingId: z.string().uuid(),
});

export const voiceBookingSchema = z.object({
  audioUrl: z.string().url(),
});
