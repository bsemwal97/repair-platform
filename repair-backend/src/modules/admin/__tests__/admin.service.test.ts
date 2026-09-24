jest.mock('../../../config/database', () => ({
  prisma: {
    user: { findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn(), count: jest.fn() },
    auditLog: { create: jest.fn() },
    kycDocument: { findMany: jest.fn(), count: jest.fn() },
    product: { findUnique: jest.fn(), update: jest.fn(), count: jest.fn(), findMany: jest.fn() },
    sosAlert: { findMany: jest.fn(), count: jest.fn() },
    payment: { aggregate: jest.fn() },
    workerProfile: { count: jest.fn() },
    booking: { count: jest.fn(), groupBy: jest.fn() },
  },
}));

jest.mock('../../../queues/safetyCheck.queue', () => ({
  getSafetyScanQueueStatus: jest.fn(),
}));

import { prisma } from '../../../config/database';
import { getSafetyScanQueueStatus } from '../../../queues/safetyCheck.queue';
import { adminService } from '../admin.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockGetQueueStatus = getSafetyScanQueueStatus as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AdminService.updateUserStatus', () => {
  it('throws 404 when the target user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(adminService.updateUserStatus('admin-1', 'missing-user', 'SUSPENDED')).rejects.toThrow(
      /not found/i
    );
  });

  it('refuses to change the status of another admin account (privilege-escalation guard)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'other-admin', role: 'ADMIN' });

    await expect(adminService.updateUserStatus('admin-1', 'other-admin', 'BANNED')).rejects.toThrow(
      /cannot change status of another admin/i
    );
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('updates status and writes an audit log entry recording who did it and why', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', role: 'CUSTOMER' });
    mockPrisma.user.update.mockResolvedValue({ id: 'user-1', status: 'SUSPENDED' });

    await adminService.updateUserStatus('admin-1', 'user-1', 'SUSPENDED', 'Repeated no-shows');

    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: 'user-1' }, data: { status: 'SUSPENDED' } });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: {
        userId: 'admin-1',
        action: 'ADMIN_UPDATE_USER_STATUS',
        metadata: { targetUserId: 'user-1', newStatus: 'SUSPENDED', reason: 'Repeated no-shows' },
      },
    });
  });
});

describe('AdminService.listUsers', () => {
  it('builds an OR search clause across fullName/phone/email when search is provided', async () => {
    mockPrisma.user.findMany.mockResolvedValue([]);

    await adminService.listUsers(undefined, undefined, 'bhaskar');

    const callArgs = mockPrisma.user.findMany.mock.calls[0][0];
    expect(callArgs.where.OR).toHaveLength(3);
  });

  it('never selects passwordHash in the admin user list', async () => {
    mockPrisma.user.findMany.mockResolvedValue([]);

    await adminService.listUsers();

    const callArgs = mockPrisma.user.findMany.mock.calls[0][0];
    expect(callArgs.select).not.toHaveProperty('passwordHash');
  });
});

describe('AdminService.listAllProducts', () => {
  it('lists products with no status filter by default — unlike the public search endpoint', async () => {
    mockPrisma.product.findMany.mockResolvedValue([{ id: 'prod-1', status: 'DELISTED' }]);

    await adminService.listAllProducts();

    const queryArgs = mockPrisma.product.findMany.mock.calls[0][0];
    expect(queryArgs.where).not.toHaveProperty('status');
  });

  it('filters by status when one is provided, so an admin can find delisted products to reactivate', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await adminService.listAllProducts('DELISTED');

    const queryArgs = mockPrisma.product.findMany.mock.calls[0][0];
    expect(queryArgs.where).toMatchObject({ status: 'DELISTED' });
  });

  it('filters by a case-insensitive name search when provided', async () => {
    mockPrisma.product.findMany.mockResolvedValue([]);

    await adminService.listAllProducts(undefined, 'drill');

    const queryArgs = mockPrisma.product.findMany.mock.calls[0][0];
    expect(queryArgs.where).toMatchObject({ name: { contains: 'drill', mode: 'insensitive' } });
  });
});

describe('AdminService.moderateProduct', () => {
  it('throws 404 when the product does not exist', async () => {
    mockPrisma.product.findUnique.mockResolvedValue(null);

    await expect(adminService.moderateProduct('admin-1', 'missing-product', 'DELISTED')).rejects.toThrow(
      /not found/i
    );
  });

  it('can moderate a product regardless of which seller owns it, and logs the action', async () => {
    mockPrisma.product.findUnique.mockResolvedValue({ id: 'prod-1', sellerId: 'some-other-seller' });
    mockPrisma.product.update.mockResolvedValue({ id: 'prod-1', status: 'DELISTED' });

    await adminService.moderateProduct('admin-1', 'prod-1', 'DELISTED', 'Prohibited item');

    expect(mockPrisma.product.update).toHaveBeenCalledWith({ where: { id: 'prod-1' }, data: { status: 'DELISTED' } });
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ADMIN_MODERATE_PRODUCT' }),
      })
    );
  });
});

describe('AdminService.getEarningsReport', () => {
  it('defaults totalINR to 0 (not null/undefined) for statuses with no payments yet', async () => {
    mockPrisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }) // held
      .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }) // released
      .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }) // refunded
      .mockResolvedValueOnce({ _sum: { amount: null }, _count: 0 }); // pending

    const report = await adminService.getEarningsReport();

    expect(report.held).toEqual({ totalINR: 0, count: 0 });
    expect(report.released).toEqual({ totalINR: 0, count: 0 });
  });

  it('converts Prisma Decimal sums to plain numbers', async () => {
    mockPrisma.payment.aggregate
      .mockResolvedValueOnce({ _sum: { amount: 15000 }, _count: 12 })
      .mockResolvedValueOnce({ _sum: { amount: 50000 }, _count: 40 })
      .mockResolvedValueOnce({ _sum: { amount: 2000 }, _count: 3 })
      .mockResolvedValueOnce({ _sum: { amount: 500 }, _count: 1 });

    const report = await adminService.getEarningsReport();

    expect(report.held.totalINR).toBe(15000);
    expect(report.released.totalINR).toBe(50000);
  });
});

describe('AdminService.getPlatformOverview', () => {
  it('reshapes bookingsByStatus groupBy results into a clean {status, count} array', async () => {
    mockPrisma.user.count.mockResolvedValueOnce(100).mockResolvedValueOnce(30);
    mockPrisma.workerProfile.count.mockResolvedValue(20);
    mockPrisma.booking.count.mockResolvedValue(250);
    mockPrisma.booking.groupBy.mockResolvedValue([
      { status: 'COMPLETED', _count: 200 },
      { status: 'CANCELLED', _count: 50 },
    ]);
    mockPrisma.sosAlert.count.mockResolvedValue(2);
    mockPrisma.kycDocument.count.mockResolvedValue(5);
    mockPrisma.product.count.mockResolvedValue(80);

    const overview = await adminService.getPlatformOverview();

    expect(overview.bookingsByStatus).toEqual([
      { status: 'COMPLETED', count: 200 },
      { status: 'CANCELLED', count: 50 },
    ]);
    expect(overview.totalUsers).toBe(100);
    expect(overview.totalWorkers).toBe(30);
  });
});

describe('AdminService.getBookingsByCategoryReport', () => {
  it('defaults totalRevenueINR to 0 for categories with no finalCost recorded yet', async () => {
    mockPrisma.booking.groupBy.mockResolvedValue([{ category: 'Plumber', _count: 5, _sum: { finalCost: null } }]);

    const report = await adminService.getBookingsByCategoryReport();

    expect(report).toEqual([{ category: 'Plumber', bookingCount: 5, totalRevenueINR: 0 }]);
  });
});

describe('AdminService.getQueueStatus', () => {
  it('surfaces the safety-scan queue status as-is, including unreachable state', async () => {
    mockGetQueueStatus.mockResolvedValue({ reachable: false, error: 'Connection refused' });

    const status = await adminService.getQueueStatus();

    expect(status.safetyScan).toEqual({ reachable: false, error: 'Connection refused' });
  });

  it('surfaces healthy queue stats when Redis is reachable', async () => {
    mockGetQueueStatus.mockResolvedValue({
      reachable: true,
      isPaused: false,
      counts: { active: 0, waiting: 1, completed: 42, failed: 0, delayed: 0 },
      scheduledIntervalMs: 300000,
      nextRunAt: '2026-07-20T00:05:00.000Z',
    });

    const status = await adminService.getQueueStatus();

    expect(status.safetyScan.reachable).toBe(true);
    if (status.safetyScan.reachable) {
      expect(status.safetyScan.counts.completed).toBe(42);
    }
  });
});
