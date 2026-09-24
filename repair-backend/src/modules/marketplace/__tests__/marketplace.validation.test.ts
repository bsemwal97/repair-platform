import {
  createProductSchema,
  updateProductSchema,
  createOrderSchema,
  updateOrderStatusSchema,
} from '../marketplace.validation';

const validProduct = {
  name: 'Bosch Drill Machine',
  description: 'Heavy duty 13mm drill machine, 600W',
  category: 'TOOLS' as const,
  priceINR: 2500,
  stockQty: 10,
};

describe('createProductSchema', () => {
  it('accepts a valid product', () => {
    expect(createProductSchema.safeParse(validProduct).success).toBe(true);
  });

  it('defaults stockQty to 0 and images to an empty array', () => {
    const result = createProductSchema.safeParse({ ...validProduct, stockQty: undefined });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.stockQty).toBe(0);
      expect(result.data.images).toEqual([]);
    }
  });

  it('rejects a negative price', () => {
    expect(createProductSchema.safeParse({ ...validProduct, priceINR: -100 }).success).toBe(false);
  });

  it('rejects a zero price (must be strictly positive)', () => {
    expect(createProductSchema.safeParse({ ...validProduct, priceINR: 0 }).success).toBe(false);
  });

  it('rejects negative stock', () => {
    expect(createProductSchema.safeParse({ ...validProduct, stockQty: -1 }).success).toBe(false);
  });

  it('rejects an unrecognized category', () => {
    expect(createProductSchema.safeParse({ ...validProduct, category: 'GADGETS' }).success).toBe(false);
  });

  it('rejects non-URL image entries', () => {
    expect(
      createProductSchema.safeParse({ ...validProduct, images: ['not-a-url'] }).success
    ).toBe(false);
  });

  it('rejects more than 10 images', () => {
    const images = Array.from({ length: 11 }, (_, i) => `https://example.com/${i}.jpg`);
    expect(createProductSchema.safeParse({ ...validProduct, images }).success).toBe(false);
  });
});

describe('updateProductSchema', () => {
  it('accepts a partial update with just status', () => {
    expect(updateProductSchema.safeParse({ status: 'DELISTED' }).success).toBe(true);
  });

  it('accepts an empty object (all fields optional)', () => {
    expect(updateProductSchema.safeParse({}).success).toBe(true);
  });

  it('rejects an invalid status value', () => {
    expect(updateProductSchema.safeParse({ status: 'DISCONTINUED' }).success).toBe(false);
  });
});

describe('createOrderSchema', () => {
  it('accepts a valid multi-item order', () => {
    const result = createOrderSchema.safeParse({
      shippingAddress: '456 Baner Road, Pune',
      items: [
        { productId: '550e8400-e29b-41d4-a716-446655440000', quantity: 2 },
        { productId: '660e8400-e29b-41d4-a716-446655440001', quantity: 1 },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('rejects an order with zero items', () => {
    const result = createOrderSchema.safeParse({ shippingAddress: '456 Baner Road, Pune', items: [] });
    expect(result.success).toBe(false);
  });

  it('rejects an item with non-positive quantity', () => {
    const result = createOrderSchema.safeParse({
      shippingAddress: '456 Baner Road, Pune',
      items: [{ productId: '550e8400-e29b-41d4-a716-446655440000', quantity: 0 }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a too-short shipping address', () => {
    const result = createOrderSchema.safeParse({
      shippingAddress: 'x',
      items: [{ productId: '550e8400-e29b-41d4-a716-446655440000', quantity: 1 }],
    });
    expect(result.success).toBe(false);
  });
});

describe('updateOrderStatusSchema', () => {
  it('accepts the seller-settable statuses', () => {
    expect(updateOrderStatusSchema.safeParse({ status: 'CONFIRMED' }).success).toBe(true);
    expect(updateOrderStatusSchema.safeParse({ status: 'SHIPPED' }).success).toBe(true);
    expect(updateOrderStatusSchema.safeParse({ status: 'DELIVERED' }).success).toBe(true);
  });

  it('rejects PLACED and CANCELLED — these are not seller-settable via this endpoint', () => {
    expect(updateOrderStatusSchema.safeParse({ status: 'PLACED' }).success).toBe(false);
    expect(updateOrderStatusSchema.safeParse({ status: 'CANCELLED' }).success).toBe(false);
  });
});
