import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { format } from 'date-fns';
import { marketplaceApi } from '../../api/marketplace';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Button } from '../../components/ui/Form';

const nextStatus: Record<string, 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | null> = {
  PLACED: 'CONFIRMED',
  CONFIRMED: 'SHIPPED',
  SHIPPED: 'DELIVERED',
  DELIVERED: null,
  CANCELLED: null,
};

const statusStamp: Record<string, string> = {
  PLACED: 'stamp-amber',
  CONFIRMED: 'stamp-circuit',
  SHIPPED: 'stamp-circuit',
  DELIVERED: 'stamp-steel',
  CANCELLED: 'stamp-signal',
};

export default function SellerOrdersPage() {
  const queryClient = useQueryClient();
  const { data: orders, isLoading } = useQuery({
    queryKey: ['marketplace', 'selling'],
    queryFn: marketplaceApi.listOrdersForSeller,
  });

  const advanceMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' }) =>
      marketplaceApi.updateOrderStatus(orderId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['marketplace', 'selling'] }),
  });

  return (
    <div>
      <PageHeader title="Orders to Fulfill" />

      {isLoading && <Spinner />}
      {!isLoading && (!orders || orders.length === 0) && (
        <EmptyState icon={Package} title="No orders yet" body="Orders containing your products will show up here." />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {orders?.map((order) => {
          const next = nextStatus[order.status];
          return (
            <div key={order.id} className="ticket p-4">
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs text-steel-500">#{order.id.slice(0, 8).toUpperCase()}</span>
                <span className={`stamp ${statusStamp[order.status]}`}>{order.status.toLowerCase()}</span>
              </div>
              <p className="text-xs text-steel-500 mt-2">{order.shippingAddress}</p>
              <div className="mt-2 space-y-1">
                {order.items.map((item) => (
                  <p key={item.id} className="text-sm">
                    {item.product.name} <span className="text-steel-500">× {item.quantity}</span>
                  </p>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t border-dashed border-steel-100 flex items-center justify-between">
                <span className="text-xs text-steel-500">{format(new Date(order.createdAt), 'd MMM')}</span>
                <span className="font-mono font-semibold text-sm">₹{order.totalAmount}</span>
              </div>
              {next && (
                <Button
                  variant="accent"
                  className="w-full mt-3 !py-1.5 text-xs"
                  onClick={() => advanceMutation.mutate({ orderId: order.id, status: next })}
                  loading={advanceMutation.isPending && advanceMutation.variables?.orderId === order.id}
                >
                  Mark as {next.toLowerCase()}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
