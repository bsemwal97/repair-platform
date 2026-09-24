import bcrypt from 'bcryptjs';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt';
import { env } from '../../config/env';
import { RegisterInput, LoginInput } from './auth.validation';
import { logger } from '../../utils/logger';

const SALT_ROUNDS = 12;

export class AuthService {
  async register(input: RegisterInput, deviceInfo?: string, ipAddress?: string) {
    const existing = await prisma.user.findUnique({ where: { phone: input.phone } });
    if (existing) {
      throw ApiError.conflict('An account with this phone number already exists');
    }

    if (input.email) {
      const existingEmail = await prisma.user.findUnique({ where: { email: input.email } });
      if (existingEmail) throw ApiError.conflict('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

    const user = await prisma.user.create({
      data: {
        fullName: input.fullName,
        phone: input.phone,
        email: input.email,
        passwordHash,
        role: input.role,
        ...(input.role === 'WORKER'
          ? { workerProfile: { create: {} } }
          : {}),
      },
    });

    await prisma.auditLog.create({
      data: { userId: user.id, action: 'USER_REGISTERED', ipAddress },
    });

    return this.issueTokens(user.id, user.role, user.phone, deviceInfo, ipAddress);
  }

  async login(input: LoginInput, deviceInfo?: string, ipAddress?: string) {
    const user = await prisma.user.findUnique({ where: { phone: input.phone } });
    if (!user) throw ApiError.unauthorized('Invalid phone number or password');

    if (user.status !== 'ACTIVE') {
      throw ApiError.forbidden(`Account is ${user.status.toLowerCase()}. Contact support.`);
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      logger.warn('Failed login attempt', { phone: input.phone, ipAddress });
      throw ApiError.unauthorized('Invalid phone number or password');
    }

    await prisma.auditLog.create({
      data: { userId: user.id, action: 'USER_LOGIN', ipAddress },
    });

    return this.issueTokens(user.id, user.role, user.phone, deviceInfo, ipAddress);
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string };
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw ApiError.unauthorized('Invalid or expired refresh token');
    }

    const stored = await prisma.refreshToken.findUnique({ where: { token: refreshToken } });
    if (!stored || stored.revoked || stored.expiresAt < new Date()) {
      throw ApiError.unauthorized('Refresh token is no longer valid');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw ApiError.unauthorized('User not found');

    // Rotate: revoke old, issue new
    await prisma.refreshToken.update({ where: { id: stored.id }, data: { revoked: true } });

    return this.issueTokens(user.id, user.role, user.phone);
  }

  async logout(refreshToken: string) {
    await prisma.refreshToken.updateMany({
      where: { token: refreshToken },
      data: { revoked: true },
    });
  }

  private async issueTokens(
    userId: string,
    role: import('@prisma/client').Role,
    phone: string,
    deviceInfo?: string,
    ipAddress?: string
  ) {
    const accessToken = signAccessToken({ sub: userId, role, phone });
    const refreshToken = signRefreshToken(userId);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + env.JWT_REFRESH_EXPIRY_DAYS);

    await prisma.refreshToken.create({
      data: { token: refreshToken, userId, deviceInfo, ipAddress, expiresAt },
    });

    return { accessToken, refreshToken, expiresAt };
  }
}

export const authService = new AuthService();
