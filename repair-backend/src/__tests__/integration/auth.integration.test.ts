// HTTP-level integration tests — these exercise the real Express app
// (routing, Zod validation middleware, JWT auth middleware, RBAC, error
// handling) end-to-end via supertest, unlike the service-layer unit tests
// elsewhere which call service methods directly. Prisma is mocked at the
// module boundary (same convention as the unit tests) since this sandbox
// cannot run `prisma generate` / connect to a real database — see
// TODO.md "Known Environment Limitation". These tests run standalone with
// zero external dependencies. The BullMQ queue module is also mocked here
// as defense-in-depth (matching the sibling integration test files) even
// though the underlying eager-Redis-connection-at-import bug it used to
// paper over is now fixed at the source — see queues/safetyCheck.queue.ts.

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

jest.mock('../../config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    auditLog: { create: jest.fn() },
    refreshToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  },
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(async (val: string) => `hashed-${val}`),
  compare: jest.fn(async (val: string, hash: string) => hash === `hashed-${val}`),
}));

import request from 'supertest';
import { createApp } from '../../app';
import { prisma } from '../../config/database';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const app = createApp();

describe('Auth integration (HTTP layer)', () => {
  const validRegisterBody = {
    fullName: 'Bhaskar Semwal',
    phone: '9876543210',
    password: 'SecurePass123',
    role: 'CUSTOMER',
  };

  describe('POST /api/v1/auth/register', () => {
    it('rejects a malformed body with 400 and a Zod-shaped error', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ fullName: 'A', phone: 'not-a-phone', password: 'short' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Validation failed');
      expect(res.body.details).toBeDefined();
    });

    it('registers a new user and returns tokens on valid input', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null); // no existing phone/email
      mockPrisma.user.create.mockResolvedValue({
        id: 'user-1',
        phone: validRegisterBody.phone,
        role: 'CUSTOMER',
      });
      mockPrisma.auditLog.create.mockResolvedValue({});
      mockPrisma.refreshToken.create.mockResolvedValue({});

      const res = await request(app).post('/api/v1/auth/register').send(validRegisterBody);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      expect(res.body.data.refreshToken).toEqual(expect.any(String));
    });

    it('rejects registration with a phone number already in use (409)', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'existing-user', phone: validRegisterBody.phone });

      const res = await request(app).post('/api/v1/auth/register').send(validRegisterBody);

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('logs in with correct credentials and returns tokens', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        phone: '9876543210',
        passwordHash: 'hashed-SecurePass123',
        role: 'CUSTOMER',
        status: 'ACTIVE',
      });
      mockPrisma.auditLog.create.mockResolvedValue({});
      mockPrisma.refreshToken.create.mockResolvedValue({});

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: '9876543210', password: 'SecurePass123' });

      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toEqual(expect.any(String));
    });

    it('rejects an incorrect password with 401', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        phone: '9876543210',
        passwordHash: 'hashed-SecurePass123',
        role: 'CUSTOMER',
        status: 'ACTIVE',
      });

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: '9876543210', password: 'WrongPassword' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects a suspended account with 403', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        phone: '9876543210',
        passwordHash: 'hashed-SecurePass123',
        role: 'CUSTOMER',
        status: 'SUSPENDED',
      });

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ phone: '9876543210', password: 'SecurePass123' });

      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/v1/auth/me', () => {
    it('rejects a request with no Authorization header (401)', async () => {
      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects a malformed Authorization header (401)', async () => {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', 'NotBearer sometoken');
      expect(res.status).toBe(401);
    });

    it('rejects an invalid/garbage JWT (401)', async () => {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-real-jwt');
      expect(res.status).toBe(401);
    });
  });

  describe('Unknown routes', () => {
    it('returns 404 with a descriptive message for an unmounted route', async () => {
      const res = await request(app).get('/api/v1/this-route-does-not-exist');
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.message).toContain('not found');
    });
  });

  describe('GET /health', () => {
    it('returns 200 without auth', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });
});
