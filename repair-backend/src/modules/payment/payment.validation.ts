import { z } from 'zod';

export const createPaymentSchema = z.object({
  type: z.enum(['ADVANCE', 'FINAL']),
  amount: z.number().positive(),
  method: z.enum(['UPI', 'CARD', 'NET_BANKING', 'WALLET']),
});

export const confirmPaymentSchema = z.object({
  gatewayOrderId: z.string(),
  gatewayPaymentId: z.string(),
});

export const refundPaymentSchema = z.object({
  reason: z.string().min(3).max(300),
});
