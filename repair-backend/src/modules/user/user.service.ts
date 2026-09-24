import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';

export class UserService {
  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        emailVerified: true,
        phoneVerified: true,
        createdAt: true,
        workerProfile: true,
      },
    });
    if (!user) throw ApiError.notFound('User not found');
    return user;
  }

  async updateProfile(userId: string, data: { fullName?: string; email?: string }) {
    return prisma.user.update({ where: { id: userId }, data });
  }
}

export const userService = new UserService();
