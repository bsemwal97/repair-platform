export type Role = 'CUSTOMER' | 'WORKER' | 'CONTRACTOR' | 'COMPANY' | 'LABOUR_SUPPLIER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED';
export type KycStatus = 'NOT_SUBMITTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export type BookingType = 'INSTANT' | 'SCHEDULED' | 'EMERGENCY';
export type BookingStatus = 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'DISPUTED';
export type PricingType = 'HOURLY' | 'DAILY' | 'PROJECT_BASED';

export type PaymentStatus = 'PENDING' | 'HELD' | 'RELEASED' | 'REFUNDED' | 'FAILED';
export type PaymentMethod = 'UPI' | 'CARD' | 'NET_BANKING' | 'WALLET';

export interface User {
  id: string;
  fullName: string;
  phone: string;
  email?: string | null;
  role: Role;
  status: AccountStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string;
}

export interface WorkerProfile {
  id: string;
  userId: string;
  categories: string[];
  skills: string[];
  languages: string[];
  experienceYrs: number;
  bio?: string | null;
  portfolioImages: string[];
  hourlyRate?: number | null;
  dailyRate?: number | null;
  serviceRadiusKm: number;
  isAvailable: boolean;
  emergencyAvailable: boolean;
  ratingAvg: number;
  ratingCount: number;
  kycStatus: KycStatus;
  user?: { fullName: string };
}

export interface Booking {
  id: string;
  customerId: string;
  primaryWorkerId?: string | null;
  category: string;
  type: BookingType;
  status: BookingStatus;
  pricingType: PricingType;
  materialIncluded: boolean;
  addressText: string;
  latitude?: number | null;
  longitude?: number | null;
  scheduledAt?: string | null;
  estimatedCost: number;
  finalCost?: number | null;
  startedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  bookingId: string;
  type: 'ADVANCE' | 'FINAL';
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  senderId: string;
  type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'VOICE_NOTE' | 'PDF' | 'LOCATION';
  content: string;
  readAt?: string | null;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  readAt?: string | null;
  createdAt: string;
}

export interface SosAlert {
  id: string;
  bookingId: string;
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED' | 'FALSE_ALARM';
  reason?: string | null;
  createdAt: string;
}
