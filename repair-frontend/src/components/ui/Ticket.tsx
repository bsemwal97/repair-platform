import { ReactNode } from 'react';
import { BookingStatus, KycStatus, PaymentStatus } from '../../types';

export function Ticket({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`ticket p-5 ${className}`}>{children}</div>;
}

export function TicketRow({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">{left}</div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );
}

const bookingStampStyle: Record<BookingStatus, string> = {
  PENDING: 'stamp-amber',
  ACCEPTED: 'stamp-circuit',
  IN_PROGRESS: 'stamp-circuit',
  COMPLETED: 'stamp-steel',
  CANCELLED: 'stamp-signal',
  DISPUTED: 'stamp-signal',
};

const bookingStampLabel: Record<BookingStatus, string> = {
  PENDING: 'Awaiting worker',
  ACCEPTED: 'Accepted',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Disputed',
};

export function BookingStamp({ status }: { status: BookingStatus }) {
  return <span className={`stamp ${bookingStampStyle[status]}`}>{bookingStampLabel[status]}</span>;
}

const kycStampStyle: Record<KycStatus, string> = {
  NOT_SUBMITTED: 'stamp-steel',
  PENDING: 'stamp-amber',
  VERIFIED: 'stamp-circuit',
  REJECTED: 'stamp-signal',
};

export function KycStamp({ status }: { status: KycStatus }) {
  return <span className={`stamp ${kycStampStyle[status]}`}>{status.replace('_', ' ').toLowerCase()}</span>;
}

const paymentStampStyle: Record<PaymentStatus, string> = {
  PENDING: 'stamp-amber',
  HELD: 'stamp-circuit',
  RELEASED: 'stamp-steel',
  REFUNDED: 'stamp-steel',
  FAILED: 'stamp-signal',
};

export function PaymentStamp({ status }: { status: PaymentStatus }) {
  return <span className={`stamp ${paymentStampStyle[status]}`}>{status.toLowerCase()}</span>;
}
