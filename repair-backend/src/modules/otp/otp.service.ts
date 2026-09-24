import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { smsProvider, emailProvider } from '../../utils/notificationProviders';
import { OtpChannel, OtpPurpose } from '@prisma/client';

const OTP_LENGTH = 6;
const OTP_TTL_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;

function generateOtp(): string {
  // Cryptographically secure 6-digit code, zero-padded.
  const n = crypto.randomInt(0, 1_000_000);
  return n.toString().padStart(OTP_LENGTH, '0');
}

export class OtpService {
  async send(
    userId: string,
    channel: OtpChannel,
    purpose: OtpPurpose,
    bookingId?: string
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User not found');

    const destination = channel === 'SMS' ? user.phone : user.email;
    if (!destination) {
      throw ApiError.badRequest(`User has no ${channel === 'SMS' ? 'phone' : 'email'} on file`);
    }

    // Cooldown: block resend spam
    const recent = await prisma.otpVerification.findFirst({
      where: { userId, purpose, channel, ...(bookingId ? { bookingId } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    if (recent) {
      const secondsSince = (Date.now() - recent.createdAt.getTime()) / 1000;
      if (secondsSince < RESEND_COOLDOWN_SECONDS) {
        throw ApiError.badRequest(
          `Please wait ${Math.ceil(RESEND_COOLDOWN_SECONDS - secondsSince)}s before requesting another OTP`
        );
      }
    }

    const code = generateOtp();
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

    await prisma.otpVerification.create({
      data: {
        userId,
        channel,
        purpose,
        destination,
        codeHash,
        expiresAt,
        maxAttempts: MAX_ATTEMPTS,
        ...(bookingId ? { bookingId } : {}),
      },
    });

    const message =
      purpose === 'JOB_START' || purpose === 'JOB_COMPLETION'
        ? `Your Repair job ${purpose === 'JOB_START' ? 'start' : 'completion'} code is ${code}. Share this with your worker only when they are physically present. Valid ${OTP_TTL_MINUTES} min.`
        : `Your Repair verification code is ${code}. Valid for ${OTP_TTL_MINUTES} minutes. Do not share this with anyone.`;

    if (channel === 'SMS') {
      await smsProvider.send(destination, message);
    } else {
      await emailProvider.send(destination, 'Repair — Verification Code', message);
    }

    return { destination, expiresAt };
  }

  async verify(
    userId: string,
    channel: OtpChannel,
    purpose: OtpPurpose,
    code: string,
    bookingId?: string
  ) {
    const otp = await prisma.otpVerification.findFirst({
      where: { userId, channel, purpose, verified: false, ...(bookingId ? { bookingId } : {}) },
      orderBy: { createdAt: 'desc' },
    });

    if (!otp) throw ApiError.badRequest('No pending OTP found. Please request a new one.');
    if (otp.expiresAt < new Date()) throw ApiError.badRequest('OTP has expired. Please request a new one.');
    if (otp.attempts >= otp.maxAttempts) {
      throw ApiError.forbidden('Too many incorrect attempts. Please request a new OTP.');
    }

    const isValid = await bcrypt.compare(code, otp.codeHash);

    if (!isValid) {
      await prisma.otpVerification.update({
        where: { id: otp.id },
        data: { attempts: { increment: 1 } },
      });
      throw ApiError.badRequest('Incorrect OTP');
    }

    await prisma.otpVerification.update({ where: { id: otp.id }, data: { verified: true } });

    // Flip the corresponding verification flag on the user
    if (purpose === 'PHONE_VERIFICATION') {
      await prisma.user.update({ where: { id: userId }, data: { phoneVerified: true } });
    } else if (purpose === 'EMAIL_VERIFICATION') {
      await prisma.user.update({ where: { id: userId }, data: { emailVerified: true } });
    }

    return { verified: true };
  }
}

export const otpService = new OtpService();
