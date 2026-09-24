// Mock the Prisma singleton before importing the service under test, so
// `new PrismaClient()` (which throws in this environment until `npx prisma
// generate` has run) never actually executes. See jest.config.js /
// tsconfig.jest.json comments and TODO.md "Known Environment Limitation"
// for why this is necessary here specifically.
jest.mock('../../../config/database', () => ({
  prisma: {
    product: {
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    marketplaceOrder: {
      create: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(async (callback: (tx: unknown) => unknown) => callback(mockTx)),
  },
}));

// Deterministic cache mock: always-miss by default so the underlying query
// always runs, matching the pattern used in worker.service.test.ts.
jest.mock('../../../utils/cache', () => ({
  cached: jest.fn((_key: string, _ttl: number, compute: () => Promise<unknown>) => compute()),
}));

// The fake "transaction client" — same jest.fn()s reused so assertions can
// check calls made *inside* the transaction callback.
const mockTx = {
  product: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  marketplaceOrder: {
    create: jest.fn(),
  },
};

import { prisma } from '../../../config/database';
import { cached } from '../../../utils/cache';
import { marketplaceService } from '../marketplace.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockCached = cached as jest.Mock;

const activeProduct = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'prod-1',
  name: 'Drill Machine',
  status: 'ACTIVE',
  priceINR: 2500,
  stockQty: 10,
  sellerId: 'seller-1',
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('MarketplaceService.placeOrder', () => {
  it('computes totalAmount server-side from the product price, never from client input', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ priceINR: 2500, stockQty: 10 }));
    mockTx.marketplaceOrder.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: 'order-1',
      ...data,
    }));

    const result = (await marketplaceService.placeOrder('buyer-1', '123 Main St', [
      { productId: 'prod-1', quantity: 3 },
    ])) as { totalAmount: number };

    expect(result.totalAmount).toBe(7500); // 2500 * 3 — computed from DB price, not trusted client input
  });

  it('sums totalAmount correctly across multiple distinct items', async () => {
    mockTx.product.findUnique
      .mockResolvedValueOnce(activeProduct({ id: 'prod-1', priceINR: 1000, stockQty: 5 }))
      .mockResolvedValueOnce(activeProduct({ id: 'prod-2', priceINR: 500, stockQty: 5 }));
    mockTx.marketplaceOrder.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: 'order-2',
      ...data,
    }));

    const result = (await marketplaceService.placeOrder('buyer-1', '123 Main St', [
      { productId: 'prod-1', quantity: 2 }, // 2000
      { productId: 'prod-2', quantity: 4 }, // 2000
    ])) as { totalAmount: number };

    expect(result.totalAmount).toBe(4000);
  });

  it('rejects an order when requested quantity exceeds available stock', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ stockQty: 2 }));

    await expect(
      marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'prod-1', quantity: 5 }])
    ).rejects.toThrow(/insufficient stock/i);
  });

  it('rejects an order for a non-ACTIVE (e.g. DELISTED) product', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ status: 'DELISTED' }));

    await expect(
      marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'prod-1', quantity: 1 }])
    ).rejects.toThrow(/not currently available/i);
  });

  it('rejects an order referencing a nonexistent product', async () => {
    mockTx.product.findUnique.mockResolvedValue(null);

    await expect(
      marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'ghost', quantity: 1 }])
    ).rejects.toThrow(/not found/i);
  });

  it('decrements stock by exactly the ordered quantity', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ stockQty: 10 }));
    mockTx.marketplaceOrder.create.mockResolvedValue({ id: 'order-1' });

    await marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'prod-1', quantity: 4 }]);

    expect(mockTx.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'prod-1' },
        data: expect.objectContaining({ stockQty: { decrement: 4 } }),
      })
    );
  });

  it('marks the product OUT_OF_STOCK when the order exhausts remaining stock', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ stockQty: 3 }));
    mockTx.marketplaceOrder.create.mockResolvedValue({ id: 'order-1' });

    await marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'prod-1', quantity: 3 }]);

    expect(mockTx.product.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'OUT_OF_STOCK' }) })
    );
  });

  it('does NOT mark the product OUT_OF_STOCK when stock remains after the order', async () => {
    mockTx.product.findUnique.mockResolvedValue(activeProduct({ stockQty: 10 }));
    mockTx.marketplaceOrder.create.mockResolvedValue({ id: 'order-1' });

    await marketplaceService.placeOrder('buyer-1', '123 Main St', [{ productId: 'prod-1', quantity: 3 }]);

    const updateCall = mockTx.product.update.mock.calls[0][0];
    expect(updateCall.data.status).toBeUndefined();
  });
});

describe('MarketplaceService.searchProducts', () => {
  it('caches category-only browsing', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await marketplaceService.searchProducts('TOOLS');

    expect(mockCached).toHaveBeenCalledWith('marketplace-search:TOOLS', expect.any(Number), expect.any(Function));
  });

  it('returns the cached value and never touches the DB on a cache hit', async () => {
    const cachedResult = [{ id: 'cached-product' }];
    mockCached.mockResolvedValueOnce(cachedResult);

    const result = await marketplaceService.searchProducts('PAINT');

    expect(result).toBe(cachedResult);
    expect(mockPrisma.product.findMany).not.toHaveBeenCalled();
  });

  it('bypasses the cache entirely for free-text search (high-cardinality, low hit rate)', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await marketplaceService.searchProducts('TOOLS', 'drill');

    expect(mockCached).not.toHaveBeenCalled();
    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ name: { contains: 'drill', mode: 'insensitive' } }),
      })
    );
  });

  it('only returns ACTIVE products', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await marketplaceService.searchProducts();

    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ status: 'ACTIVE' }) })
    );
  });
});
