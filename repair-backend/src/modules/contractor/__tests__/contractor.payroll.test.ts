jest.mock('../../../config/database', () => ({
  prisma: {
    contractorTeamMember: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    attendance: {
      findMany: jest.fn(),
    },
    payrollRecord: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  },
}));

import { prisma } from '../../../config/database';
import { contractorService } from '../contractor.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;

const teamMember = (overrides: Partial<Record<string, unknown>> = {}) => ({
  id: 'member-1',
  contractorId: 'contractor-1',
  payRatePerHour: 200,
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ContractorService.generatePayroll', () => {
  it('rejects generating payroll when no pay rate has been set', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember({ payRatePerHour: null }));

    await expect(
      contractorService.generatePayroll('contractor-1', 'member-1', '2026-07-01', '2026-07-07')
    ).rejects.toThrow(/set a pay rate/i);
  });

  it('rejects an inverted date range', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember());

    await expect(
      contractorService.generatePayroll('contractor-1', 'member-1', '2026-07-10', '2026-07-01')
    ).rejects.toThrow(/periodStart must be before periodEnd/i);
  });

  it('rejects generating payroll that overlaps an existing record (regression test for double-payment risk)', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember());
    mockPrisma.payrollRecord.findFirst.mockResolvedValue({
      id: 'existing-payroll-1',
      periodStart: new Date('2026-07-01'),
      periodEnd: new Date('2026-07-07'),
    });

    await expect(
      contractorService.generatePayroll('contractor-1', 'member-1', '2026-07-05', '2026-07-12')
    ).rejects.toThrow(/already covers part of this period/i);
  });

  it('allows a new payroll period that does not overlap any existing record', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember());
    mockPrisma.payrollRecord.findFirst.mockResolvedValue(null); // no overlap found
    mockPrisma.attendance.findMany.mockResolvedValue([{ hoursWorked: 8 }, { hoursWorked: 6 }]);
    mockPrisma.payrollRecord.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: 'payroll-1',
      ...data,
    }));

    const result = (await contractorService.generatePayroll(
      'contractor-1',
      'member-1',
      '2026-07-08',
      '2026-07-14'
    )) as { totalHours: number; amount: number };

    expect(result.totalHours).toBe(14);
    expect(result.amount).toBe(2800); // 14 hours * ₹200/hr
  });

  it('excludes VOID records from the overlap check, freeing their period for regeneration', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember());
    mockPrisma.attendance.findMany.mockResolvedValue([{ hoursWorked: 10 }]);
    mockPrisma.payrollRecord.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => data);

    await contractorService.generatePayroll('contractor-1', 'member-1', '2026-07-08', '2026-07-14');

    // The overlap query itself must filter out VOID status — assert the where clause used.
    const overlapCallArgs = mockPrisma.payrollRecord.findFirst.mock.calls[0][0];
    expect(overlapCallArgs.where.status).toEqual({ not: 'VOID' });
  });

  it('rejects generating payroll when there are no completed attendance records in the period', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember());
    mockPrisma.payrollRecord.findFirst.mockResolvedValue(null);
    mockPrisma.attendance.findMany.mockResolvedValue([]);

    await expect(
      contractorService.generatePayroll('contractor-1', 'member-1', '2026-07-08', '2026-07-14')
    ).rejects.toThrow(/no completed attendance records/i);
  });

  it('snapshots the rate at generation time onto ratePerHour (not a live reference)', async () => {
    mockPrisma.contractorTeamMember.findFirst.mockResolvedValue(teamMember({ payRatePerHour: 350 }));
    mockPrisma.payrollRecord.findFirst.mockResolvedValue(null);
    mockPrisma.attendance.findMany.mockResolvedValue([{ hoursWorked: 10 }]);
    mockPrisma.payrollRecord.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => data);

    const result = (await contractorService.generatePayroll(
      'contractor-1',
      'member-1',
      '2026-07-08',
      '2026-07-14'
    )) as { ratePerHour: number };

    expect(result.ratePerHour).toBe(350);
  });
});

describe('ContractorService.markPayrollPaid', () => {
  it('rejects marking a payroll record as paid when it belongs to a different contractor (IDOR check)', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PENDING',
      teamMember: { contractorId: 'someone-else' },
    });

    await expect(contractorService.markPayrollPaid('contractor-1', 'payroll-1')).rejects.toThrow(/not found/i);
  });

  it('rejects double-marking an already-PAID record', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PAID',
      teamMember: { contractorId: 'contractor-1' },
    });

    await expect(contractorService.markPayrollPaid('contractor-1', 'payroll-1')).rejects.toThrow(
      /already marked as paid/i
    );
  });

  it('marks a PENDING record as PAID for the owning contractor', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PENDING',
      teamMember: { contractorId: 'contractor-1' },
    });
    mockPrisma.payrollRecord.update.mockResolvedValue({ id: 'payroll-1', status: 'PAID' });

    const result = (await contractorService.markPayrollPaid('contractor-1', 'payroll-1')) as { status: string };
    expect(result.status).toBe('PAID');
  });

  it('rejects marking a VOID record as paid', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'VOID',
      teamMember: { contractorId: 'contractor-1' },
    });

    await expect(contractorService.markPayrollPaid('contractor-1', 'payroll-1')).rejects.toThrow(/void/i);
  });
});

describe('ContractorService.voidPayroll', () => {
  it('rejects voiding a payroll record belonging to a different contractor (IDOR check)', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PENDING',
      teamMember: { contractorId: 'someone-else' },
    });

    await expect(contractorService.voidPayroll('contractor-1', 'payroll-1')).rejects.toThrow(/not found/i);
  });

  it('rejects voiding an already-PAID record — preserves real payout history', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PAID',
      teamMember: { contractorId: 'contractor-1' },
    });

    await expect(contractorService.voidPayroll('contractor-1', 'payroll-1')).rejects.toThrow(
      /already marked as paid|real payout/i
    );
  });

  it('rejects double-voiding an already-VOID record', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'VOID',
      teamMember: { contractorId: 'contractor-1' },
    });

    await expect(contractorService.voidPayroll('contractor-1', 'payroll-1')).rejects.toThrow(/already voided/i);
  });

  it('voids a PENDING record for the owning contractor, recording the reason', async () => {
    mockPrisma.payrollRecord.findUnique.mockResolvedValue({
      id: 'payroll-1',
      status: 'PENDING',
      teamMember: { contractorId: 'contractor-1' },
    });
    mockPrisma.payrollRecord.update.mockImplementation(({ data }: { data: Record<string, unknown> }) => ({
      id: 'payroll-1',
      ...data,
    }));

    const result = (await contractorService.voidPayroll('contractor-1', 'payroll-1', 'wrong date range')) as {
      status: string;
      notes: string;
    };

    expect(result.status).toBe('VOID');
    expect(result.notes).toMatch(/wrong date range/);
  });
});

describe('ContractorService.generateBulkPayroll', () => {
  const bulkMember = (overrides: Partial<Record<string, unknown>> = {}) => ({
    id: 'member-1',
    roleTitle: 'Electrician Helper',
    worker: { fullName: 'Ravi Kumar' },
    ...overrides,
  });

  it('rejects when no active team members have a pay rate set', async () => {
    mockPrisma.contractorTeamMember.findMany.mockResolvedValue([]);

    await expect(
      contractorService.generateBulkPayroll('contractor-1', '2026-07-08', '2026-07-14')
    ).rejects.toThrow(/no active team members with a pay rate set/i);
  });

  it('only queries active team members with a pay rate configured', async () => {
    mockPrisma.contractorTeamMember.findMany.mockResolvedValue([]);

    await expect(
      contractorService.generateBulkPayroll('contractor-1', '2026-07-08', '2026-07-14')
    ).rejects.toThrow();

    const queryArgs = mockPrisma.contractorTeamMember.findMany.mock.calls[0][0];
    expect(queryArgs.where).toMatchObject({
      contractorId: 'contractor-1',
      active: true,
      payRatePerHour: { not: null },
    });
  });

  it('generates payroll for every eligible member in one call', async () => {
    mockPrisma.contractorTeamMember.findMany.mockResolvedValue([
      bulkMember({ id: 'member-1' }),
      bulkMember({ id: 'member-2', worker: { fullName: 'Sana Sheikh' } }),
    ]);
    // Each member's generatePayroll() call re-fetches itself via assertOwnedTeamMember.
    mockPrisma.contractorTeamMember.findFirst.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(teamMember({ id: where.id }))
    );
    mockPrisma.payrollRecord.findFirst.mockResolvedValue(null); // no overlaps
    mockPrisma.attendance.findMany.mockResolvedValue([{ hoursWorked: 8 }]);
    mockPrisma.payrollRecord.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => data);

    const result = (await contractorService.generateBulkPayroll(
      'contractor-1',
      '2026-07-08',
      '2026-07-14'
    )) as { generatedCount: number; skippedCount: number };

    expect(result.generatedCount).toBe(2);
    expect(result.skippedCount).toBe(0);
  });

  it('collects a per-member failure in "skipped" instead of aborting the whole batch', async () => {
    mockPrisma.contractorTeamMember.findMany.mockResolvedValue([
      bulkMember({ id: 'member-1' }),
      bulkMember({ id: 'member-2', worker: { fullName: 'Sana Sheikh' } }),
    ]);
    mockPrisma.contractorTeamMember.findFirst.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(teamMember({ id: where.id }))
    );
    mockPrisma.payrollRecord.findFirst.mockResolvedValue(null);
    // member-1 has attendance, member-2 has none in the period.
    mockPrisma.attendance.findMany.mockImplementation(({ where }: { where: { teamMemberId: string } }) =>
      Promise.resolve(where.teamMemberId === 'member-1' ? [{ hoursWorked: 8 }] : [])
    );
    mockPrisma.payrollRecord.create.mockImplementation(({ data }: { data: Record<string, unknown> }) => data);

    const result = (await contractorService.generateBulkPayroll(
      'contractor-1',
      '2026-07-08',
      '2026-07-14'
    )) as {
      generatedCount: number;
      skippedCount: number;
      skipped: { teamMemberId: string; workerName: string; reason: string }[];
    };

    expect(result.generatedCount).toBe(1);
    expect(result.skippedCount).toBe(1);
    expect(result.skipped[0]).toMatchObject({ teamMemberId: 'member-2', workerName: 'Sana Sheikh' });
    expect(result.skipped[0].reason).toMatch(/no completed attendance records/i);
  });
});
