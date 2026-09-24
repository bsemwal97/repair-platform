const mockIoInstance = {
  use: jest.fn(),
  on: jest.fn(),
  to: jest.fn(),
  close: jest.fn(),
};
const mockEmit = jest.fn();
mockIoInstance.to.mockReturnValue({ emit: mockEmit });

const MockServer = jest.fn().mockImplementation(() => mockIoInstance);

jest.mock('socket.io', () => ({
  Server: MockServer,
}));

jest.mock('../../utils/jwt', () => ({
  verifyAccessToken: jest.fn(),
}));

jest.mock('../../utils/bookingAccess', () => ({
  assertBookingParticipant: jest.fn(),
}));

jest.mock('../../utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

jest.mock('../../config/env', () => ({
  env: { CORS_ORIGIN: 'http://localhost:5173' },
}));

import { verifyAccessToken } from '../../utils/jwt';
import { assertBookingParticipant } from '../../utils/bookingAccess';
import { logger } from '../../utils/logger';
import * as socketModule from '../socket';

const mockVerifyAccessToken = verifyAccessToken as jest.Mock;
const mockAssertParticipant = assertBookingParticipant as jest.Mock;

// ---- Group A: behavior before initSocketIO has ever been called on THIS
// statically-imported module instance. Must run before the "initialized"
// group below calls socketModule.initSocketIO(), since that sets shared
// module-level singleton state for the rest of the file. ----
describe('socket.ts — before initSocketIO has ever been called', () => {
  it('emitToBooking does not throw and touches nothing', () => {
    expect(() => socketModule.emitToBooking('booking-1', 'new-message', { foo: 'bar' })).not.toThrow();
    expect(mockIoInstance.to).not.toHaveBeenCalled();
  });

  it('closeSocketIO resolves without throwing and without calling io.close', async () => {
    await expect(socketModule.closeSocketIO()).resolves.toBeUndefined();
    expect(mockIoInstance.close).not.toHaveBeenCalled();
  });
});

// ---- Group B onward: initialized state, shared singleton on socketModule ----
describe('socket.ts — initialized', () => {
  let authMiddleware: (socket: unknown, next: (err?: Error) => void) => void;
  let connectionHandler: (socket: unknown) => void;
  let serverConstructorArgs: unknown[];

  beforeAll(() => {
    const fakeHttpServer = {};
    socketModule.initSocketIO(fakeHttpServer as never);

    authMiddleware = mockIoInstance.use.mock.calls[0][0];
    connectionHandler = mockIoInstance.on.mock.calls.find((c: unknown[]) => c[0] === 'connection')[1];
    serverConstructorArgs = MockServer.mock.calls[0];
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockIoInstance.to.mockReturnValue({ emit: mockEmit });
  });

  describe('initSocketIO', () => {
    it('constructs the Server with the configured CORS origin', () => {
      expect(serverConstructorArgs[1]).toEqual(
        expect.objectContaining({ cors: expect.objectContaining({ origin: 'http://localhost:5173', credentials: true }) })
      );
    });

    it('registers an auth middleware and a connection handler', () => {
      expect(authMiddleware).toEqual(expect.any(Function));
      expect(connectionHandler).toEqual(expect.any(Function));
    });
  });

  describe('auth middleware (io.use)', () => {
    function fakeSocket(token?: string) {
      return { handshake: { auth: { token } }, data: {} as { userId?: string } };
    }

    it('rejects a connection with no token', () => {
      const next = jest.fn();
      const socket = fakeSocket(undefined);

      authMiddleware(socket, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(next.mock.calls[0][0].message).toBe('Unauthorized');
      expect(socket.data.userId).toBeUndefined();
    });

    it('rejects a connection with an invalid/expired token', () => {
      mockVerifyAccessToken.mockImplementation(() => {
        throw new Error('jwt expired');
      });
      const next = jest.fn();

      authMiddleware(fakeSocket('bad-token'), next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      expect(next.mock.calls[0][0].message).toBe('Unauthorized');
    });

    it('accepts a valid token and attaches the user id to socket.data', () => {
      mockVerifyAccessToken.mockReturnValue({ sub: 'user-42', role: 'CUSTOMER', phone: '9876543210' });
      const next = jest.fn();
      const socket = fakeSocket('good-token');

      authMiddleware(socket, next);

      expect(next).toHaveBeenCalledWith(); // called with no error
      expect(socket.data.userId).toBe('user-42');
    });
  });

  describe('connection handler — join-booking / leave-booking', () => {
    function fakeConnectedSocket(userId: string) {
      const handlers: Record<string, (...args: unknown[]) => unknown> = {};
      return {
        data: { userId },
        join: jest.fn(),
        leave: jest.fn(),
        on: jest.fn((event: string, cb: (...args: unknown[]) => unknown) => {
          handlers[event] = cb;
        }),
        _handlers: handlers,
      };
    }

    it('joins the booking room when the user is a verified participant', async () => {
      mockAssertParticipant.mockResolvedValue({ id: 'booking-1' });
      const socket = fakeConnectedSocket('user-1');
      connectionHandler(socket);
      const ack = jest.fn();

      await socket._handlers['join-booking']('booking-1', ack);

      expect(mockAssertParticipant).toHaveBeenCalledWith('booking-1', 'user-1');
      expect(socket.join).toHaveBeenCalledWith('booking:booking-1');
      expect(ack).toHaveBeenCalledWith({ ok: true });
    });

    it('does not join the room and acks an error when the user is not a participant', async () => {
      mockAssertParticipant.mockRejectedValue(new Error('You are not part of this booking'));
      const socket = fakeConnectedSocket('stranger');
      connectionHandler(socket);
      const ack = jest.fn();

      await socket._handlers['join-booking']('booking-1', ack);

      expect(socket.join).not.toHaveBeenCalled();
      expect(ack).toHaveBeenCalledWith({ ok: false, error: 'You are not part of this booking' });
    });

    it('does not throw when no ack callback is provided', async () => {
      mockAssertParticipant.mockResolvedValue({ id: 'booking-1' });
      const socket = fakeConnectedSocket('user-1');
      connectionHandler(socket);

      await expect(socket._handlers['join-booking']('booking-1', undefined)).resolves.toBeUndefined();
    });

    it('leaves the booking room on leave-booking', () => {
      const socket = fakeConnectedSocket('user-1');
      connectionHandler(socket);

      socket._handlers['leave-booking']('booking-1');

      expect(socket.leave).toHaveBeenCalledWith('booking:booking-1');
    });
  });

  describe('emitToBooking', () => {
    it('emits the event to the booking room', () => {
      socketModule.emitToBooking('booking-1', 'new-message', { id: 'msg-1' });

      expect(mockIoInstance.to).toHaveBeenCalledWith('booking:booking-1');
      expect(mockEmit).toHaveBeenCalledWith('new-message', { id: 'msg-1' });
    });

    it('logs a warning and does not throw if the underlying emit fails', () => {
      mockIoInstance.to.mockImplementationOnce(() => {
        throw new Error('socket layer exploded');
      });

      expect(() => socketModule.emitToBooking('booking-1', 'new-message', {})).not.toThrow();
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('Socket emit failed'),
        expect.objectContaining({ bookingId: 'booking-1', event: 'new-message' })
      );
    });
  });

  describe('closeSocketIO', () => {
    it('closes the io server and clears the singleton so a later emit no-ops', async () => {
      mockIoInstance.close.mockImplementation((cb: () => void) => cb());

      await socketModule.closeSocketIO();
      jest.clearAllMocks();
      mockIoInstance.to.mockReturnValue({ emit: mockEmit });
      socketModule.emitToBooking('booking-1', 'new-message', {});

      expect(mockIoInstance.to).not.toHaveBeenCalled();
    });
  });
});
