import { prisma } from '../config/database';
import { ApiError } from './ApiError';

/**
 * Confirms the given user is a participant on the booking (customer, primary
 * worker, or an assigned team member) and returns the booking record.
 * Throws 404 if the booking doesn't exist, 403 if the user isn't part of it.
 *
 * Shared by every module that scopes access to "am I on this job": chat,
 * tracking, safety, and the realtime socket layer all had byte-identical
 * copies of this check before it was extracted here.
 */
export async function assertBookingParticipant(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { workers: true },
  });
  if (!booking) throw ApiError.notFound('Booking not found');

  const isParticipant =
    booking.customerId === userId ||
    booking.primaryWorkerId === userId ||
    booking.workers.some((w: { workerId: string }) => w.workerId === userId);

  if (!isParticipant) throw ApiError.forbidden('You are not part of this booking');
  return booking;
}
