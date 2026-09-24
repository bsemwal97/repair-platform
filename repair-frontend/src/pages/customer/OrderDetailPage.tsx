import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Package, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';
import { marketplaceApi } from '../../api/marketplace';
import { Spinner } from '../../components/ui/Spinner';

const statusStamp: Record<string, string> = {
  PLACED: 'stamp-amber',
  CONFIRMED: 'stamp-circuit',
  SHIPPED: 'stamp-circuit',
  DELIVERED: 'stamp-steel',
  CANCELLED: 'stamp-signal',
};

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data: orders, isLoading } = useQuery({
    queryKey: ['marketplace', 'orders', 'mine'],
    queryFn: marketplaceApi.listMyOrders,
  });

  const order = orders?.find((o) => o.id === id);

  if (isLoading) return <Spinner />;
  if (!order) return <p className="text-steel-500 text-sm">Order not found.</p>;

  return (
    <div className="max-w-xl">
      <Link to="/app/marketplace/orders" className="inline-flex items-center gap-1.5 text-sm text-steel-500 hover:text-ink mb-6">
        <ArrowLeft className="h-4 w-4" /> Back to orders
      </Link>

      <div className="ticket p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="font-mono text-xs text-steel-500">#{order.id.slice(0, 8).toUpperCase()}</span>
            <h1 className="text-xl font-bold mt-1 flex items-center gap-2">
              <Package className="h-5 w-5 text-amber-600" /> Order
            </h1>
          </div>
          <span className={`stamp ${statusStamp[order.status]}`}>{order.status.toLowerCase()}</span>
        </div>

        <p className="text-sm text-steel-500 mt-3">{order.shippingAddress}</p>
        <p className="text-xs text-steel-500 mt-1">
          Placed {format(new Date(order.createdAt), 'd MMM yyyy, h:mm a')}
        </p>

        <div className="mt-5 pt-5 border-t border-dashed border-steel-100 space-y-3">
          {order.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between text-sm">
              <span>
                {item.product.name} <span className="text-steel-500">× {item.quantity}</span>
              </span>
              <span className="font-mono">₹{item.unitPriceINR * item.quantity}</span>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-dashed border-steel-100 flex items-center justify-between">
          <span className="font-display font-semibold text-sm">Total</span>
          <span className="font-mono font-bold text-lg">₹{order.totalAmount}</span>
        </div>

        {order.status === 'DELIVERED' && (
          <div className="mt-4 flex items-center gap-2 text-circuit-700 text-sm">
            <CheckCircle2 className="h-4 w-4" /> Delivered
          </div>
        )}
      </div>
    </div>
  );
}
