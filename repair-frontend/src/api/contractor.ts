import { apiClient, ApiResponse } from './client';

export interface ContractorDashboard {
  teamSize: number;
  presentToday: number;
  activeBookings: number;
  equipmentCount: number;
  activeEquipmentAssignments: number;
}

export interface TeamMember {
  id: string;
  workerId: string;
  roleTitle?: string | null;
  active: boolean;
  payRatePerHour?: number | null;
  worker: { fullName: string; phone: string };
}

export interface AttendanceRecord {
  id: string;
  teamMemberId: string;
  date: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  hoursWorked: number | null;
  locationVerified?: boolean | null;
  teamMember: { worker: { fullName: string } };
}

export interface Equipment {
  id: string;
  name: string;
  category?: string | null;
  quantityTotal: number;
  quantityAvailable: number;
  condition?: string | null;
}

export interface EquipmentAssignment {
  id: string;
  equipmentId: string;
  bookingId: string;
  quantity: number;
  assignedAt: string;
  returnedAt: string | null;
}

export interface PayrollRecord {
  id: string;
  teamMemberId: string;
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  ratePerHour: number;
  amount: number;
  status: 'PENDING' | 'PAID' | 'VOID';
  teamMember?: { worker: { fullName: string } };
}

export const contractorApi = {
  async getDashboard() {
    const { data } = await apiClient.get<ApiResponse<ContractorDashboard>>('/contractor/dashboard');
    return data.data;
  },

  async listTeam() {
    const { data } = await apiClient.get<ApiResponse<TeamMember[]>>('/contractor/team');
    return data.data;
  },

  async addTeamMember(workerId: string, roleTitle?: string) {
    const { data } = await apiClient.post<ApiResponse<TeamMember>>('/contractor/team', { workerId, roleTitle });
    return data.data;
  },

  async removeTeamMember(teamMemberId: string) {
    await apiClient.delete(`/contractor/team/${teamMemberId}`);
  },

  async setPayRate(teamMemberId: string, payRatePerHour: number) {
    const { data } = await apiClient.patch<ApiResponse<TeamMember>>(`/contractor/team/${teamMemberId}/pay-rate`, {
      payRatePerHour,
    });
    return data.data;
  },

  // ---- Attendance ----
  async checkIn(teamMemberId: string, opts?: { bookingId?: string; notes?: string; latitude?: number; longitude?: number }) {
    const { data } = await apiClient.post<ApiResponse<AttendanceRecord>>(
      `/contractor/team/${teamMemberId}/check-in`,
      opts ?? {}
    );
    return data.data;
  },

  async checkOut(teamMemberId: string, opts?: { notes?: string; latitude?: number; longitude?: number }) {
    const { data } = await apiClient.post<ApiResponse<AttendanceRecord>>(
      `/contractor/team/${teamMemberId}/check-out`,
      opts ?? {}
    );
    return data.data;
  },

  async listAttendance(teamMemberId?: string) {
    const { data } = await apiClient.get<ApiResponse<AttendanceRecord[]>>('/contractor/attendance', {
      params: teamMemberId ? { teamMemberId } : undefined,
    });
    return data.data;
  },

  // ---- Equipment ----
  async listEquipment() {
    const { data } = await apiClient.get<ApiResponse<Equipment[]>>('/contractor/equipment');
    return data.data;
  },

  async createEquipment(input: { name: string; category?: string; quantityTotal: number; condition?: string }) {
    const { data } = await apiClient.post<ApiResponse<Equipment>>('/contractor/equipment', input);
    return data.data;
  },

  async assignEquipment(equipmentId: string, bookingId: string, quantity: number) {
    const { data } = await apiClient.post<ApiResponse<EquipmentAssignment>>(
      `/contractor/equipment/${equipmentId}/assign`,
      { bookingId, quantity }
    );
    return data.data;
  },

  async returnEquipment(assignmentId: string) {
    const { data } = await apiClient.post<ApiResponse<EquipmentAssignment>>(
      `/contractor/equipment/assignments/${assignmentId}/return`
    );
    return data.data;
  },

  // ---- Payroll ----
  async listPayroll() {
    const { data } = await apiClient.get<ApiResponse<PayrollRecord[]>>('/contractor/payroll');
    return data.data;
  },

  async generatePayroll(teamMemberId: string, periodStart: string, periodEnd: string) {
    const { data } = await apiClient.post<ApiResponse<PayrollRecord>>(
      `/contractor/team/${teamMemberId}/payroll`,
      { periodStart, periodEnd }
    );
    return data.data;
  },

  async generateBulkPayroll(periodStart: string, periodEnd: string) {
    const { data } = await apiClient.post<
      ApiResponse<{ generatedCount: number; skippedCount: number; skipped: { workerName: string; reason: string }[] }>
    >('/contractor/payroll/bulk', { periodStart, periodEnd });
    return data.data;
  },

  async markPayrollPaid(payrollId: string) {
    const { data } = await apiClient.patch<ApiResponse<PayrollRecord>>(`/contractor/payroll/${payrollId}/mark-paid`);
    return data.data;
  },
};
