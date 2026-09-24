jest.mock('../../../config/database', () => ({
  prisma: {
    product: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
    },
    marketplaceOrder: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    $transaction: jest.fn(async (callback: (tx: unknown) => unknown) => callback(mockTx)),
  },
}));

const mockTx = {
  marketplaceOrder: { findUnique: jest.fn(), update: jest.fn() },
  product: { update: jest.fn() },
};

import { prisma } from '../../../config/database';
import { marketplaceService } from '../marketplace.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

const activeProduct = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'prod-1',
  name: 'Drill Machine',
  status: 'ACTIVE',
  priceINR: 2500,
  stockQty: 10,
  sellerId: 'seller-1',
  ...overrides,
});

const baseOrder = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'order-1',
  buyerId: 'buyer-1',
  status: 'PLACED',
  items: [{ productId: 'prod-1', quantity: 2, product: { sellerId: 'seller-1' } }],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockTx.marketplaceOrder.findUnique.mockReset();
  mockTx.marketplaceOrder.update.mockReset();
  mockTx.product.update.mockReset();
});

describe('MarketplaceService — product ownership checks', () => {
  it('updateProduct throws 404 for a nonexistent product', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(null);

    await expect(marketplaceService.updateProduct('seller-1', 'missing', {})).rejects.toThrow(/not found/i);
  });

  it('updateProduct rejects a seller trying to edit another seller\'s product (IDOR check)', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(activeProduct({ sellerId: 'other-seller' }));

    await expect(marketplaceService.updateProduct('seller-1', 'prod-1', { name: 'Hacked' })).rejects.toThrow(
      /do not own this product/i
    );
  });

  it('updateProduct succeeds for the true owner', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(activeProduct());
    mockPrisma.product.update.mockResolvedValue(activeProduct({ name: 'Updated Drill' }));

    const result = await marketplaceService.updateProduct('seller-1', 'prod-1', { name: 'Updated Drill' });

    expect(result.name).toBe('Updated Drill');
  });

  it('deleteProduct soft-deletes via DELISTED status rather than a hard delete', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(activeProduct());
    mockPrisma.product.update.mockResolvedValue(activeProduct({ status: 'DELISTED' }));

    await marketplaceService.deleteProduct('seller-1', 'prod-1');

    expect(mockPrisma.product.update).toHaveBeenCalledWith({ where: { id: 'prod-1' }, data: { status: 'DELISTED' } });
  });

  it('deleteProduct rejects a non-owner (IDOR check)', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(activeProduct({ sellerId: 'other-seller' }));

    await expect(marketplaceService.deleteProduct('seller-1', 'prod-1')).rejects.toThrow(/do not own this product/i);
  });
});

describe('MarketplaceService.searchProducts', () => {
  it('only returns ACTIVE products even without an explicit filter', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await marketplaceService.searchProducts();

    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'ACTIVE' } })
    );
  });

  it('applies a case-insensitive name search filter when provided', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await marketplaceService.searchProducts(undefined, 'drill');

    expect(mockPrisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ name: { contains: 'drill', mode: 'insensitive' } }),
      })
    );
  });
});

describe('MarketplaceService.getOrder — access control', () => {
  it('throws 404 for a nonexistent order', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(null);

    await expect(marketplaceService.getOrder('missing', 'buyer-1', 'CUSTOMER')).rejects.toThrow(/not found/i);
  });

  it('allows the buyer to view their own order', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(marketplaceService.getOrder('order-1', 'buyer-1', 'CUSTOMER')).resolves.toBeDefined();
  });

  it('allows a seller with an item in the order to view it', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(marketplaceService.getOrder('order-1', 'seller-1', 'WORKER')).resolves.toBeDefined();
  });

  it('allows ADMIN regardless of participation', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(marketplaceService.getOrder('order-1', 'random-admin', 'ADMIN')).resolves.toBeDefined();
  });

  it('rejects a stranger with no relation to the order (IDOR check)', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(marketplaceService.getOrder('order-1', 'random-stranger', 'CUSTOMER')).rejects.toThrow(
      /do not have access/i
    );
  });
});

describe('MarketplaceService.updateOrderStatus', () => {
  it('rejects a user who is not a seller on this order and not an admin', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(
      marketplaceService.updateOrderStatus('order-1', 'not-a-seller', 'WORKER', 'SHIPPED')
    ).rejects.toThrow(/only a seller/i);
  });

  it('rejects updating a CANCELLED order', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder({ status: 'CANCELLED' }));

    await expect(marketplaceService.updateOrderStatus('order-1', 'seller-1', 'WORKER', 'SHIPPED')).rejects.toThrow(
      /cannot update a cancelled order/i
    );
  });

  it('allows the seller on the order to update its status', async () => {
    mockPrisma.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());
    mockPrisma.marketplaceOrder.update.mockResolvedValue(baseOrder({ status: 'SHIPPED' }));

    const result = await marketplaceService.updateOrderStatus('order-1', 'seller-1', 'WORKER', 'SHIPPED');

    expect(result.status).toBe('SHIPPED');
  });
});

describe('MarketplaceService.cancelOrder', () => {
  it('rejects a stranger who is neither the buyer nor an admin (IDOR check)', async () => {
    mockTx.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());

    await expect(
      marketplaceService.cancelOrder('order-1', 'random-stranger', 'CUSTOMER', 'not mine')
    ).rejects.toThrow(/only the buyer or an admin/i);
  });

  it('rejects cancelling an already-DELIVERED order', async () => {
    mockTx.marketplaceOrder.findUnique.mockResolvedValue(baseOrder({ status: 'DELIVERED' }));

    await expect(marketplaceService.cancelOrder('order-1', 'buyer-1', 'CUSTOMER', 'too late')).rejects.toThrow(
      /already delivered/i
    );
  });

  it('rejects cancelling an already-CANCELLED order', async () => {
    mockTx.marketplaceOrder.findUnique.mockResolvedValue(baseOrder({ status: 'CANCELLED' }));

    await expect(marketplaceService.cancelOrder('order-1', 'buyer-1', 'CUSTOMER', 'again')).rejects.toThrow(
      /already cancelled/i
    );
  });

  it('restores stock for every item and reactivates the product on cancellation', async () => {
    mockTx.marketplaceOrder.findUnique.mockResolvedValue(
      baseOrder({ items: [{ productId: 'prod-1', quantity: 3 }, { productId: 'prod-2', quantity: 1 }] })
    );
    mockTx.marketplaceOrder.update.mockResolvedValue(baseOrder({ status: 'CANCELLED' }));

    await marketplaceService.cancelOrder('order-1', 'buyer-1', 'CUSTOMER', 'Changed my mind');

    expect(mockTx.product.update).toHaveBeenCalledWith({
      where: { id: 'prod-1' },
      data: { stockQty: { increment: 3 }, status: 'ACTIVE' },
    });
    expect(mockTx.product.update).toHaveBeenCalledWith({
      where: { id: 'prod-2' },
      data: { stockQty: { increment: 1 }, status: 'ACTIVE' },
    });
  });

  it('allows ADMIN to cancel any order regardless of buyer', async () => {
    mockTx.marketplaceOrder.findUnique.mockResolvedValue(baseOrder());
    mockTx.marketplaceOrder.update.mockResolvedValue(baseOrder({ status: 'CANCELLED' }));

    await expect(
      marketplaceService.cancelOrder('order-1', 'random-admin', 'ADMIN', 'admin action')
    ).resolves.toBeDefined();
  });
});
