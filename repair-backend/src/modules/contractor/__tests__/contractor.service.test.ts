jest.mock('../../../config/database', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    contractorTeamMember: {
      findUnique: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    attendance: {
      upsert: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    equipment: {
      create: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    equipmentAssignment: {
      findUnique: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    booking: { count: jest.fn(), findUnique: jest.fn() },
    $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(mockTx)),
  },
}));

// Shared transaction-client mock reused by assignEquipment/returnEquipment.
const mockTx = {
  equipment: { findFirst: jest.fn(), update: jest.fn() },
  equipmentAssignment: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
};

import { prisma } from '../../../config/database';
import { contractorService } from '../contractor.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
  mockTx.equipment.findFirst.mockReset();
  mockTx.equipment.update.mockReset();
  mockTx.equipmentAssignment.findUnique.mockReset();
  mockTx.equipmentAssignment.create.mockReset();
  mockTx.equipmentAssignment.update.mockReset();
});

describe('ContractorService.addTeamMember', () => {
  it('throws 404 when the worker does not exist', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    await expect(contractorService.addTeamMember('contractor-1', 'missing-worker')).rejects.toThrow(/not found/i);
  });

  it('rejects adding a worker who is already an active team member', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'worker-1' });
    mockPrisma.contractorTeamMember.findUnique.mockResolvedValue({ id: 'member-1', active: true });

    await expect(contractorService.addTeamMember('contractor-1', 'worker-1')).rejects.toThrow(/already on your team/i);
  });

  it('reactivates a previously-removed (inactive) team member instead of creating a duplicate row', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'worker-1' });
    mockPrisma.contractorTeamMember.findUnique.mockResolvedValue({ id: 'member-1', active: false });
    mockPrisma.contractorTeamMember.update.mockResolvedValue({ id: 'member-1', active: true });

    await contractorService.addTeamMember('contractor-1', 'worker-1', 'Helper');

    expect(mockPrisma.contractorTeamMember.update).toHaveBeenCalledWith({
      where: { id: 'member-1' },
      data: { active: true, roleTitle: 'Helper' },
    });
    expect(mockPrisma.contractorTeamMember.create).not.toHaveBeenCalled();
  });

  it('creates a brand new team member row when none exists yet', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 'worker-1' });
    mockPrisma.contractorTeamMember.findUnique.mockResolvedValue(null);
    mockPrisma.contractorTeamMember.create.mockResolvedValue({ id: 'member-2' });

    await contractorService.addTeamMember('contractor-1', 'worker-1', 'Electrician Helper');

    expect(mockPrisma.contractorTeamMember.create).toHaveBeenCalledWith({
      data: { contractorId: 'contractor-1', workerId: 'worker-1', roleTitle: 'Electrician Helper' },
    });
  });
});

describe('ContractorService.removeTeamMember', () => {
  it('throws 404 when trying to remove a team member from another contractor\'s roster (IDOR check)', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(null);

    await expect(contractorService.removeTeamMember('contractor-1', 'someone-elses-member')).rejects.toThrow(
      /not found/i
    );
  });

  it('soft-deletes by flipping active to false (does not hard-delete)', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
    mockPrisma.contractorTeamMember.update.mockResolvedValue({ id: 'member-1', active: false });

    await contractorService.removeTeamMember('contractor-1', 'member-1');

    expect(mockPrisma.contractorTeamMember.update).toHaveBeenCalledWith({
      where: { id: 'member-1' },
      data: { active: false },
    });
  });
});

describe('ContractorService — attendance', () => {
  it('checkIn rejects when the team member does not belong to this contractor (IDOR check)', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(null);

    await expect(contractorService.checkIn('contractor-1', 'not-my-member')).rejects.toThrow(/not found on your team/i);
  });

  it('checkIn upserts a single attendance record for today, linking an optional bookingId', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
    mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1', checkInAt: new Date() });

    await contractorService.checkIn('contractor-1', 'member-1', 'booking-1', 'On site');

    const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
    expect(callArgs.create.bookingId).toBe('booking-1');
    expect(callArgs.update.notes).toBe('On site');
  });

  it('checkOut rejects when there is no check-in recorded for today', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
    mockPrisma.attendance.findUnique.mockResolvedValue(null);

    await expect(contractorService.checkOut('contractor-1', 'member-1')).rejects.toThrow(/check in first/i);
  });

  it('checkOut computes hoursWorked from the elapsed time since check-in', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
    const checkInAt = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
    mockPrisma.attendance.findUnique.mockResolvedValue({ id: 'att-1', checkInAt, notes: null });
    mockPrisma.attendance.update.mockResolvedValue({ id: 'att-1', hoursWorked: 2 });

    await contractorService.checkOut('contractor-1', 'member-1');

    const callArgs = mockPrisma.attendance.update.mock.calls[0][0];
    expect(callArgs.data.hoursWorked).toBeGreaterThanOrEqual(1.99);
    expect(callArgs.data.hoursWorked).toBeLessThanOrEqual(2.01);
  });

  it('listAttendance scopes to all of the contractor\'s team members when no specific teamMemberId is given', async () => {
    mockPrisma.contractorTeamMember.findMany.mockResolvedValue([{ id: 'member-1' }, { id: 'member-2' }]);
    mockPrisma.attendance.findMany.mockResolvedValue([]);

    await contractorService.listAttendance('contractor-1');

    expect(mockPrisma.attendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teamMemberId: { in: ['member-1', 'member-2'] } } })
    );
  });

  it('listAttendance scopes to a single team member when teamMemberId is given (skips the roster lookup)', async () => {
    mockPrisma.attendance.findMany.mockResolvedValue([]);

    await contractorService.listAttendance('contractor-1', 'member-1');

    expect(mockPrisma.contractorTeamMember.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.attendance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teamMemberId: { in: ['member-1'] } } })
    );
  });

  describe('GPS location verification', () => {
    it('checkIn sets locationVerified=null when no GPS coordinates are supplied', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1' });

      await contractorService.checkIn('contractor-1', 'member-1', 'booking-1', undefined);

      const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
      expect(callArgs.create.locationVerified).toBeNull();
      expect(mockPrisma.booking.findUnique).not.toHaveBeenCalled();
    });

    it('checkIn sets locationVerified=null when no bookingId is supplied, even with GPS coordinates', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1' });

      await contractorService.checkIn('contractor-1', 'member-1', undefined, undefined, 18.52, 73.85);

      const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
      expect(callArgs.create.locationVerified).toBeNull();
    });

    it('checkIn sets locationVerified=true when GPS is within the threshold of the booking address', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      mockPrisma.booking.findUnique.mockResolvedValue({ latitude: 18.5204, longitude: 73.8567 });
      mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1' });

      // A few hundred meters away — well within the 1km threshold.
      await contractorService.checkIn('contractor-1', 'member-1', 'booking-1', undefined, 18.522, 73.858);

      const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
      expect(callArgs.create.locationVerified).toBe(true);
      expect(callArgs.create.checkInLat).toBe(18.522);
      expect(callArgs.create.checkInLng).toBe(73.858);
    });

    it('checkIn sets locationVerified=false when GPS is far outside the threshold', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      mockPrisma.booking.findUnique.mockResolvedValue({ latitude: 18.5204, longitude: 73.8567 });
      mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1' });

      // Mumbai vs Pune coordinates — well over 100km apart.
      await contractorService.checkIn('contractor-1', 'member-1', 'booking-1', undefined, 19.076, 72.8777);

      const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
      expect(callArgs.create.locationVerified).toBe(false);
    });

    it('checkIn sets locationVerified=null when the booking has no stored coordinates to check against', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      mockPrisma.booking.findUnique.mockResolvedValue({ latitude: null, longitude: null });
      mockPrisma.attendance.upsert.mockResolvedValue({ id: 'att-1' });

      await contractorService.checkIn('contractor-1', 'member-1', 'booking-1', undefined, 18.522, 73.858);

      const callArgs = mockPrisma.attendance.upsert.mock.calls[0][0];
      expect(callArgs.create.locationVerified).toBeNull();
    });

    it('checkOut combines its own verification with the check-in result — false if either is unverified', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      const checkInAt = new Date(Date.now() - 60 * 60 * 1000);
      mockPrisma.attendance.findUnique.mockResolvedValue({
        id: 'att-1',
        checkInAt,
        notes: null,
        bookingId: 'booking-1',
        locationVerified: true, // checked in fine
      });
      mockPrisma.booking.findUnique.mockResolvedValue({ latitude: 18.5204, longitude: 73.8567 });
      mockPrisma.attendance.update.mockResolvedValue({ id: 'att-1' });

      // Checking out from far away this time.
      await contractorService.checkOut('contractor-1', 'member-1', undefined, 19.076, 72.8777);

      const callArgs = mockPrisma.attendance.update.mock.calls[0][0];
      expect(callArgs.data.locationVerified).toBe(false);
    });

    it('checkOut stays null when neither check-in nor check-out had anything to verify against', async () => {
      mockPrisma.contractorTeamMember.findFirst.mockResolvedValue({ id: 'member-1', contractorId: 'contractor-1' });
      const checkInAt = new Date(Date.now() - 60 * 60 * 1000);
      mockPrisma.attendance.findUnique.mockResolvedValue({
        id: 'att-1',
        checkInAt,
        notes: null,
        bookingId: null,
        locationVerified: null,
      });
      mockPrisma.attendance.update.mockResolvedValue({ id: 'att-1' });

      await contractorService.checkOut('contractor-1', 'member-1');

      const callArgs = mockPrisma.attendance.update.mock.calls[0][0];
      expect(callArgs.data.locationVerified).toBeNull();
    });
  });
});

describe('ContractorService — equipment tracking', () => {
  it('createEquipment sets quantityAvailable equal to quantityTotal on creation', async () => {
    mockPrisma.equipment.create.mockResolvedValue({ id: 'eq-1' });

    await contractorService.createEquipment('contractor-1', { name: 'Drill', quantityTotal: 5 });

    expect(mockPrisma.equipment.create).toHaveBeenCalledWith({
      data: { contractorId: 'contractor-1', name: 'Drill', quantityTotal: 5, quantityAvailable: 5 },
    });
  });

  it('updateEquipment throws 404 for equipment belonging to a different contractor (IDOR check)', async () => {
    mockPrisma.equipment.findFirst.mockResolvedValue(null);

    await expect(
      contractorService.updateEquipment('contractor-1', 'someone-elses-equipment', { name: 'X' })
    ).rejects.toThrow(/not found/i);
  });

  it('assignEquipment rejects when insufficient quantity is available', async () => {
    mockTx.equipment.findFirst.mockResolvedValue({ id: 'eq-1', name: 'Drill', quantityAvailable: 1 });

    await expect(contractorService.assignEquipment('contractor-1', 'eq-1', 'booking-1', 5)).rejects.toThrow(
      /only 1 units/i
    );
    expect(mockTx.equipmentAssignment.create).not.toHaveBeenCalled();
  });

  it('assignEquipment decrements quantityAvailable and creates the assignment record', async () => {
    mockTx.equipment.findFirst.mockResolvedValue({ id: 'eq-1', name: 'Drill', quantityAvailable: 5 });
    mockTx.equipmentAssignment.create.mockResolvedValue({ id: 'assign-1', quantity: 2 });

    await contractorService.assignEquipment('contractor-1', 'eq-1', 'booking-1', 2);

    expect(mockTx.equipment.update).toHaveBeenCalledWith({
      where: { id: 'eq-1' },
      data: { quantityAvailable: { decrement: 2 } },
    });
    expect(mockTx.equipmentAssignment.create).toHaveBeenCalledWith({
      data: { equipmentId: 'eq-1', bookingId: 'booking-1', quantity: 2 },
    });
  });

  it('returnEquipment rejects when the assignment does not belong to this contractor\'s equipment (IDOR check)', async () => {
    mockTx.equipmentAssignment.findUnique.mockResolvedValue({
      id: 'assign-1',
      equipmentId: 'eq-1',
      quantity: 2,
      returnedAt: null,
      equipment: { contractorId: 'someone-else' },
    });

    await expect(contractorService.returnEquipment('contractor-1', 'assign-1')).rejects.toThrow(/not found/i);
  });

  it('returnEquipment rejects an assignment that was already returned', async () => {
    mockTx.equipmentAssignment.findUnique.mockResolvedValue({
      id: 'assign-1',
      equipmentId: 'eq-1',
      quantity: 2,
      returnedAt: new Date(),
      equipment: { contractorId: 'contractor-1' },
    });

    await expect(contractorService.returnEquipment('contractor-1', 'assign-1')).rejects.toThrow(/already marked as returned/i);
  });

  it('returnEquipment increments quantityAvailable back and stamps returnedAt', async () => {
    mockTx.equipmentAssignment.findUnique.mockResolvedValue({
      id: 'assign-1',
      equipmentId: 'eq-1',
      quantity: 3,
      returnedAt: null,
      equipment: { contractorId: 'contractor-1' },
    });
    mockTx.equipmentAssignment.update.mockResolvedValue({ id: 'assign-1', returnedAt: new Date() });

    await contractorService.returnEquipment('contractor-1', 'assign-1');

    expect(mockTx.equipment.update).toHaveBeenCalledWith({
      where: { id: 'eq-1' },
      data: { quantityAvailable: { increment: 3 } },
    });
  });
});

describe('ContractorService.getDashboard', () => {
  it('aggregates team size, today\'s attendance, active bookings, and equipment counts', async () => {
    mockPrisma.contractorTeamMember.count.mockResolvedValue(4);
    mockPrisma.attendance.count.mockResolvedValue(3);
    mockPrisma.booking.count.mockResolvedValue(2);
    mockPrisma.equipment.count.mockResolvedValue(10);
    mockPrisma.equipmentAssignment.count.mockResolvedValue(6);

    const result = await contractorService.getDashboard('contractor-1');

    expect(result).toEqual({
      teamSize: 4,
      presentToday: 3,
      activeBookings: 2,
      equipmentCount: 10,
      activeEquipmentAssignments: 6,
    });
  });
});
