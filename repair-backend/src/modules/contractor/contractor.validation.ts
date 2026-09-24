import { z } from 'zod';

export const addTeamMemberSchema = z.object({
  workerId: z.string().uuid(),
  roleTitle: z.string().max(100).optional(),
});

export const checkInSchema = z.object({
  bookingId: z.string().uuid().optional(),
  notes: z.string().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const checkOutSchema = z.object({
  notes: z.string().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const createEquipmentSchema = z.object({
  name: z.string().min(2).max(150),
  category: z.string().max(100).optional(),
  quantityTotal: z.number().int().positive().default(1),
  condition: z.string().max(100).optional(),
});

export const updateEquipmentSchema = createEquipmentSchema.partial();

export const assignEquipmentSchema = z.object({
  bookingId: z.string().uuid(),
  quantity: z.number().int().positive().default(1),
});

export const setPayRateSchema = z.object({
  payRatePerHour: z.number().positive(),
});

export const generatePayrollSchema = z
  .object({
    periodStart: z.string().date(),
    periodEnd: z.string().date(),
  })
  .refine((data) => new Date(data.periodStart) <= new Date(data.periodEnd), {
    message: 'periodStart must be before or equal to periodEnd',
    path: ['periodEnd'],
  });

export const generateBulkPayrollSchema = generatePayrollSchema;

export const voidPayrollSchema = z.object({
  reason: z.string().max(300).optional(),
});
