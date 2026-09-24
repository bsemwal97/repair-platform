// Regression tests for the IDOR fixes documented in CHANGELOG v0.7.0 —
// verified here at the real HTTP layer (not just the service layer unit
// tests) to prove the fix holds through the full request pipeline
// (auth middleware -> RBAC -> controller -> service).

jest.mock('@prisma/client', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const actual = jest.requireActual('@prisma/client');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { prismaEnumMocks } = require('../mocks/prismaEnums');
  return { ...actual, ...prismaEnumMocks };
});

jest.mock('../../queues/safetyCheck.queue', () => ({
  getSafetyScanQueueStatus: jest.fn(),
}));

jest.mock('../../queues/bookingMatch.queue', () => ({
  scheduleBookingMatchRetry: jest.fn(),
}));

jest.mock('../../config/database', () => ({
  prisma: {
    booking: { findUnique: jest.fn() },
    payment: { findMany: jest.fn() },
  },
}));

import request from 'supertest';
import { createApp } from '../../app';
import { makeAccessToken } from '../mocks/authHelper';
import { prisma } from '../../config/database';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const app = createApp();

const baseBooking = {
  id: 'booking-1',
  customerId: 'customer-1',
  primaryWorkerId: 'worker-1',
  workers: [],
  payments: [],
  category: 'Electrician',
  status: 'ACCEPTED',
};

describe('Booking/Payment access-control regression (HTTP layer)', () => {
  describe('GET /api/v1/bookings/:id', () => {
    it('returns 403 for an authenticated user who is not a participant', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      const token = makeAccessToken({ sub: 'some-other-user', role: 'CUSTOMER' });

      const res = await request(app).get('/api/v1/bookings/booking-1').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('returns 200 for the actual customer on the booking', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      const token = makeAccessToken({ sub: 'customer-1', role: 'CUSTOMER' });

      const res = await request(app).get('/api/v1/bookings/booking-1').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe('booking-1');
    });

    it('returns 200 for the assigned worker on the booking', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      const token = makeAccessToken({ sub: 'worker-1', role: 'WORKER' });

      const res = await request(app).get('/api/v1/bookings/booking-1').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    it('returns 200 for an ADMIN regardless of participation', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      const token = makeAccessToken({ sub: 'random-admin', role: 'ADMIN' });

      const res = await request(app).get('/api/v1/bookings/booking-1').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    it('returns 404 when the booking does not exist', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(null);
      const token = makeAccessToken({ sub: 'customer-1', role: 'CUSTOMER' });

      const res = await request(app).get('/api/v1/bookings/does-not-exist').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/v1/payments/bookings/:bookingId', () => {
    it('returns 403 for a non-participant', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      const token = makeAccessToken({ sub: 'some-other-user', role: 'CUSTOMER' });

      const res = await request(app)
        .get('/api/v1/payments/bookings/booking-1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });

    it('returns 200 with payment data for the booking customer', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(baseBooking);
      mockPrisma.payment.findMany.mockResolvedValue([{ id: 'payment-1', amount: 500 }]);
      const token = makeAccessToken({ sub: 'customer-1', role: 'CUSTOMER' });

      const res = await request(app)
        .get('/api/v1/payments/bookings/booking-1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });
  });
});
