import { Request, Response, NextFunction } from 'express';
import { aiService } from './ai.service';
import { ApiError } from '../../utils/ApiError';

export class AiController {
  async estimateCost(req: Request, res: Response, next: NextFunction) {
    try {
      const { category, description, pricingType, city } = req.body;
      const result = await aiService.estimateCost(category, description, pricingType, city);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async suggestMaterials(req: Request, res: Response, next: NextFunction) {
    try {
      const { category, description } = req.body;
      const result = await aiService.suggestMaterials(category, description);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async smartPricing(req: Request, res: Response, next: NextFunction) {
    try {
      const { category, city, experienceYrs, demandLevel } = req.body;
      const result = await aiService.smartPricing(category, city, experienceYrs, demandLevel);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async chat(req: Request, res: Response, next: NextFunction) {
    try {
      const { message, conversationHistory } = req.body;
      const result = await aiService.chat(message, conversationHistory);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async analyzeComplaint(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await aiService.analyzeComplaint(req.body.complaintText);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async detectImageDamage(req: Request, res: Response, next: NextFunction) {
    try {
      const { imageUrl, category } = req.body;
      const result = await aiService.detectImageDamage(imageUrl, category);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async generateJobSummary(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const result = await aiService.generateJobSummary(req.body.bookingId, req.user.id, req.user.role);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async detectFraud(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const targetUserId = req.params.userId || req.user.id;
      const result = await aiService.detectFraud(targetUserId);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }

  async voiceBooking(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await aiService.voiceBooking(req.body.audioUrl);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
}

export const aiController = new AiController();
