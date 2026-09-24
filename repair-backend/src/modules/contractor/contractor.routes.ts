import { Router } from 'express';
import { contractorController } from './contractor.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  addTeamMemberSchema,
  checkInSchema,
  checkOutSchema,
  createEquipmentSchema,
  updateEquipmentSchema,
  assignEquipmentSchema,
  setPayRateSchema,
  generatePayrollSchema,
  generateBulkPayrollSchema,
  voidPayrollSchema,
} from './contractor.validation';
import { Role } from '@prisma/client';

const router = Router();

// Every route here is for contractor/company accounts managing their own team & resources.
router.use(authenticate, authorize(Role.CONTRACTOR, Role.COMPANY));

router.get('/dashboard', contractorController.getDashboard);

// Team management
router.post('/team', validate(addTeamMemberSchema), contractorController.addTeamMember);
router.get('/team', contractorController.listTeam);
router.delete('/team/:teamMemberId', contractorController.removeTeamMember);

// Attendance
router.post('/team/:teamMemberId/check-in', validate(checkInSchema), contractorController.checkIn);
router.post('/team/:teamMemberId/check-out', validate(checkOutSchema), contractorController.checkOut);
router.get('/attendance', contractorController.listAttendance);

// Equipment tracking
router.post('/equipment', validate(createEquipmentSchema), contractorController.createEquipment);
router.get('/equipment', contractorController.listEquipment);
router.patch('/equipment/:equipmentId', validate(updateEquipmentSchema), contractorController.updateEquipment);
router.post(
  '/equipment/:equipmentId/assign',
  validate(assignEquipmentSchema),
  contractorController.assignEquipment
);
router.post('/equipment/assignments/:assignmentId/return', contractorController.returnEquipment);

// Payroll
router.patch('/team/:teamMemberId/pay-rate', validate(setPayRateSchema), contractorController.setPayRate);
router.post(
  '/team/:teamMemberId/payroll',
  validate(generatePayrollSchema),
  contractorController.generatePayroll
);
router.post(
  '/payroll/bulk',
  validate(generateBulkPayrollSchema),
  contractorController.generateBulkPayroll
);
router.patch('/payroll/:payrollId/mark-paid', contractorController.markPayrollPaid);
router.patch('/payroll/:payrollId/void', validate(voidPayrollSchema), contractorController.voidPayroll);
router.get('/payroll', contractorController.listPayroll);

export default router;
