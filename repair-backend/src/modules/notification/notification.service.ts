import { prisma } from '../../config/database';
import { pushProvider } from '../../utils/notificationProviders';
import { NotificationType, Prisma } from '@prisma/client';

export class NotificationService {
  /**
   * Internal API used by other modules (booking, payment, safety, marketplace)
   * to create an in-app notification and fire a push alongside it.
   * Not exposed as its own public write endpoint — only read/mark-read are public.
   */
  async notify(
    userId: string,
    type: NotificationType,
    title: string,
    body: string,
    metadata?: Prisma.InputJsonValue
  ) {
    const notification = await prisma.notification.create({
      data: {
        userId,
        type,
        title,
        body,
        metadata,
      },
    });

    await pushProvider.send(userId, title, body);

    return notification;
  }

  async listForUser(userId: string, unreadOnly?: boolean) {
    return prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { readAt: null } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async markRead(userId: string, notificationId: string) {
    const notification = await prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
      },
    });

    if (!notification) return null;

    return prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async markAllRead(userId: string) {
    return prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });
  }

  async unreadCount(userId: string) {
    return prisma.notification.count({
      where: {
        userId,
        readAt: null,
      },
    });
  }
}

export const notificationService = new NotificationService();