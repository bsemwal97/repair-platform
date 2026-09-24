import { Router } from 'express';
import { marketplaceController } from './marketplace.controller';
import { authenticate } from '../../middleware/auth.middleware';
import { authorize } from '../../middleware/rbac.middleware';
import { validate } from '../../middleware/validate.middleware';
import {
  createProductSchema,
  updateProductSchema,
  createOrderSchema,
  updateOrderStatusSchema,
  cancelOrderSchema,
} from './marketplace.validation';
import { Role } from '@prisma/client';

const SELLER_ROLES = [Role.WORKER, Role.CONTRACTOR, Role.COMPANY, Role.LABOUR_SUPPLIER];

const router = Router();

// Public browsing
router.get('/products/search', marketplaceController.searchProducts);
router.get('/products/:id', marketplaceController.getProduct);

// Seller product management
router.post(
  '/products',
  authenticate,
  authorize(...SELLER_ROLES),
  validate(createProductSchema),
  marketplaceController.createProduct
);
router.get('/products/mine/list', authenticate, authorize(...SELLER_ROLES), marketplaceController.listMyProducts);
router.patch(
  '/products/:id',
  authenticate,
  authorize(...SELLER_ROLES),
  validate(updateProductSchema),
  marketplaceController.updateProduct
);
router.delete('/products/:id', authenticate, authorize(...SELLER_ROLES), marketplaceController.deleteProduct);

// Orders (buyer-side — any authenticated role can buy)
router.post('/orders', authenticate, validate(createOrderSchema), marketplaceController.placeOrder);
router.get('/orders/mine', authenticate, marketplaceController.listMyOrders);
router.get('/orders/selling', authenticate, authorize(...SELLER_ROLES), marketplaceController.listOrdersForSeller);
router.get('/orders/:id', authenticate, marketplaceController.getOrder);
router.patch(
  '/orders/:id/status',
  authenticate,
  authorize(...SELLER_ROLES, Role.ADMIN),
  validate(updateOrderStatusSchema),
  marketplaceController.updateOrderStatus
);
router.patch(
  '/orders/:id/cancel',
  authenticate,
  validate(cancelOrderSchema),
  marketplaceController.cancelOrder
);

export default router;
