import { z } from 'zod';

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED']),
  reason: z.string().max(300).optional(),
});

export const moderateProductSchema = z.object({
  status: z.enum(['ACTIVE', 'OUT_OF_STOCK', 'DELISTED']),
  reason: z.string().max(300).optional(),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(['CUSTOMER', 'WORKER', 'CONTRACTOR', 'COMPANY', 'LABOUR_SUPPLIER', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'BANNED', 'DELETED']).optional(),
  search: z.string().optional(),
});
