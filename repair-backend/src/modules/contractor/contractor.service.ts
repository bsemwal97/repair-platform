import { prisma } from '../../config/database';
import { ApiError } from '../../utils/ApiError';
import { haversineDistanceKm } from '../../utils/geo';
import { Prisma } from '@prisma/client';

// How far (in km) a check-in/out GPS point may be from the booking's job
// address before it's flagged as unverified. Generous on purpose — this is
// an advisory signal for the contractor's own review, not a hard block, so
// it tolerates normal GPS drift and parking-a-street-away situations.
const ATTENDANCE_LOCATION_THRESHOLD_KM = 1;

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export class ContractorService {
  // ---- Team Management ----

  async addTeamMember(contractorId: string, workerId: string, roleTitle?: string) {
    const worker = await prisma.user.findUnique({ where: { id: workerId } });
    if (!worker) throw ApiError.notFound('Worker not found');

    const existing = await prisma.contractorTeamMember.findUnique({
      where: { contractorId_workerId: { contractorId, workerId } },
    });
    if (existing) {
      if (existing.active) throw ApiError.conflict('This worker is already on your team');
      return prisma.contractorTeamMember.update({ where: { id: existing.id }, data: { active: true, roleTitle } });
    }

    return prisma.contractorTeamMember.create({ data: { contractorId, workerId, roleTitle } });
  }

  async removeTeamMember(contractorId: string, teamMemberId: string) {
    const member = await prisma.contractorTeamMember.findFirst({ where: { id: teamMemberId, contractorId } });
    if (!member) throw ApiError.notFound('Team member not found');
    return prisma.contractorTeamMember.update({ where: { id: teamMemberId }, data: { active: false } });
  }

  async listTeam(contractorId: string) {
    return prisma.contractorTeamMember.findMany({
      where: { contractorId, active: true },
      include: { worker: { select: { fullName: true, phone: true } } },
      orderBy: { joinedAt: 'desc' },
    });
  }

  // ---- Attendance ----

  private async assertOwnedTeamMember(contractorId: string, teamMemberId: string) {
    const member = await prisma.contractorTeamMember.findFirst({ where: { id: teamMemberId, contractorId } });
    if (!member) throw ApiError.notFound('Team member not found on your team');
    return member;
  }

  async checkIn(
    contractorId: string,
    teamMemberId: string,
    bookingId?: string,
    notes?: string,
    latitude?: number,
    longitude?: number
  ) {
    await this.assertOwnedTeamMember(contractorId, teamMemberId);
    const today = startOfToday();
    const locationVerified = await this.verifyLocation(bookingId, latitude, longitude);

    return prisma.attendance.upsert({
      where: { teamMemberId_date: { teamMemberId, date: today } },
      create: {
        teamMemberId,
        date: today,
        checkInAt: new Date(),
        checkInLat: latitude,
        checkInLng: longitude,
        bookingId,
        notes,
        locationVerified,
      },
      update: { checkInAt: new Date(), checkInLat: latitude, checkInLng: longitude, bookingId, notes, locationVerified },
    });
  }

  async checkOut(
    contractorId: string,
    teamMemberId: string,
    notes?: string,
    latitude?: number,
    longitude?: number
  ) {
    await this.assertOwnedTeamMember(contractorId, teamMemberId);
    const today = startOfToday();

    const record = await prisma.attendance.findUnique({
      where: { teamMemberId_date: { teamMemberId, date: today } },
    });
    if (!record || !record.checkInAt) {
      throw ApiError.badRequest('No check-in recorded for today — check in first');
    }

    const hoursWorked = (Date.now() - record.checkInAt.getTime()) / (1000 * 60 * 60);
    // Re-check location verification at checkout too — combine with the
    // check-in result so a mismatch at either end is flagged; null (nothing
    // to verify against) on both ends leaves the overall flag null too.
    const checkOutVerified = await this.verifyLocation(record.bookingId ?? undefined, latitude, longitude);
    const knownResults = [record.locationVerified, checkOutVerified].filter(
      (v): v is boolean => v !== null && v !== undefined
    );
    const locationVerified = knownResults.length === 0 ? null : knownResults.every(Boolean);

    return prisma.attendance.update({
      where: { id: record.id },
      data: {
        checkOutAt: new Date(),
        checkOutLat: latitude,
        checkOutLng: longitude,
        hoursWorked: Math.round(hoursWorked * 100) / 100,
        notes: notes ?? record.notes,
        locationVerified,
      },
    });
  }

  /**
   * Returns true/false if the given point can be checked against a booking's
   * job address, or null if there's nothing to verify against (no booking,
   * no booking coordinates, or no GPS point supplied) — advisory only, never
   * blocks the check-in/out itself.
   */
  private async verifyLocation(bookingId?: string, latitude?: number, longitude?: number): Promise<boolean | null> {
    if (!bookingId || latitude == null || longitude == null) return null;

    const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { latitude: true, longitude: true } });
    if (!booking || booking.latitude == null || booking.longitude == null) return null;

    const distanceKm = haversineDistanceKm(latitude, longitude, booking.latitude, booking.longitude);
    return distanceKm <= ATTENDANCE_LOCATION_THRESHOLD_KM;
  }

  async listAttendance(contractorId: string, teamMemberId?: string) {
    const teamMemberIds = teamMemberId
      ? [teamMemberId]
      : (await prisma.contractorTeamMember.findMany({ where: { contractorId }, select: { id: true } })).map(
          (m: { id: string }) => m.id
        );

    return prisma.attendance.findMany({
      where: { teamMemberId: { in: teamMemberIds } },
      include: { teamMember: { include: { worker: { select: { fullName: true } } } } },
      orderBy: { date: 'desc' },
      take: 200,
    });
  }

  // ---- Equipment Tracking ----

  async createEquipment(contractorId: string, input: { name: string; category?: string; quantityTotal: number; condition?: string }) {
    return prisma.equipment.create({
      data: { contractorId, ...input, quantityAvailable: input.quantityTotal },
    });
  }

  async updateEquipment(contractorId: string, equipmentId: string, input: Partial<{ name: string; category: string; condition: string }>) {
    const equipment = await prisma.equipment.findFirst({ where: { id: equipmentId, contractorId } });
    if (!equipment) throw ApiError.notFound('Equipment not found');
    return prisma.equipment.update({ where: { id: equipmentId }, data: input });
  }

  async listEquipment(contractorId: string) {
    return prisma.equipment.findMany({ where: { contractorId }, orderBy: { createdAt: 'desc' } });
  }

  async assignEquipment(contractorId: string, equipmentId: string, bookingId: string, quantity: number) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const equipment = await tx.equipment.findFirst({ where: { id: equipmentId, contractorId } });
      if (!equipment) throw ApiError.notFound('Equipment not found');
      if (equipment.quantityAvailable < quantity) {
        throw ApiError.badRequest(`Only ${equipment.quantityAvailable} units of "${equipment.name}" available`);
      }

      await tx.equipment.update({
        where: { id: equipmentId },
        data: { quantityAvailable: { decrement: quantity } },
      });

      return tx.equipmentAssignment.create({ data: { equipmentId, bookingId, quantity } });
    });
  }

  async returnEquipment(contractorId: string, assignmentId: string) {
    return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const assignment = await tx.equipmentAssignment.findUnique({
        where: { id: assignmentId },
        include: { equipment: true },
      });
      if (!assignment || assignment.equipment.contractorId !== contractorId) {
        throw ApiError.notFound('Equipment assignment not found');
      }
      if (assignment.returnedAt) throw ApiError.badRequest('Equipment already marked as returned');

      await tx.equipment.update({
        where: { id: assignment.equipmentId },
        data: { quantityAvailable: { increment: assignment.quantity } },
      });

      return tx.equipmentAssignment.update({ where: { id: assignmentId }, data: { returnedAt: new Date() } });
    });
  }

  // ---- Payroll ----

  async setPayRate(contractorId: string, teamMemberId: string, payRatePerHour: number) {
    await this.assertOwnedTeamMember(contractorId, teamMemberId);
    return prisma.contractorTeamMember.update({ where: { id: teamMemberId }, data: { payRatePerHour } });
  }

  /**
   * Generates a payslip for a team member over a date range by summing
   * Attendance.hoursWorked in that window and multiplying by their current
   * payRatePerHour (snapshotted onto the record — later rate changes don't
   * retroactively alter already-generated payslips).
   */
  async generatePayroll(contractorId: string, teamMemberId: string, periodStart: string, periodEnd: string) {
    const member = await this.assertOwnedTeamMember(contractorId, teamMemberId);
    if (!member.payRatePerHour) {
      throw ApiError.badRequest('Set a pay rate for this team member before generating payroll');
    }

    const start = new Date(periodStart);
    const end = new Date(periodEnd);
    if (start > end) {
      throw ApiError.badRequest('periodStart must be before periodEnd');
    }

    // Guard against double-counting: reject if any existing payroll record
    // for this team member overlaps the requested date range. Without this,
    // generating payroll twice for the same/overlapping period would sum the
    // same Attendance.hoursWorked into two separate records — since this
    // ledger is what contractors use to decide real UPI payouts to their
    // crew (see schema comment), a silent duplicate here risks an actual
    // double payment outside the platform.
    const overlapping = await prisma.payrollRecord.findFirst({
      where: {
        teamMemberId,
        status: { not: 'VOID' },
        periodStart: { lte: end },
        periodEnd: { gte: start },
      },
    });
    if (overlapping) {
      throw ApiError.conflict(
        `An existing payroll record (${overlapping.id}) already covers part of this period — adjust the date range or void the existing record first`
      );
    }

    const records = await prisma.attendance.findMany({
      where: {
        teamMemberId,
        date: { gte: start, lte: end },
        hoursWorked: { not: null },
      },
      select: { hoursWorked: true },
    });

    const totalHours = records.reduce((sum: number, r: { hoursWorked: number | null }) => sum + (r.hoursWorked ?? 0), 0);
    if (totalHours === 0) {
      throw ApiError.badRequest('No completed attendance records found in this period');
    }

    const ratePerHour = Number(member.payRatePerHour);
    const amount = Math.round(totalHours * ratePerHour * 100) / 100;

    return prisma.payrollRecord.create({
      data: {
        teamMemberId,
        periodStart: start,
        periodEnd: end,
        totalHours,
        ratePerHour,
        amount,
      },
    });
  }

  /**
   * Runs generatePayroll for every active team member with a pay rate set,
   * for the same period. Reuses the single-member method rather than
   * duplicating its overlap/rate/attendance checks, so the two code paths
   * can never drift apart.
   *
   * Per-member failures (no attendance in the period, overlapping record,
   * no pay rate configured) are collected rather than aborting the whole
   * batch — one team member's edge case shouldn't block payroll for
   * everyone else on a contractor's crew.
   */
  async generateBulkPayroll(contractorId: string, periodStart: string, periodEnd: string) {
    const members = await prisma.contractorTeamMember.findMany({
      where: { contractorId, active: true, payRatePerHour: { not: null } },
      select: { id: true, roleTitle: true, worker: { select: { fullName: true } } },
    });

    if (members.length === 0) {
      throw ApiError.badRequest('No active team members with a pay rate set — set pay rates first');
    }

    const generated: unknown[] = [];
    const skipped: { teamMemberId: string; workerName: string; reason: string }[] = [];

    for (const member of members) {
      try {
        const record = await this.generatePayroll(contractorId, member.id, periodStart, periodEnd);
        generated.push(record);
      } catch (err) {
        skipped.push({
          teamMemberId: member.id,
          workerName: member.worker.fullName,
          reason: err instanceof ApiError ? err.message : 'Unexpected error generating payroll',
        });
      }
    }

    return { generatedCount: generated.length, skippedCount: skipped.length, generated, skipped };
  }

  async markPayrollPaid(contractorId: string, payrollId: string) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: payrollId },
      include: { teamMember: true },
    });
    if (!record || record.teamMember.contractorId !== contractorId) {
      throw ApiError.notFound('Payroll record not found');
    }
    if (record.status === 'PAID') throw ApiError.badRequest('This payroll record is already marked as paid');
    if (record.status === 'VOID') throw ApiError.badRequest('Cannot mark a voided payroll record as paid');

    return prisma.payrollRecord.update({
      where: { id: payrollId },
      data: { status: 'PAID', paidAt: new Date() },
    });
  }

  /**
   * Voids a payroll record generated in error (e.g. wrong date range).
   * Only PENDING records can be voided — a PAID record reflects a real
   * payout that already happened outside the platform, so voiding it would
   * erase evidence of that transaction rather than correct a mistake.
   * Voided records are excluded from the overlap check in generatePayroll,
   * freeing up their period for a corrected re-generation.
   */
  async voidPayroll(contractorId: string, payrollId: string, reason?: string) {
    const record = await prisma.payrollRecord.findUnique({
      where: { id: payrollId },
      include: { teamMember: true },
    });
    if (!record || record.teamMember.contractorId !== contractorId) {
      throw ApiError.notFound('Payroll record not found');
    }
    if (record.status === 'PAID') {
      throw ApiError.badRequest(
        'Cannot void a payroll record already marked as paid — it reflects a real payout that happened'
      );
    }
    if (record.status === 'VOID') throw ApiError.badRequest('This payroll record is already voided');

    return prisma.payrollRecord.update({
      where: { id: payrollId },
      data: { status: 'VOID', notes: reason ? `Voided: ${reason}` : 'Voided' },
    });
  }

  async listPayroll(contractorId: string, teamMemberId?: string) {
    return prisma.payrollRecord.findMany({
      where: { teamMember: { contractorId, ...(teamMemberId ? { id: teamMemberId } : {}) } },
      include: { teamMember: { include: { worker: { select: { fullName: true } } } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ---- Dashboard ----

  async getDashboard(contractorId: string) {
    const today = startOfToday();

    const [teamSize, presentToday, activeBookings, equipmentCount, activeAssignments] = await Promise.all([
      prisma.contractorTeamMember.count({ where: { contractorId, active: true } }),
      prisma.attendance.count({
        where: { teamMember: { contractorId }, date: today, checkInAt: { not: null } },
      }),
      prisma.booking.count({
        where: {
          OR: [{ primaryWorkerId: contractorId }, { workers: { some: { workerId: contractorId, role: 'LEAD' } } }],
          status: { in: ['ACCEPTED', 'IN_PROGRESS'] },
        },
      }),
      prisma.equipment.count({ where: { contractorId } }),
      prisma.equipmentAssignment.count({ where: { equipment: { contractorId }, returnedAt: null } }),
    ]);

    return { teamSize, presentToday, activeBookings, equipmentCount, activeEquipmentAssignments: activeAssignments };
  }
}

export const contractorService = new ContractorService();
