import { Request, Response, NextFunction } from 'express';
import { uploadService } from './upload.service';
import { ApiError } from '../../utils/ApiError';

export class UploadController {
  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { category } = req.body;
      const record = await uploadService.upload(req.user.id, category, req.file as Express.Multer.File);
      res.status(201).json({ success: true, data: record });
    } catch (err) {
      next(err);
    }
  }

  async listMine(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const category = req.query.category as string | undefined;
      const files = await uploadService.listForUser(req.user.id, category);
      res.status(200).json({ success: true, data: files });
    } catch (err) {
      next(err);
    }
  }

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      await uploadService.remove(req.user.id, req.params.id);
      res.status(200).json({ success: true, message: 'File deleted' });
    } catch (err) {
      next(err);
    }
  }
}

export const uploadController = new UploadController();
