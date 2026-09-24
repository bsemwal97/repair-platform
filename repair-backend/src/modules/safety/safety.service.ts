import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { smsProvider, pushProvider, callProvider } from '../../utils/notificationProviders';
import { notificationService } from '../notification/notification.service';
import { assertBookingParticipant as assertParticipant } from '../../utils/bookingAccess';
import { EscalationLevel, SosTriggerType } from '@prisma/client';

const ESCALATION_ORDER: EscalationLevel[] = [
  'LEVEL_1_PUSH',
  'LEVEL_2_SMS',
  'LEVEL_3_CALL',
  'LEVEL_4_EMERGENCY_CONTACT',
  'LEVEL_5_POLICE_SUGGESTED',
];

// Thresholds — tune per real-world testing; kept as named constants for clarity.
const NO_RESPONSE_MINUTES = 20; // no check-in / ping for this long -> escalate
const GPS_STOPPED_MINUTES = 15; // no ping while job is IN_PROGRESS -> escalate
const OVERSTAY_MULTIPLIER = 1.5; // elapsed time > estimated * this -> escalate
const MIDNIGHT_START_HOUR = 0;
const MIDNIGHT_END_HOUR = 5;

export class SafetyService {
  // ---- SOS ----

  async triggerSos(
    bookingId: string,
    triggeredByUserId: string,
    triggeredBy: SosTriggerType,
    latitude?: number,
    longitude?: number,
    reason?: string
  ) {
    await assertParticipant(bookingId, triggeredByUserId);
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });

    const alert = await prisma.sosAlert.create({
      data: {
        bookingId,
        triggeredBy,
        triggeredByUserId,
        latitude,
        longitude,
        reason: reason || 'Manual SOS triggered',
        escalationLevel: 'LEVEL_1_PUSH',
      },
    });

    // Manual SOS jumps straight to notifying emergency contacts + suggesting police —
    // no need to wait through the automated escalation ladder.
    await this.notifyTrustedContacts(bookingId, `SOS triggered on an active Repair booking (${bookingId}).`);
    await prisma.sosAlert.update({
      where: { id: alert.id },
      data: { escalationLevel: 'LEVEL_5_POLICE_SUGGESTED', policeNotifiedSuggested: true },
    });

    if (booking) {
      const otherPartyId = booking.customerId === triggeredByUserId ? booking.primaryWorkerId : booking.customerId;
      if (otherPartyId) {
        await notificationService.notify(
          otherPartyId,
          'SAFETY_ALERT',
          'SOS Alert',
          'An SOS has been triggered on this booking. Emergency contacts have been notified.',
          { bookingId, alertId: alert.id }
        );
      }
    }

    return alert;
  }

  async acknowledge(alertId: string, userId: string) {
    const alert = await prisma.sosAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw ApiError.notFound('SOS alert not found');
    await assertParticipant(alert.bookingId, userId);

    return prisma.sosAlert.update({
      where: { id: alertId },
      data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() },
    });
  }

  async resolve(alertId: string, userId: string, status: 'RESOLVED' | 'FALSE_ALARM') {
    const alert = await prisma.sosAlert.findUnique({ where: { id: alertId } });
    if (!alert) throw ApiError.notFound('SOS alert not found');
    await assertParticipant(alert.bookingId, userId);

    return prisma.sosAlert.update({
      where: { id: alertId },
      data: { status, resolvedAt: new Date(), resolvedBy: userId },
    });
  }

  async listForBooking(bookingId: string, userId: string) {
    await assertParticipant(bookingId, userId);
    return prisma.sosAlert.findMany({ where: { bookingId }, orderBy: { createdAt: 'desc' } });
  }

  // ---- Trusted Contacts ----

  async addTrustedContact(userId: string, name: string, phone: string, relation?: string) {
    return prisma.trustedContact.create({ data: { userId, name, phone, relation } });
  }

  async listTrustedContacts(userId: string) {
    return prisma.trustedContact.findMany({ where: { userId } });
  }

  async removeTrustedContact(userId: string, contactId: string) {
    const contact = await prisma.trustedContact.findFirst({ where: { id: contactId, userId } });
    if (!contact) throw ApiError.notFound('Trusted contact not found');
    await prisma.trustedContact.delete({ where: { id: contactId } });
  }

  private async notifyTrustedContacts(bookingId: string, message: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return;

    const participantIds = [booking.customerId, booking.primaryWorkerId].filter(Boolean) as string[];
    const contacts = await prisma.trustedContact.findMany({ where: { userId: { in: participantIds } } });

    await Promise.all(contacts.map((c: { phone: string }) => smsProvider.send(c.phone, message)));
  }

  // ---- "Everything OK?" check-in, resets escalation on a positive response ----

  async checkIn(bookingId: string, userId: string, ok: boolean) {
    const booking = await assertParticipant(bookingId, userId);

    if (ok) {
      return prisma.jobTrackingSession.update({
        where: { bookingId },
        data: { lastCheckInAt: new Date(), currentEscalationLevel: null },
      });
    }

    // Explicit "not OK" response — treat as a self-reported SOS.
    return this.triggerSos(
      bookingId,
      userId,
      userId === booking.customerId ? 'CUSTOMER' : 'WORKER',
      undefined,
      undefined,
      'Check-in response: not OK'
    );
  }

  // ---- Automated safety monitoring engine ----
  //
  // Intended to run periodically (e.g. every 5 min, via a BullMQ/cron worker —
  // Redis is already in the stack) for every booking with an active tracking
  // session. Exposed here as a callable service method + an on-demand admin
  // endpoint so it can be tested without a scheduler wired up yet.
  async runSafetyCheck(bookingId: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.status !== 'IN_PROGRESS') return { escalated: false };

    const session = await prisma.jobTrackingSession.findUnique({ where: { bookingId } });
    if (!session || !session.monitoringActive) return { escalated: false };

    const now = Date.now();
    const reasons: string[] = [];

    if (session.jobStartAt && session.estimatedDurationMin) {
      const elapsedMin = (now - session.jobStartAt.getTime()) / 60000;
      if (elapsedMin > session.estimatedDurationMin * OVERSTAY_MULTIPLIER) {
        reasons.push('Worker has stayed significantly longer than the estimated job duration');
      }
    }

    if (session.jobStartAt) {
      const hour = session.jobStartAt.getHours();
      if (hour >= MIDNIGHT_START_HOUR && hour < MIDNIGHT_END_HOUR) {
        reasons.push('Job started during late-night hours');
      }
    }

    if (session.lastCheckInAt) {
      const minsSinceCheckIn = (now - session.lastCheckInAt.getTime()) / 60000;
      if (minsSinceCheckIn > NO_RESPONSE_MINUTES) {
        reasons.push('No check-in response received');
      }
    }

    if (session.lastPingAt) {
      const minsSincePing = (now - session.lastPingAt.getTime()) / 60000;
      if (minsSincePing > GPS_STOPPED_MINUTES) {
        reasons.push('GPS updates have stopped unexpectedly');
      }
    }

    if (reasons.length === 0) return { escalated: false };

    return this.escalate(bookingId, session.currentEscalationLevel, reasons.join('; '));
  }

  private async escalate(bookingId: string, currentLevel: EscalationLevel | null, reason: string) {
    const currentIndex = currentLevel ? ESCALATION_ORDER.indexOf(currentLevel) : -1;
    const nextIndex = Math.min(currentIndex + 1, ESCALATION_ORDER.length - 1);
    const nextLevel = ESCALATION_ORDER[nextIndex];

    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return { escalated: false };

    const message = `Repair safety check: "Everything OK?" — please respond. (${reason})`;

    switch (nextLevel) {
      case 'LEVEL_1_PUSH':
        await pushProvider.send(booking.customerId, 'Everything OK?', message);
        if (booking.primaryWorkerId) await pushProvider.send(booking.primaryWorkerId, 'Everything OK?', message);
        break;
      case 'LEVEL_2_SMS': {
        const customer = await prisma.user.findUnique({ where: { id: booking.customerId } });
        if (customer) await smsProvider.send(customer.phone, message);
        if (booking.primaryWorkerId) {
          const worker = await prisma.user.findUnique({ where: { id: booking.primaryWorkerId } });
          if (worker) await smsProvider.send(worker.phone, message);
        }
        break;
      }
      case 'LEVEL_3_CALL': {
        const customer = await prisma.user.findUnique({ where: { id: booking.customerId } });
        if (customer) await callProvider.place(customer.phone, message);
        break;
      }
      case 'LEVEL_4_EMERGENCY_CONTACT':
        await this.notifyTrustedContacts(bookingId, `Safety concern on an active Repair booking: ${reason}`);
        break;
      case 'LEVEL_5_POLICE_SUGGESTED':
        await prisma.sosAlert.create({
          data: {
            bookingId,
            triggeredBy: 'SYSTEM',
            reason: `Auto-escalated: ${reason}`,
            escalationLevel: 'LEVEL_5_POLICE_SUGGESTED',
            policeNotifiedSuggested: true,
          },
        });
        break;
    }

    await prisma.jobTrackingSession.update({
      where: { bookingId },
      data: { currentEscalationLevel: nextLevel },
    });

    return { escalated: true, level: nextLevel, reason };
  }
}

export const safetyService = new SafetyService();
