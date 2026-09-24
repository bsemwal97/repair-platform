jest.mock('../../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
    chatThread: { upsert: jest.fn(), findUnique: jest.fn() },
    chatMessage: { create: jest.fn(), findMany: jest.fn(), updateMany: jest.fn() },
  },
}));

jest.mock('../../notification/notification.service', () => ({
  notificationService: { notify: jest.fn() },
}));

jest.mock('../../../realtime/socket', () => ({
  emitToBooking: jest.fn(),
}));

import { prisma } from '../../../config/database';
import { notificationService } from '../../notification/notification.service';
import { emitToBooking } from '../../../realtime/socket';
import { chatService } from '../chat.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockNotify = notificationService.notify as jest.Mock;
const mockEmit = emitToBooking as jest.Mock;

const baseBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  workers: [],
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ChatService — participant access control', () => {
  it('rejects a stranger from reading a booking thread (IDOR check)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(chatService.listMessages('booking-1', 'random-stranger')).rejects.toThrow(
      /not part of this booking/i
    );
  });

  it('rejects a stranger from sending a message', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(chatService.sendMessage('booking-1', 'random-stranger', 'TEXT', 'hi')).rejects.toThrow(
      /not part of this booking/i
    );
  });

  it('allows an assigned team-member worker (not just the primary worker)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(
      baseBooking({ primaryWorkerId: 'lead-1', workers: [{ workerId: 'assistant-1' }] })
    );
    mockPrisma.chatThread.findUnique.mockResolvedValue(null);

    await expect(chatService.listMessages('booking-1', 'assistant-1')).resolves.toEqual([]);
  });

  it('throws 404 when the booking does not exist', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(null);

    await expect(chatService.listMessages('missing-booking', 'customer-1')).rejects.toThrow(/not found/i);
  });
});

describe('ChatService.sendMessage', () => {
  it('notifies the primary worker when the customer sends a message', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.upsert.mockResolvedValue({ id: 'thread-1', bookingId: 'booking-1' });
    mockPrisma.chatMessage.create.mockResolvedValue({ id: 'msg-1', senderId: 'customer-1', type: 'TEXT', content: 'hello' });

    await chatService.sendMessage('booking-1', 'customer-1', 'TEXT', 'hello');

    expect(mockNotify).toHaveBeenCalledWith('worker-1', 'CHAT_MESSAGE', 'New message', 'hello', { bookingId: 'booking-1' });
    expect(mockEmit).toHaveBeenCalledWith('booking-1', 'new-message', { id: 'msg-1', senderId: 'customer-1', type: 'TEXT', content: 'hello' });
  });

  it('notifies the customer when the worker sends a message', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.upsert.mockResolvedValue({ id: 'thread-1', bookingId: 'booking-1' });
    mockPrisma.chatMessage.create.mockResolvedValue({ id: 'msg-2', senderId: 'worker-1', type: 'TEXT', content: 'omw' });

    await chatService.sendMessage('booking-1', 'worker-1', 'TEXT', 'omw');

    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'CHAT_MESSAGE', 'New message', 'omw', { bookingId: 'booking-1' });
  });

  it('does not attempt to notify when no primary worker is assigned yet', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ primaryWorkerId: null }));
    mockPrisma.chatThread.upsert.mockResolvedValue({ id: 'thread-1', bookingId: 'booking-1' });
    mockPrisma.chatMessage.create.mockResolvedValue({ id: 'msg-3' });

    await chatService.sendMessage('booking-1', 'customer-1', 'TEXT', 'hello?');

    expect(mockNotify).not.toHaveBeenCalled();
  });

  it('uses a generic descriptor (not the raw content) as the notification body for non-text message types', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.upsert.mockResolvedValue({ id: 'thread-1', bookingId: 'booking-1' });
    mockPrisma.chatMessage.create.mockResolvedValue({ id: 'msg-4' });

    await chatService.sendMessage('booking-1', 'customer-1', 'VOICE_NOTE', 'https://cdn.example.com/note.mp3');

    expect(mockNotify).toHaveBeenCalledWith(
      'worker-1',
      'CHAT_MESSAGE',
      'New message',
      'Sent a voice note',
      { bookingId: 'booking-1' }
    );
  });

  it('truncates long text messages to 100 chars in the notification body', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.upsert.mockResolvedValue({ id: 'thread-1', bookingId: 'booking-1' });
    mockPrisma.chatMessage.create.mockResolvedValue({ id: 'msg-5' });
    const longText = 'a'.repeat(200);

    await chatService.sendMessage('booking-1', 'customer-1', 'TEXT', longText);

    const notifiedBody = mockNotify.mock.calls[0][3];
    expect(notifiedBody.length).toBe(100);
  });
});

describe('ChatService.listMessages', () => {
  it('returns an empty array when no thread has been created yet (no messages sent)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue(null);

    const result = await chatService.listMessages('booking-1', 'customer-1');

    expect(result).toEqual([]);
    expect(mockPrisma.chatMessage.findMany).not.toHaveBeenCalled();
  });

  it('returns messages ordered oldest-first once a thread exists', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue({ id: 'thread-1' });
    mockPrisma.chatMessage.findMany.mockResolvedValue([{ id: 'msg-1' }, { id: 'msg-2' }]);

    const result = await chatService.listMessages('booking-1', 'customer-1');

    expect(result).toHaveLength(2);
    expect(mockPrisma.chatMessage.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'asc' } })
    );
  });
});

describe('ChatService.markThreadRead', () => {
  it('only marks messages NOT sent by the caller as read (does not mark your own messages read)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue({ id: 'thread-1' });
    mockPrisma.chatMessage.updateMany.mockResolvedValue({ count: 3 });

    const result = await chatService.markThreadRead('booking-1', 'customer-1');

    expect(result).toEqual({ updated: 3 });
    expect(mockPrisma.chatMessage.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ senderId: { not: 'customer-1' }, readAt: null }),
      })
    );
  });

  it('emits a real-time read-receipt event when messages were actually marked read', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue({ id: 'thread-1' });
    mockPrisma.chatMessage.updateMany.mockResolvedValue({ count: 2 });

    await chatService.markThreadRead('booking-1', 'customer-1');

    expect(mockEmit).toHaveBeenCalledWith('booking-1', 'messages-read', {
      bookingId: 'booking-1',
      readBy: 'customer-1',
      count: 2,
    });
  });

  it('does not emit a read-receipt event when nothing was unread', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue({ id: 'thread-1' });
    mockPrisma.chatMessage.updateMany.mockResolvedValue({ count: 0 });

    await chatService.markThreadRead('booking-1', 'customer-1');

    expect(mockEmit).not.toHaveBeenCalled();
  });

  it('returns { updated: 0 } without querying messages when no thread exists yet', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.chatThread.findUnique.mockResolvedValue(null);

    const result = await chatService.markThreadRead('booking-1', 'customer-1');

    expect(result).toEqual({ updated: 0 });
    expect(mockPrisma.chatMessage.updateMany).not.toHaveBeenCalled();
  });
});
