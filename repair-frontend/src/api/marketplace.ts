import { apiClient, ApiResponse } from './client';

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  priceINR: number;
  stockQty: number;
  images: string[];
  status: string;
  seller?: { fullName: string };
}

export interface OrderItem {
  id: string;
  productId: string;
  quantity: number;
  unitPriceINR: number;
  product: Product;
}

export interface MarketplaceOrder {
  id: string;
  status: 'PLACED' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  totalAmount: number;
  shippingAddress: string;
  items: OrderItem[];
  createdAt: string;
}

export const marketplaceApi = {
  async search(category?: string, search?: string) {
    const { data } = await apiClient.get<ApiResponse<Product[]>>('/marketplace/products/search', {
      params: { category, search },
    });
    return data.data;
  },

  async placeOrder(shippingAddress: string, items: { productId: string; quantity: number }[]) {
    const { data } = await apiClient.post<ApiResponse<MarketplaceOrder>>('/marketplace/orders', {
      shippingAddress,
      items,
    });
    return data.data;
  },

  async listMyOrders() {
    const { data } = await apiClient.get<ApiResponse<MarketplaceOrder[]>>('/marketplace/orders/mine');
    return data.data;
  },

  async cancelOrder(orderId: string, reason: string) {
    const { data } = await apiClient.patch<ApiResponse<MarketplaceOrder>>(`/marketplace/orders/${orderId}/cancel`, {
      reason,
    });
    return data.data;
  },

  // ---- Seller ----

  async createProduct(input: {
    name: string;
    description: string;
    category: string;
    priceINR: number;
    stockQty: number;
    images?: string[];
  }) {
    const { data } = await apiClient.post<ApiResponse<Product>>('/marketplace/products', input);
    return data.data;
  },

  async updateProduct(productId: string, input: Partial<{ name: string; description: string; priceINR: number; stockQty: number; status: string }>) {
    const { data } = await apiClient.patch<ApiResponse<Product>>(`/marketplace/products/${productId}`, input);
    return data.data;
  },

  async deleteProduct(productId: string) {
    await apiClient.delete(`/marketplace/products/${productId}`);
  },

  async listMyProducts() {
    const { data } = await apiClient.get<ApiResponse<Product[]>>('/marketplace/products/mine/list');
    return data.data;
  },

  async listOrdersForSeller() {
    const { data } = await apiClient.get<ApiResponse<MarketplaceOrder[]>>('/marketplace/orders/selling');
    return data.data;
  },

  async updateOrderStatus(orderId: string, status: 'CONFIRMED' | 'SHIPPED' | 'DELIVERED') {
    const { data } = await apiClient.patch<ApiResponse<MarketplaceOrder>>(`/marketplace/orders/${orderId}/status`, {
      status,
    });
    return data.data;
  },
};

