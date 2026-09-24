import { Request, Response, NextFunction } from 'express';
import { otpService } from './otp.service';
import { ApiError } from '../../utils/ApiError';

export class OtpController {
  async send(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { channel, purpose } = req.body;
      const result = await otpService.send(req.user.id, channel, purpose);
      res.status(200).json({
        success: true,
        message: `OTP sent to ${result.destination}`,
        data: { expiresAt: result.expiresAt },
      });
    } catch (err) {
      next(err);
    }
  }

  async verify(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { channel, purpose, code } = req.body;
      const result = await otpService.verify(req.user.id, channel, purpose, code);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const otpController = new OtpController();
