import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { getSafetyScanQueueStatus } from '../../queues/safetyCheck.queue';
import { AccountStatus, Role, ProductStatus } from '@prisma/client';

export class AdminService {
  // ---- User Management ----

  async listUsers(role?: Role, status?: AccountStatus, search?: string) {
    return prisma.user.findMany({
      where: {
        ...(role ? { role } : {}),
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: {
        id: true,
        fullName: true,
        phone: true,
        email: true,
        role: true,
        status: true,
        emailVerified: true,
        phoneVerified: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async updateUserStatus(adminId: string, userId: string, status: AccountStatus, reason?: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User not found');
    if (user.role === 'ADMIN') throw ApiError.forbidden('Cannot change status of another admin account');

    const updated = await prisma.user.update({ where: { id: userId }, data: { status } });

    await prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_UPDATE_USER_STATUS',
        metadata: { targetUserId: userId, newStatus: status, reason },
      },
    });

    return updated;
  }

  // ---- KYC Approval Queue ----

  /** All pending KYC documents across every user — the admin review queue. */
  async listPendingKyc() {
    return prisma.kycDocument.findMany({
      where: { status: 'PENDING' },
      select: {
        id: true,
        userId: true,
        docType: true,
        last4: true,
        fileUrl: true,
        createdAt: true,
        user: { select: { fullName: true, phone: true, role: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ---- Marketplace Moderation ----

  /**
   * Lists ALL products regardless of status — unlike the public search
   * endpoint (which only returns ACTIVE listings) or the seller's own
   * listing endpoint (which is scoped to one seller). This is what lets
   * an admin find and reactivate a DELISTED or OUT_OF_STOCK product,
   * which moderateProduct alone can't do since it requires already
   * knowing the product ID.
   */
  async listAllProducts(status?: ProductStatus, search?: string) {
    return prisma.product.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      include: { seller: { select: { fullName: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /** Admin can moderate ANY product regardless of seller — unlike the seller-scoped update endpoint. */
  async moderateProduct(adminId: string, productId: string, status: ProductStatus, reason?: string) {
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw ApiError.notFound('Product not found');

    const updated = await prisma.product.update({ where: { id: productId }, data: { status } });

    await prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_MODERATE_PRODUCT',
        metadata: { productId, newStatus: status, reason },
      },
    });

    return updated;
  }

  // ---- Safety / Emergency Dashboard ----

  async listActiveSosAlerts() {
    return prisma.sosAlert.findMany({
      where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } },
      include: {
        booking: { select: { id: true, category: true, addressText: true, customerId: true, primaryWorkerId: true } },
        triggeredByUser: { select: { fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ---- Earnings / Reports ----

  async getEarningsReport() {
    const [held, released, refunded, pending] = await Promise.all([
      prisma.payment.aggregate({ where: { status: 'HELD' }, _sum: { amount: true }, _count: true }),
      prisma.payment.aggregate({ where: { status: 'RELEASED' }, _sum: { amount: true }, _count: true }),
      prisma.payment.aggregate({ where: { status: 'REFUNDED' }, _sum: { amount: true }, _count: true }),
      prisma.payment.aggregate({ where: { status: 'PENDING' }, _sum: { amount: true }, _count: true }),
    ]);

    return {
      held: { totalINR: Number(held._sum.amount ?? 0), count: held._count },
      released: { totalINR: Number(released._sum.amount ?? 0), count: released._count },
      refunded: { totalINR: Number(refunded._sum.amount ?? 0), count: refunded._count },
      pending: { totalINR: Number(pending._sum.amount ?? 0), count: pending._count },
    };
  }

  // ---- Analytics ----

  async getPlatformOverview() {
    const [
      totalUsers,
      totalWorkers,
      verifiedWorkers,
      totalBookings,
      bookingsByStatus,
      activeSosCount,
      pendingKycCount,
      totalProducts,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: 'WORKER' } }),
      prisma.workerProfile.count({ where: { kycStatus: 'VERIFIED' } }),
      prisma.booking.count(),
      prisma.booking.groupBy({ by: ['status'], _count: true }),
      prisma.sosAlert.count({ where: { status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } } }),
      prisma.kycDocument.count({ where: { status: 'PENDING' } }),
      prisma.product.count({ where: { status: 'ACTIVE' } }),
    ]);

    return {
      totalUsers,
      totalWorkers,
      verifiedWorkers,
      totalBookings,
      bookingsByStatus: bookingsByStatus.map((b: { status: string; _count: number }) => ({
        status: b.status,
        count: b._count,
      })),
      activeSosCount,
      pendingKycCount,
      totalActiveProducts: totalProducts,
    };
  }

  async getBookingsByCategoryReport() {
    const results = await prisma.booking.groupBy({
      by: ['category'],
      _count: true,
      _sum: { finalCost: true },
    });

    return results.map((r: { category: string; _count: number; _sum: { finalCost: unknown } }) => ({
      category: r.category,
      bookingCount: r._count,
      totalRevenueINR: Number(r._sum.finalCost ?? 0),
    }));
  }

  // ---- System / Queue Observability ----

  async getQueueStatus() {
    const safetyScan = await getSafetyScanQueueStatus();
    return { safetyScan };
  }
}

export const adminService = new AdminService();
