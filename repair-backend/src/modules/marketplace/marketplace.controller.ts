import { Request, Response, NextFunction } from 'express';
import { marketplaceService } from './marketplace.service';
import { ApiError } from '../../utils/ApiError';
import { ProductCategory } from '@prisma/client';

export class MarketplaceController {
  async createProduct(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const product = await marketplaceService.createProduct(req.user.id, req.body);
      res.status(201).json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }

  async updateProduct(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const product = await marketplaceService.updateProduct(req.user.id, req.params.id, req.body);
      res.status(200).json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }

  async deleteProduct(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      await marketplaceService.deleteProduct(req.user.id, req.params.id);
      res.status(200).json({ success: true, message: 'Product delisted' });
    } catch (err) {
      next(err);
    }
  }

  async listMyProducts(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const products = await marketplaceService.listMyProducts(req.user.id);
      res.status(200).json({ success: true, data: products });
    } catch (err) {
      next(err);
    }
  }

  async searchProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const category = req.query.category as ProductCategory | undefined;
      const search = req.query.search as string | undefined;
      const products = await marketplaceService.searchProducts(category, search);
      res.status(200).json({ success: true, data: products });
    } catch (err) {
      next(err);
    }
  }

  async getProduct(req: Request, res: Response, next: NextFunction) {
    try {
      const product = await marketplaceService.getProduct(req.params.id);
      res.status(200).json({ success: true, data: product });
    } catch (err) {
      next(err);
    }
  }

  async placeOrder(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const { shippingAddress, items } = req.body;
      const order = await marketplaceService.placeOrder(req.user.id, shippingAddress, items);
      res.status(201).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }

  async listMyOrders(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const orders = await marketplaceService.listMyOrders(req.user.id);
      res.status(200).json({ success: true, data: orders });
    } catch (err) {
      next(err);
    }
  }

  async listOrdersForSeller(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const orders = await marketplaceService.listOrdersForSeller(req.user.id);
      res.status(200).json({ success: true, data: orders });
    } catch (err) {
      next(err);
    }
  }

  async getOrder(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const order = await marketplaceService.getOrder(req.params.id, req.user.id, req.user.role);
      res.status(200).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }

  async updateOrderStatus(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const order = await marketplaceService.updateOrderStatus(
        req.params.id,
        req.user.id,
        req.user.role,
        req.body.status
      );
      res.status(200).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }

  async cancelOrder(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.user) throw ApiError.unauthorized();
      const order = await marketplaceService.cancelOrder(
        req.params.id,
        req.user.id,
        req.user.role,
        req.body.reason
      );
      res.status(200).json({ success: true, data: order });
    } catch (err) {
      next(err);
    }
  }
}

export const marketplaceController = new MarketplaceController();
