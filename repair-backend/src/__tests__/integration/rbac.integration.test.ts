// Verifies role-based access control at the HTTP layer — a real request
// with a valid JWT for the wrong role must be rejected with 403 before ever
// reaching the controller/service, across several representative routes.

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
    user: { findMany: jest.fn() },
    booking: { create: jest.fn() },
  },
}));

import request from 'supertest';
import { createApp } from '../../app';
import { makeAccessToken } from '../mocks/authHelper';

const app = createApp();

describe('RBAC integration (HTTP layer)', () => {
  it('rejects a CUSTOMER token on an ADMIN-only route with 403', async () => {
    const token = makeAccessToken({ role: 'CUSTOMER' });

    const res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toContain('not permitted');
  });

  it('rejects a WORKER token on a CUSTOMER-only route (create booking) with 403', async () => {
    const token = makeAccessToken({ role: 'WORKER' });

    const res = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        category: 'Electrician',
        type: 'INSTANT',
        pricingType: 'HOURLY',
        addressText: '123 MG Road, Pune',
        estimatedCost: 500,
      });

    expect(res.status).toBe(403);
  });

  it('rejects any request with no token at all on a protected route with 401 (not 403)', async () => {
    const res = await request(app).get('/api/v1/admin/users');
    expect(res.status).toBe(401);
  });

  it('allows an ADMIN token through the ADMIN-only route to reach the service layer', async () => {
    const token = makeAccessToken({ role: 'ADMIN' });
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { prisma } = require('../../config/database');
    prisma.user.findMany.mockResolvedValue([]);

    const res = await request(app).get('/api/v1/admin/users').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
