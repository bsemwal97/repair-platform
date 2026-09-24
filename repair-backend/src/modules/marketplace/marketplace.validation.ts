import { z } from 'zod';

export const createProductSchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().min(5).max(2000),
  category: z.enum([
    'TOOLS',
    'PAINT',
    'PLUMBING_ITEMS',
    'ELECTRICAL_ITEMS',
    'FURNITURE',
    'CONSTRUCTION_MATERIALS',
  ]),
  priceINR: z.number().positive(),
  stockQty: z.number().int().min(0).default(0),
  images: z.array(z.string().url()).max(10).default([]),
});

export const updateProductSchema = createProductSchema.partial().extend({
  status: z.enum(['ACTIVE', 'OUT_OF_STOCK', 'DELISTED']).optional(),
});

export const createOrderSchema = z.object({
  shippingAddress: z.string().min(5).max(500),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'SHIPPED', 'DELIVERED']),
});

export const cancelOrderSchema = z.object({
  reason: z.string().min(3).max(300),
});
