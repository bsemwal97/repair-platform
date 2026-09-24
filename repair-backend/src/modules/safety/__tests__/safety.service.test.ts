jest.mock('../../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
    sosAlert: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
    trustedContact: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), delete: jest.fn() },
    jobTrackingSession: { findUnique: jest.fn(), update: jest.fn() },
    user: { findUnique: jest.fn() },
  },
}));

jest.mock('../../../utils/notificationProviders', () => ({
  smsProvider: { send: jest.fn() },
  pushProvider: { send: jest.fn() },
  callProvider: { place: jest.fn() },
}));

jest.mock('../../notification/notification.service', () => ({
  notificationService: { notify: jest.fn() },
}));

import { prisma } from '../../../config/database';
import { pushProvider, smsProvider, callProvider } from '../../../utils/notificationProviders';
import { notificationService } from '../../notification/notification.service';
import { safetyService } from '../safety.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockNotify = notificationService.notify as jest.Mock;
const mockPush = pushProvider.send as jest.Mock;
const mockSms = smsProvider.send as jest.Mock;
const mockCall = callProvider.place as jest.Mock;

const baseBooking = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  status: 'IN_PROGRESS',
  workers: [],
  ...overrides,
});

const minutesAgo = (mins: number) => new Date(Date.now() - mins * 60 * 1000);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('SafetyService.triggerSos', () => {
  it('rejects a trigger from someone not part of the booking', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(
      safetyService.triggerSos('booking-1', 'random-stranger', 'CUSTOMER')
    ).rejects.toThrow(/not part of this booking/i);
  });

  it('creates an alert and immediately escalates to LEVEL_5_POLICE_SUGGESTED (manual SOS skips the ladder)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.create.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    await safetyService.triggerSos('booking-1', 'customer-1', 'CUSTOMER');

    expect(mockPrisma.sosAlert.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ escalationLevel: 'LEVEL_5_POLICE_SUGGESTED', policeNotifiedSuggested: true }),
      })
    );
  });

  it('notifies the other party (worker, when the customer triggers it)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.create.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    await safetyService.triggerSos('booking-1', 'customer-1', 'CUSTOMER');

    expect(mockNotify).toHaveBeenCalledWith('worker-1', 'SAFETY_ALERT', expect.any(String), expect.any(String), expect.any(Object));
  });

  it('notifies the other party (customer, when the worker triggers it)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.create.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    await safetyService.triggerSos('booking-1', 'worker-1', 'WORKER');

    expect(mockNotify).toHaveBeenCalledWith('customer-1', 'SAFETY_ALERT', expect.any(String), expect.any(String), expect.any(Object));
  });

  it('SMSes every trusted contact of both participants', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.create.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.trustedContact.findMany.mockResolvedValue([{ phone: '9111111111' }, { phone: '9222222222' }]);

    await safetyService.triggerSos('booking-1', 'customer-1', 'CUSTOMER');

    expect(mockSms).toHaveBeenCalledTimes(2);
  });
});

describe('SafetyService.acknowledge / resolve', () => {
  it('rejects acknowledging an alert on a booking the user is not part of', async () => {
    mockPrisma.sosAlert.findUnique.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());

    await expect(safetyService.acknowledge('alert-1', 'random-stranger')).rejects.toThrow(/not part of this booking/i);
  });

  it('throws 404 for a non-existent alert', async () => {
    mockPrisma.sosAlert.findUnique.mockResolvedValue(null);

    await expect(safetyService.acknowledge('missing-alert', 'customer-1')).rejects.toThrow(/not found/i);
  });

  it('allows a participant to acknowledge', async () => {
    mockPrisma.sosAlert.findUnique.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.update.mockResolvedValue({ id: 'alert-1', status: 'ACKNOWLEDGED' });

    const result = await safetyService.acknowledge('alert-1', 'customer-1');
    expect(result.status).toBe('ACKNOWLEDGED');
  });

  it('allows resolving as FALSE_ALARM', async () => {
    mockPrisma.sosAlert.findUnique.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.update.mockResolvedValue({ id: 'alert-1', status: 'FALSE_ALARM' });

    const result = await safetyService.resolve('alert-1', 'customer-1', 'FALSE_ALARM');
    expect(result.status).toBe('FALSE_ALARM');
  });
});

describe('SafetyService.checkIn', () => {
  it('clears escalation state on a positive ("ok") check-in', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.update.mockResolvedValue({ bookingId: 'booking-1', currentEscalationLevel: null });

    await safetyService.checkIn('booking-1', 'customer-1', true);

    expect(mockPrisma.jobTrackingSession.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ currentEscalationLevel: null }) })
    );
  });

  it('treats a negative ("not ok") check-in as a self-reported SOS', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.sosAlert.create.mockResolvedValue({ id: 'alert-1', bookingId: 'booking-1' });
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    await safetyService.checkIn('booking-1', 'customer-1', false);

    expect(mockPrisma.sosAlert.create).toHaveBeenCalled();
    expect(mockPrisma.jobTrackingSession.update).not.toHaveBeenCalled();
  });
});

describe('SafetyService.runSafetyCheck', () => {
  // Pinned to a fixed 2pm instant so both the elapsed-time math and the
  // midnight-hour check are deterministic regardless of when tests actually run.
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-07-15T14:00:00'));
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('does nothing for a booking that is not IN_PROGRESS', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking({ status: 'COMPLETED' }));

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result).toEqual({ escalated: false });
  });

  it('does nothing when monitoring has been turned off for the session', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({ monitoringActive: false });

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result).toEqual({ escalated: false });
  });

  it('does nothing when no red-flag condition is met', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(1),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: null,
    });

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result).toEqual({ escalated: false });
  });

  it('escalates when the worker has overstayed the estimated duration', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(200), // way past 60 * 1.5 = 90 min threshold
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(1),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: null,
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result.escalated).toBe(true);
    expect(mockPush).toHaveBeenCalled(); // first escalation = LEVEL_1_PUSH
  });

  it('escalates when no check-in response has been received recently', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(30), // past the 20-min threshold
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: null,
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result.escalated).toBe(true);
  });

  it('escalates when GPS pings have stopped unexpectedly', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(1),
      lastPingAt: minutesAgo(20), // past the 15-min threshold
      currentEscalationLevel: null,
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result.escalated).toBe(true);
  });

  it('progresses to the next escalation level rather than restarting at LEVEL_1', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(30),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: 'LEVEL_1_PUSH', // already at level 1
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});
    mockPrisma.user.findUnique.mockResolvedValue({ phone: '9123456789' });

    const result = await safetyService.runSafetyCheck('booking-1');

    expect(result).toMatchObject({ escalated: true, level: 'LEVEL_2_SMS' });
    expect(mockSms).toHaveBeenCalled();
  });

  it('creates a police-suggested SOS alert once escalation reaches LEVEL_5', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(30),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: 'LEVEL_4_EMERGENCY_CONTACT', // one step from the top
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    const result = await safetyService.runSafetyCheck('booking-1');

    expect(result).toMatchObject({ escalated: true, level: 'LEVEL_5_POLICE_SUGGESTED' });
    expect(mockPrisma.sosAlert.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ triggeredBy: 'SYSTEM', policeNotifiedSuggested: true }) })
    );
  });

  it('never escalates past LEVEL_5 (stays capped, does not throw or index out of bounds)', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(30),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: 'LEVEL_5_POLICE_SUGGESTED', // already at the top
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});
    mockPrisma.trustedContact.findMany.mockResolvedValue([]);

    const result = await safetyService.runSafetyCheck('booking-1');
    expect(result).toMatchObject({ escalated: true, level: 'LEVEL_5_POLICE_SUGGESTED' });
  });

  it('places an automated call at LEVEL_3_CALL', async () => {
    mockPrisma.booking.findUnique.mockResolvedValue(baseBooking());
    mockPrisma.jobTrackingSession.findUnique.mockResolvedValue({
      monitoringActive: true,
      jobStartAt: minutesAgo(10),
      estimatedDurationMin: 60,
      lastCheckInAt: minutesAgo(30),
      lastPingAt: minutesAgo(1),
      currentEscalationLevel: 'LEVEL_2_SMS',
    });
    mockPrisma.jobTrackingSession.update.mockResolvedValue({});
    mockPrisma.user.findUnique.mockResolvedValue({ phone: '9123456789' });

    const result = await safetyService.runSafetyCheck('booking-1');

    expect(result).toMatchObject({ escalated: true, level: 'LEVEL_3_CALL' });
    expect(mockCall).toHaveBeenCalledWith('9123456789', expect.any(String));
  });
});
