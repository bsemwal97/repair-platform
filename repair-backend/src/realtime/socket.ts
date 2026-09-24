import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt';
import { assertBookingParticipant } from '../utils/bookingAccess';
import { logger } from '../utils/logger';
import { env } from '../config/env';

/**
 * Real-time layer for chat, additive to the existing REST endpoints — the
 * REST API (POST /chat/bookings/:id/messages, GET .../messages) remains the
 * source of truth and works with or without a socket connection; this only
 * pushes a live event to anyone already connected to the booking's room so
 * clients aren't stuck polling. Consistent with every other cross-cutting
 * piece of infrastructure in this project (cache, queues): the socket layer
 * is a lazy singleton and every emit is best-effort — a failure here must
 * never break the underlying HTTP request that triggered it.
 */

let io: SocketIOServer | null = null;

function bookingRoom(bookingId: string): string {
  return `booking:${bookingId}`;
}

/** Called once from server.ts after the HTTP server is created. */
export function initSocketIO(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: { origin: env.CORS_ORIGIN, credentials: true },
  });

  // Authenticate the handshake once, up front — every event on an
  // authenticated socket already has req.user-equivalent context, mirroring
  // how the `authenticate` HTTP middleware attaches req.user once per request.
  io.use((socket: Socket, next) => {
    try {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) throw new Error('Missing auth token');
      const payload = verifyAccessToken(token);
      socket.data.userId = payload.sub;
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string;

    // Client asks to join a specific booking's room — verified server-side
    // via the same participant check the REST chat endpoints use, so a
    // socket can never listen in on a booking it isn't part of.
    socket.on('join-booking', async (bookingId: string, ack?: (result: { ok: boolean; error?: string }) => void) => {
      try {
        await assertBookingParticipant(bookingId, userId);
        socket.join(bookingRoom(bookingId));
        ack?.({ ok: true });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Could not join booking' });
      }
    });

    socket.on('leave-booking', (bookingId: string) => {
      socket.leave(bookingRoom(bookingId));
    });
  });

  logger.info('Socket.io real-time layer initialized');
  return io;
}

/**
 * Pushes an event to everyone currently connected to a booking's room.
 * Silently no-ops if the socket layer was never initialized (e.g. in tests,
 * or if server startup is customized) — real-time delivery is a nice-to-have
 * on top of the REST API's polling fallback, never a hard dependency.
 */
export function emitToBooking(bookingId: string, event: string, payload: unknown): void {
  if (!io) return;
  try {
    io.to(bookingRoom(bookingId)).emit(event, payload);
  } catch (err) {
    logger.warn('Socket emit failed (clients fall back to REST polling)', {
      bookingId,
      event,
      error: err instanceof Error ? err.message : err,
    });
  }
}

/** Closes all socket connections and the server. Called from server.ts's shutdown sequence. */
export async function closeSocketIO(): Promise<void> {
  if (!io) return;
  await new Promise<void>((resolve) => io!.close(() => resolve()));
  io = null;
}
