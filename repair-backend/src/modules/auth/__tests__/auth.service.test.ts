jest.mock('../../../config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn(), create: jest.fn() },
    auditLog: { create: jest.fn() },
    refreshToken: { findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn(), create: jest.fn() },
  },
}));

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

jest.mock('../../../utils/jwt', () => ({
  signAccessToken: jest.fn(() => 'signed-access-token'),
  signRefreshToken: jest.fn(() => 'signed-refresh-token'),
  verifyRefreshToken: jest.fn(),
}));

import bcrypt from 'bcryptjs';
import { prisma } from '../../../config/database';
import { verifyRefreshToken } from '../../../utils/jwt';
import { authService } from '../auth.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockHash = bcrypt.hash as jest.Mock;
const mockCompare = bcrypt.compare as jest.Mock;
const mockVerifyRefresh = verifyRefreshToken as jest.Mock;

const baseUser = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'user-1',
  fullName: 'Bhaskar Semwal',
  phone: '9876543210',
  email: null,
  passwordHash: 'hashed-pw',
  role: 'CUSTOMER',
  status: 'ACTIVE',
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('AuthService.register', () => {
  it('rejects registration when the phone number is already taken', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser());

    await expect(
      authService.register({ fullName: 'X', phone: '9876543210', password: 'pw12345678', role: 'CUSTOMER' })
    ).rejects.toThrow(/already exists/i);
    expect(mockPrisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects registration when the email is already taken (checked separately from phone)', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce(null) // phone check passes
      .mockResolvedValueOnce(baseUser()); // email check finds a conflict

    await expect(
      authService.register({
        fullName: 'X',
        phone: '9876543210',
        email: 'taken@example.com',
        password: 'pw12345678',
        role: 'CUSTOMER',
      })
    ).rejects.toThrow(/email already exists/i);
  });

  it('never stores the plain-text password — only the bcrypt hash', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockHash.mockResolvedValue('bcrypt-hashed-value');
    mockPrisma.user.create.mockResolvedValue(baseUser());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    await authService.register({ fullName: 'X', phone: '9876543210', password: 'plainTextPw123', role: 'CUSTOMER' });

    expect(mockHash).toHaveBeenCalledWith('plainTextPw123', 12);
    const createArgs = mockPrisma.user.create.mock.calls[0][0];
    expect(createArgs.data.passwordHash).toBe('bcrypt-hashed-value');
    expect(createArgs.data).not.toHaveProperty('password');
  });

  it('creates an empty WorkerProfile automatically when registering as a WORKER', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockHash.mockResolvedValue('hash');
    mockPrisma.user.create.mockResolvedValue(baseUser({ role: 'WORKER' }));
    mockPrisma.refreshToken.create.mockResolvedValue({});

    await authService.register({ fullName: 'X', phone: '9876543210', password: 'pw12345678', role: 'WORKER' });

    const createArgs = mockPrisma.user.create.mock.calls[0][0];
    expect(createArgs.data.workerProfile).toEqual({ create: {} });
  });

  it('does NOT create a WorkerProfile for a CUSTOMER registration', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockHash.mockResolvedValue('hash');
    mockPrisma.user.create.mockResolvedValue(baseUser());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    await authService.register({ fullName: 'X', phone: '9876543210', password: 'pw12345678', role: 'CUSTOMER' });

    const createArgs = mockPrisma.user.create.mock.calls[0][0];
    expect(createArgs.data).not.toHaveProperty('workerProfile');
  });

  it('writes a USER_REGISTERED audit log entry', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockHash.mockResolvedValue('hash');
    mockPrisma.user.create.mockResolvedValue(baseUser());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    await authService.register(
      { fullName: 'X', phone: '9876543210', password: 'pw12345678', role: 'CUSTOMER' },
      'iPhone 15',
      '1.2.3.4'
    );

    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith({
      data: { userId: 'user-1', action: 'USER_REGISTERED', ipAddress: '1.2.3.4' },
    });
  });

  it('returns access/refresh tokens on successful registration', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockHash.mockResolvedValue('hash');
    mockPrisma.user.create.mockResolvedValue(baseUser());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const result = await authService.register({ fullName: 'X', phone: '9876543210', password: 'pw12345678', role: 'CUSTOMER' });

    expect(result.accessToken).toBe('signed-access-token');
    expect(result.refreshToken).toBe('signed-refresh-token');
    expect(result.expiresAt).toBeInstanceOf(Date);
  });
});

describe('AuthService.login', () => {
  it('gives the same generic error for a non-existent phone as for a wrong password (prevents user enumeration)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(authService.login({ phone: '9999999999', password: 'whatever12' })).rejects.toThrow(
      /invalid phone number or password/i
    );
  });

  it('gives the identical error message for a wrong password on a real account', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser());
    mockCompare.mockResolvedValue(false);

    await expect(authService.login({ phone: '9876543210', password: 'wrongpassword' })).rejects.toThrow(
      /invalid phone number or password/i
    );
  });

  it('rejects login for a SUSPENDED account even with the correct password', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser({ status: 'SUSPENDED' }));

    await expect(authService.login({ phone: '9876543210', password: 'anything123' })).rejects.toThrow(
      /account is suspended/i
    );
    // Must fail on the status check BEFORE ever comparing the password.
    expect(mockCompare).not.toHaveBeenCalled();
  });

  it('rejects login for a BANNED account', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser({ status: 'BANNED' }));

    await expect(authService.login({ phone: '9876543210', password: 'anything123' })).rejects.toThrow(
      /account is banned/i
    );
  });

  it('logs in successfully with the correct password on an ACTIVE account and issues tokens', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser());
    mockCompare.mockResolvedValue(true);
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const result = await authService.login({ phone: '9876543210', password: 'correctPassword1' });

    expect(result.accessToken).toBe('signed-access-token');
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'USER_LOGIN' }) })
    );
  });
});

describe('AuthService.refresh — rotation and revocation', () => {
  it('rejects an unparseable/expired-by-signature refresh token immediately', async () => {
    mockVerifyRefresh.mockImplementation(() => {
      throw new Error('jwt expired');
    });

    await expect(authService.refresh('garbage-token')).rejects.toThrow(/invalid or expired refresh token/i);
    expect(mockPrisma.refreshToken.findUnique).not.toHaveBeenCalled();
  });

  it('rejects a syntactically valid token that has been revoked in the DB (stolen-token protection)', async () => {
    mockVerifyRefresh.mockReturnValue({ sub: 'user-1' });
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      revoked: true,
      expiresAt: new Date(Date.now() + 100000),
    });

    await expect(authService.refresh('valid-but-revoked')).rejects.toThrow(/no longer valid/i);
  });

  it('rejects a token that has passed its stored expiresAt even if the JWT signature itself is still valid', async () => {
    mockVerifyRefresh.mockReturnValue({ sub: 'user-1' });
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      revoked: false,
      expiresAt: new Date(Date.now() - 1000), // already expired per DB record
    });

    await expect(authService.refresh('expired-in-db')).rejects.toThrow(/no longer valid/i);
  });

  it('rotates the token: revokes the old one and issues a brand new pair on success', async () => {
    mockVerifyRefresh.mockReturnValue({ sub: 'user-1' });
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      revoked: false,
      expiresAt: new Date(Date.now() + 100000),
    });
    mockPrisma.user.findUnique.mockResolvedValue(baseUser());
    mockPrisma.refreshToken.create.mockResolvedValue({});

    const result = await authService.refresh('valid-token');

    expect(mockPrisma.refreshToken.update).toHaveBeenCalledWith({ where: { id: 'rt-1' }, data: { revoked: true } });
    expect(result.accessToken).toBe('signed-access-token');
  });

  it('rejects when the JWT is valid but the user it refers to no longer exists', async () => {
    mockVerifyRefresh.mockReturnValue({ sub: 'deleted-user' });
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      revoked: false,
      expiresAt: new Date(Date.now() + 100000),
    });
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(authService.refresh('valid-token-orphaned-user')).rejects.toThrow(/user not found/i);
  });
});

describe('AuthService.logout', () => {
  it('revokes the given refresh token', async () => {
    mockPrisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    await authService.logout('some-refresh-token');

    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { token: 'some-refresh-token' },
      data: { revoked: true },
    });
  });
});
