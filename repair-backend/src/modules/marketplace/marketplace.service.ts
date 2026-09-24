import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { ProductCategory, ProductStatus, Prisma } from '@prisma/client';
import { cached } from '../../utils/cache';

const SEARCH_CACHE_TTL_SECONDS = 30;

interface ProductInput {
  name: string;
  description: string;
  category: ProductCategory;
  priceINR: number;
  stockQty: number;
  images: string[];
}

export class MarketplaceService {
  // ---- Products ----

  async createProduct(sellerId: string, input: ProductInput) {
    return prisma.product.create({ data: { sellerId, ...input } });
  }

  async updateProduct(sellerId: string, productId: string, input: Partial<ProductInput> & { status?: ProductStatus }) {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw ApiError.notFound('Product not found');
    if (product.sellerId !== sellerId) throw ApiError.forbidden('You do not own this product');

    return prisma.product.update({ where: { id: productId }, data: input });
  }

  async deleteProduct(sellerId: string, productId: string) {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw ApiError.notFound('Product not found');
    if (product.sellerId !== sellerId) throw ApiError.forbidden('You do not own this product');

    // Soft-delete via DELISTED status — preserves order history integrity.
    return prisma.product.update({ where: { id: productId }, data: { status: 'DELISTED' } });
  }

  async listMyProducts(sellerId: string) {
    return prisma.product.findMany({ where: { sellerId }, orderBy: { createdAt: 'desc' } });
  }

  /** Public browsing — customers/workers shopping the marketplace. */
  async searchProducts(category?: ProductCategory, search?: string) {
    const query = () =>
      prisma.product.findMany({
        where: {
          status: 'ACTIVE',
          ...(category ? { category } : {}),
          ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
        },
        include: { seller: { select: { fullName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

    // Only cache category-only browsing (no free-text search) — that's the
    // common, repeatable case with a good hit rate. Free-text search terms
    // are high-cardinality and would mostly just pollute the cache with
    // one-off entries that are never hit again.
    if (search) return query();
    return cached(`marketplace-search:${category ?? 'all'}`, SEARCH_CACHE_TTL_SECONDS, query);
  }

  async getProduct(productId: string) {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { seller: { select: { fullName: true, phone: true } } },
    });
    if (!product) throw ApiError.notFound('Product not found');
    return product;
  }

  // ---- Orders ----

  /**
   * Places a multi-item order. Price is always taken from the current
   * Product record server-side (never trusts a client-submitted amount),
   * and stock is checked + decremented atomically in a transaction so
   * concurrent orders can't oversell the same stock.
   */
  async placeOrder(buyerId: string, shippingAddress: string, items: { productId: string; quantity: number }[]) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      let totalAmount = 0;
      const orderItemsData: { productId: string; quantity: number; unitPriceINR: number }[] = [];

      for (const item of items) {
        const product = await tx.product.findUnique({ where: { id: item.productId } });
        if (!product) throw ApiError.notFound(`Product ${item.productId} not found`);
        if (product.status !== 'ACTIVE') {
          throw ApiError.badRequest(`Product "${product.name}" is not currently available`);
        }
        if (product.stockQty < item.quantity) {
          throw ApiError.badRequest(`Insufficient stock for "${product.name}" (only ${product.stockQty} left)`);
        }

        const unitPrice = Number(product.priceINR);
        totalAmount += unitPrice * item.quantity;
        orderItemsData.push({ productId: item.productId, quantity: item.quantity, unitPriceINR: unitPrice });

        await tx.product.update({
          where: { id: item.productId },
          data: {
            stockQty: { decrement: item.quantity },
            ...(product.stockQty - item.quantity <= 0 ? { status: 'OUT_OF_STOCK' } : {}),
          },
        });
      }

      return tx.marketplaceOrder.create({
        data: {
          buyerId,
          shippingAddress,
          totalAmount,
          items: { create: orderItemsData },
        },
        include: { items: true },
      });
    });
  }

  async listMyOrders(buyerId: string) {
    return prisma.marketplaceOrder.findMany({
      where: { buyerId },
      include: { items: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Orders containing at least one of this seller's products. */
  async listOrdersForSeller(sellerId: string) {
    return prisma.marketplaceOrder.findMany({
      where: { items: { some: { product: { sellerId } } } },
      include: { items: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOrder(orderId: string, userId: string, userRole: string) {
    const order = await prisma.marketplaceOrder.findUnique({
      where: { id: orderId },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw ApiError.notFound('Order not found');

    const isSeller = order.items.some((i: { product: { sellerId: string } }) => i.product.sellerId === userId);
    if (order.buyerId !== userId && !isSeller && userRole !== 'ADMIN') {
      throw ApiError.forbidden('You do not have access to this order');
    }
    return order;
  }

  async updateOrderStatus(orderId: string, sellerId: string, userRole: string, status: 'CONFIRMED' | 'SHIPPED' | 'DELIVERED') {
    const order = await prisma.marketplaceOrder.findUnique({
      where: { id: orderId },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw ApiError.notFound('Order not found');

    const isSeller = order.items.some((i: { product: { sellerId: string } }) => i.product.sellerId === sellerId);
    if (!isSeller && userRole !== 'ADMIN') {
      throw ApiError.forbidden('Only a seller on this order (or an admin) can update its status');
    }
    if (order.status === 'CANCELLED') {
      throw ApiError.badRequest('Cannot update a cancelled order');
    }

    return prisma.marketplaceOrder.update({ where: { id: orderId }, data: { status } });
  }

  /** Cancels an order and restores stock — buyer or admin only. */
  async cancelOrder(orderId: string, userId: string, userRole: string, reason: string) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const order = await tx.marketplaceOrder.findUnique({ where: { id: orderId }, include: { items: true } });
      if (!order) throw ApiError.notFound('Order not found');
      if (order.buyerId !== userId && userRole !== 'ADMIN') {
        throw ApiError.forbidden('Only the buyer or an admin can cancel this order');
      }
      if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
        throw ApiError.badRequest(`Cannot cancel an order that is already ${order.status.toLowerCase()}`);
      }

      for (const item of order.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stockQty: { increment: item.quantity }, status: 'ACTIVE' },
        });
      }

      return tx.marketplaceOrder.update({
        where: { id: orderId },
        data: { status: 'CANCELLED', cancelReason: reason },
      });
    });
  }
}

export const marketplaceService = new MarketplaceService();
