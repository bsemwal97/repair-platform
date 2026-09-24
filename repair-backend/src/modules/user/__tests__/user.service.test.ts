jest.mock('../../../config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn(), update: jest.fn() },
  },
}));

import { prisma } from '../../../config/database';
import { userService } from '../user.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('UserService.getProfile', () => {
  it('throws 404 when the user does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(userService.getProfile('missing-user')).rejects.toThrow(/not found/i);
  });

  it('never selects the passwordHash field (must not leak credentials)', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', fullName: 'Test' });

    await userService.getProfile('user-1');

    const callArgs = mockPrisma.user.findUnique.mock.calls[0][0];
    expect(callArgs.select).not.toHaveProperty('passwordHash');
    expect(callArgs.select).toMatchObject({ id: true, fullName: true, email: true, phone: true });
  });

  it('returns the profile including workerProfile when found', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'user-1', fullName: 'Test', workerProfile: { hourlyRate: 300 } });

    const result = await userService.getProfile('user-1');

    expect(result.workerProfile).toEqual({ hourlyRate: 300 });
  });
});

describe('UserService.updateProfile', () => {
  it('only forwards the fields the caller may update (fullName/email) to Prisma', async () => {
    mockPrisma.user.update.mockResolvedValue({ id: 'user-1', fullName: 'New Name' });

    await userService.updateProfile('user-1', { fullName: 'New Name' });

    expect(mockPrisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { fullName: 'New Name' },
    });
  });
});
