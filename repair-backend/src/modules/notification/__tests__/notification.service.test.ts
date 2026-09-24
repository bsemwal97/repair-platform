jest.mock('../../../config/database', () => ({
  prisma: {
    notification: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn(),
    },
  },
}));

jest.mock('../../../utils/notificationProviders', () => ({
  pushProvider: { send: jest.fn() },
  smsProvider: { send: jest.fn() },
  emailProvider: { send: jest.fn() },
  callProvider: { place: jest.fn() },
}));

import { prisma } from '../../../config/database';
import { pushProvider } from '../../../utils/notificationProviders';
import { notificationService } from '../notification.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockPush = pushProvider.send as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('NotificationService.notify', () => {
  it('creates a DB record and fires a push notification with the same title/body', async () => {
    mockPrisma.notification.create.mockResolvedValue({ id: 'notif-1', userId: 'user-1', type: 'BOOKING' });

    await notificationService.notify('user-1', 'BOOKING', 'Booking accepted', 'A worker accepted your job.', {
      bookingId: 'b-1',
    });

    expect(mockPrisma.notification.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', type: 'BOOKING', title: 'Booking accepted', body: 'A worker accepted your job.', metadata: { bookingId: 'b-1' } },
    });
    expect(mockPush).toHaveBeenCalledWith('user-1', 'Booking accepted', 'A worker accepted your job.');
  });
});

describe('NotificationService.listForUser', () => {
  it('filters to unread-only when requested', async () => {
    mockPrisma.notification.findMany.mockResolvedValue([]);

    await notificationService.listForUser('user-1', true);

    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', readAt: null } })
    );
  });

  it('does not filter by readAt when unreadOnly is not requested', async () => {
    mockPrisma.notification.findMany.mockResolvedValue([]);

    await notificationService.listForUser('user-1');

    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' } })
    );
  });
});

describe('NotificationService.markRead', () => {
  it('returns null (does not throw) when the notification does not belong to the user (IDOR-safe no-op)', async () => {
    mockPrisma.notification.findFirst.mockResolvedValue(null);

    const result = await notificationService.markRead('user-1', 'someone-elses-notif');

    expect(result).toBeNull();
    expect(mockPrisma.notification.update).not.toHaveBeenCalled();
  });

  it('marks the notification read when it belongs to the requesting user', async () => {
    mockPrisma.notification.findFirst.mockResolvedValue({ id: 'notif-1', userId: 'user-1' });
    mockPrisma.notification.update.mockResolvedValue({ id: 'notif-1', readAt: new Date() });

    const result = await notificationService.markRead('user-1', 'notif-1');

    expect(result?.readAt).toBeDefined();
  });
});

describe('NotificationService.markAllRead / unreadCount', () => {
  it('scopes markAllRead to only the requesting user\'s unread notifications', async () => {
    mockPrisma.notification.updateMany.mockResolvedValue({ count: 5 });

    await notificationService.markAllRead('user-1');

    expect(mockPrisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', readAt: null },
      data: { readAt: expect.any(Date) },
    });
  });

  it('scopes unreadCount to only the requesting user', async () => {
    mockPrisma.notification.count.mockResolvedValue(7);

    const count = await notificationService.unreadCount('user-1');

    expect(count).toBe(7);
    expect(mockPrisma.notification.count).toHaveBeenCalledWith({ where: { userId: 'user-1', readAt: null } });
  });
});
