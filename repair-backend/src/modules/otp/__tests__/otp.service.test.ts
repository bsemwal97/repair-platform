jest.mock('../../../config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn(), update: jest.fn() },
    otpVerification: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  },
}));

jest.mock('../../../utils/notificationProviders', () => ({
  smsProvider: { send: jest.fn() },
  emailProvider: { send: jest.fn() },
}));

import bcrypt from 'bcryptjs';
import { prisma } from '../../../config/database';
import { smsProvider } from '../../../utils/notificationProviders';
import { otpService } from '../otp.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const mockSms = smsProvider.send as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('OtpService.send', () => {
  it('throws 404 when the user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(otpService.send('missing-user', 'SMS', 'PHONE_VERIFICATION')).rejects.toThrow(/not found/i);
  });

  it('rejects sending an SMS OTP when the user has no phone on file', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: null, email: 'a@b.com' });

    await expect(otpService.send('u1', 'SMS', 'PHONE_VERIFICATION')).rejects.toThrow(/no phone/i);
  });

  it('rejects sending an EMAIL OTP when the user has no email on file', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '9123456789', email: null });

    await expect(otpService.send('u1', 'EMAIL', 'EMAIL_VERIFICATION')).rejects.toThrow(/no email/i);
  });

  it('enforces the resend cooldown when a recent OTP was just sent', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '9123456789' });
    mockPrisma.otpVerification.findFirst.mockResolvedValue({ createdAt: new Date() }); // just now

    await expect(otpService.send('u1', 'SMS', 'PHONE_VERIFICATION')).rejects.toThrow(/wait/i);
  });

  it('allows resending once the cooldown window has passed', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '9123456789' });
    mockPrisma.otpVerification.findFirst.mockResolvedValue({ createdAt: new Date(Date.now() - 61 * 1000) });
    mockPrisma.otpVerification.create.mockResolvedValue({});

    await expect(otpService.send('u1', 'SMS', 'PHONE_VERIFICATION')).resolves.toBeDefined();
    expect(mockSms).toHaveBeenCalled();
  });

  it('sends via SMS provider for channel SMS', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '9123456789' });
    mockPrisma.otpVerification.findFirst.mockResolvedValue(null);
    mockPrisma.otpVerification.create.mockResolvedValue({});

    const result = await otpService.send('u1', 'SMS', 'PHONE_VERIFICATION');

    expect(result.destination).toBe('9123456789');
    expect(mockSms).toHaveBeenCalledWith('9123456789', expect.stringContaining('verification code'));
  });

  it('uses job-specific wording for JOB_START / JOB_COMPLETION purposes', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'u1', phone: '9123456789' });
    mockPrisma.otpVerification.findFirst.mockResolvedValue(null);
    mockPrisma.otpVerification.create.mockResolvedValue({});

    await otpService.send('u1', 'SMS', 'JOB_START', 'booking-1');

    expect(mockSms).toHaveBeenCalledWith('9123456789', expect.stringContaining('start code'));
  });
});

describe('OtpService.verify', () => {
  it('rejects when there is no pending OTP', async () => {
    mockPrisma.otpVerification.findFirst.mockResolvedValue(null);

    await expect(otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '123456')).rejects.toThrow(
      /no pending otp/i
    );
  });

  it('rejects an expired OTP', async () => {
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() - 1000),
      attempts: 0,
      maxAttempts: 5,
      codeHash: 'irrelevant',
    });

    await expect(otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '123456')).rejects.toThrow(/expired/i);
  });

  it('rejects once max attempts have been reached (lockout)', async () => {
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 5,
      maxAttempts: 5,
      codeHash: 'irrelevant',
    });

    await expect(otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '123456')).rejects.toThrow(
      /too many incorrect attempts/i
    );
  });

  it('increments attempts and rejects an incorrect code', async () => {
    const realHash = await bcrypt.hash('654321', 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 1,
      maxAttempts: 5,
      codeHash: realHash,
    });

    await expect(otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '000000')).rejects.toThrow(
      /incorrect otp/i
    );
    expect(mockPrisma.otpVerification.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { attempts: { increment: 1 } } })
    );
  });

  it('accepts a correct code and marks it verified', async () => {
    const realHash = await bcrypt.hash('654321', 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      codeHash: realHash,
    });

    const result = await otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '654321');

    expect(result.verified).toBe(true);
    expect(mockPrisma.otpVerification.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'otp-1' }, data: { verified: true } })
    );
  });

  it('flips user.phoneVerified on successful PHONE_VERIFICATION', async () => {
    const realHash = await bcrypt.hash('654321', 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      codeHash: realHash,
    });

    await otpService.verify('u1', 'SMS', 'PHONE_VERIFICATION', '654321');

    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { phoneVerified: true } });
  });

  it('flips user.emailVerified on successful EMAIL_VERIFICATION (not phoneVerified)', async () => {
    const realHash = await bcrypt.hash('654321', 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      codeHash: realHash,
    });

    await otpService.verify('u1', 'EMAIL', 'EMAIL_VERIFICATION', '654321');

    expect(mockPrisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { emailVerified: true } });
  });

  it('does not touch user verification flags for LOGIN_2FA / other purposes', async () => {
    const realHash = await bcrypt.hash('654321', 10);
    mockPrisma.otpVerification.findFirst.mockResolvedValue({
      id: 'otp-1',
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      codeHash: realHash,
    });

    await otpService.verify('u1', 'SMS', 'LOGIN_2FA', '654321');

    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });
});
