import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Package } from 'lucide-react';
import { format } from 'date-fns';
import { marketplaceApi } from '../../api/marketplace';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';

const statusStamp: Record<string, string> = {
  PLACED: 'stamp-amber',
  CONFIRMED: 'stamp-circuit',
  SHIPPED: 'stamp-circuit',
  DELIVERED: 'stamp-steel',
  CANCELLED: 'stamp-signal',
};

export default function OrdersPage() {
  const { data: orders, isLoading } = useQuery({
    queryKey: ['marketplace', 'orders', 'mine'],
    queryFn: marketplaceApi.listMyOrders,
  });

  return (
    <div>
      <PageHeader title="Your Orders" />

      {isLoading && <Spinner />}
      {!isLoading && (!orders || orders.length === 0) && (
        <EmptyState icon={Package} title="No orders yet" body="Orders you place in the marketplace will show up here." />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {orders?.map((order) => (
          <Link key={order.id} to={`/app/marketplace/orders/${order.id}`}>
            <div className="ticket p-4 hover:-translate-y-0.5 transition-transform">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="font-mono text-xs text-steel-500">#{order.id.slice(0, 8).toUpperCase()}</span>
                  <p className="text-sm text-steel-700 mt-1">{order.items.length} item(s)</p>
                </div>
                <span className={`stamp ${statusStamp[order.status]}`}>{order.status.toLowerCase()}</span>
              </div>
              <div className="mt-3 pt-3 border-t border-dashed border-steel-100 flex items-center justify-between">
                <span className="text-xs text-steel-500">{format(new Date(order.createdAt), 'd MMM')}</span>
                <span className="font-mono font-semibold text-sm">₹{order.totalAmount}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
