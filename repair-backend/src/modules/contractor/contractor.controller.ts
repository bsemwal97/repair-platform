import { Request, Response, NextFunction } from 'express';
import { contractorService } from './contractor.service';
import { ApiError } from '../../utils/ApiError';

export class ContractorController {
  async addTeamMember(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { workerId, roleTitle } = req.body;
      const member = await contractorService.addTeamMember(req.user.id, workerId, roleTitle);
      res.status(201).json({ success: true, data: member });
    } catch (err) {
      next(err);
    }
  }

  async removeTeamMember(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      await contractorService.removeTeamMember(req.user.id, req.params.teamMemberId);
      res.status(200).json({ success: true, message: 'Team member removed' });
    } catch (err) {
      next(err);
    }
  }

  async listTeam(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const team = await contractorService.listTeam(req.user.id);
      res.status(200).json({ success: true, data: team });
    } catch (err) {
      next(err);
    }
  }

  async checkIn(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { bookingId, notes, latitude, longitude } = req.body;
      const record = await contractorService.checkIn(
        req.user.id,
        req.params.teamMemberId,
        bookingId,
        notes,
        latitude,
        longitude
      );
      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async checkOut(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { notes, latitude, longitude } = req.body;
      const record = await contractorService.checkOut(
        req.user.id,
        req.params.teamMemberId,
        notes,
        latitude,
        longitude
      );
      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async listAttendance(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const teamMemberId = req.query.teamMemberId as string | undefined;
      const records = await contractorService.listAttendance(req.user.id, teamMemberId);
      res.status(200).json({ success: true, data: records });
    } catch (err) {
      next(err);
    }
  }

  async createEquipment(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const equipment = await contractorService.createEquipment(req.user.id, req.body);
      res.status(201).json({ success: true, data: equipment });
    } catch (err) {
      next(err);
    }
  }

  async updateEquipment(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const equipment = await contractorService.updateEquipment(req.user.id, req.params.equipmentId, req.body);
      res.status(200).json({ success: true, data: equipment });
    } catch (err) {
      next(err);
    }
  }

  async listEquipment(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const equipment = await contractorService.listEquipment(req.user.id);
      res.status(200).json({ success: true, data: equipment });
    } catch (err) {
      next(err);
    }
  }

  async assignEquipment(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { bookingId, quantity } = req.body;
      const assignment = await contractorService.assignEquipment(req.user.id, req.params.equipmentId, bookingId, quantity);
      res.status(201).json({ success: true, data: assignment });
    } catch (err) {
      next(err);
    }
  }

  async returnEquipment(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const assignment = await contractorService.returnEquipment(req.user.id, req.params.assignmentId);
      res.status(200).json({ success: true, data: assignment });
    } catch (err) {
      next(err);
    }
  }

  async getDashboard(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const dashboard = await contractorService.getDashboard(req.user.id);
      res.status(200).json({ success: true, data: dashboard });
    } catch (err) {
      next(err);
    }
  }

  async setPayRate(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const member = await contractorService.setPayRate(
        req.user.id,
        req.params.teamMemberId,
        req.body.payRatePerHour
      );
      res.status(200).json({ success: true, data: member });
    } catch (err) {
      next(err);
    }
  }

  async generatePayroll(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { periodStart, periodEnd } = req.body;
      const record = await contractorService.generatePayroll(
        req.user.id,
        req.params.teamMemberId,
        periodStart,
        periodEnd
      );
      res.status(201).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async generateBulkPayroll(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { periodStart, periodEnd } = req.body;
      const result = await contractorService.generateBulkPayroll(req.user.id, periodStart, periodEnd);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async markPayrollPaid(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const record = await contractorService.markPayrollPaid(req.user.id, req.params.payrollId);
      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async voidPayroll(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const record = await contractorService.voidPayroll(req.user.id, req.params.payrollId, req.body.reason);
      res.status(200).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async listPayroll(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const teamMemberId = req.query.teamMemberId as string | undefined;
      const records = await contractorService.listPayroll(req.user.id, teamMemberId);
      res.status(200).json({ success: true, data: records });
    } catch (err) {
      next(err);
    }
  }
}

export const contractorController = new ContractorController();
