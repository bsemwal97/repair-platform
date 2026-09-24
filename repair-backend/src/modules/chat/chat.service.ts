import { prisma } from '../../config/database';
import { assertBookingParticipant as assertParticipant } from '../../utils/bookingAccess';
import { notificationService } from '../notification/notification.service';
import { emitToBooking } from '../../realtime/socket';
import { MessageType } from '@prisma/client';

export class ChatService {
  /** Gets (or lazily creates) the single chat thread for a booking. */
  async getOrCreateThread(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);

    return prisma.chatThread.upsert({
      where: { bookingId },
      create: { bookingId },
      update: {},
    });
  }

  async sendMessage(bookingId: string, senderId: string, type: MessageType, content: string) {
    const booking = await assertParticipant(bookingId, senderId);
    const thread = await this.getOrCreateThread(bookingId, senderId);

    const message = await prisma.chatMessage.create({
      data: { threadId: thread.id, senderId, type, content },
    });

    // Real-time push to anyone connected to this booking's room (e.g. the
    // recipient already has the chat open) — best-effort, never blocks or
    // fails the send if no one's connected. REST GET .../messages remains
    // the source of truth for anyone who polls instead.
    emitToBooking(bookingId, 'new-message', message);

    // Notify the other party (customer <-> primary worker) of the new message.
    const recipientId = booking.customerId === senderId ? booking.primaryWorkerId : booking.customerId;
    if (recipientId) {
      await notificationService.notify(
        recipientId,
        'CHAT_MESSAGE',
        'New message',
        type === 'TEXT' ? content.slice(0, 100) : `Sent a ${type.toLowerCase().replace('_', ' ')}`,
        { bookingId }
      );
    }

    return message;
  }

  async listMessages(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    const thread = await prisma.chatThread.findUnique({ where: { bookingId } });
    if (!thread) return [];

    return prisma.chatMessage.findMany({
      where: { threadId: thread.id },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Marks all messages NOT sent by the caller as read (typical "open chat" behavior). */
  async markThreadRead(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    const thread = await prisma.chatThread.findUnique({ where: { bookingId } });
    if (!thread) return { updated: 0 };

    const result = await prisma.chatMessage.updateMany({
      where: { threadId: thread.id, senderId: { not: userId }, readAt: null },
      data: { readAt: new Date() },
    });

    if (result.count > 0) {
      emitToBooking(bookingId, 'messages-read', { bookingId, readBy: userId, count: result.count });
    }

    return { updated: result.count };
  }
}

export const chatService = new ChatService();
