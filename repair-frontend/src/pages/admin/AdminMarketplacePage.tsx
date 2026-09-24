import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, ShoppingBag, Ban, PackageX, RotateCcw } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { RowListSkeleton } from '../../components/ui/Skeleton';

type StatusFilter = 'ALL' | 'ACTIVE' | 'OUT_OF_STOCK' | 'DELISTED';

const filters: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'OUT_OF_STOCK', label: 'Out of stock' },
  { value: 'DELISTED', label: 'Delisted' },
];

export default function AdminMarketplacePage() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const queryClient = useQueryClient();

  const { data: products, isLoading } = useQuery({
    queryKey: ['admin', 'marketplace-products', statusFilter, search],
    queryFn: () => adminApi.listAllProducts(statusFilter === 'ALL' ? undefined : statusFilter, search || undefined),
  });

  const moderateMutation = useMutation({
    mutationFn: ({ productId, status }: { productId: string; status: 'ACTIVE' | 'OUT_OF_STOCK' | 'DELISTED' }) =>
      adminApi.moderateProduct(productId, status, 'Moderated by admin'),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'marketplace-products'] }),
  });

  return (
    <div>
      <PageHeader title="Marketplace Moderation" />

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-steel-500" />
          <input
            className="input pl-9"
            placeholder="Search products"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setStatusFilter(f.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-display font-semibold transition-colors ${
              statusFilter === f.value ? 'bg-ink text-canvas' : 'bg-white border border-steel-100 text-steel-700 hover:border-steel-300'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading && <RowListSkeleton />}
      {!isLoading && (!products || products.length === 0) && (
        <EmptyState icon={ShoppingBag} title="No matching products" body="Try a different filter or search term." />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {products?.map((product) => (
          <div key={product.id} className="ticket p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-sm">{product.name}</h3>
                <p className="text-xs text-steel-500">by {product.seller?.fullName ?? 'Unknown seller'}</p>
              </div>
              <span className="font-mono font-semibold text-sm">₹{product.priceINR}</span>
            </div>
            <span
              className={`stamp mt-2 ${
                product.status === 'ACTIVE' ? 'stamp-circuit' : product.status === 'OUT_OF_STOCK' ? 'stamp-amber' : 'stamp-signal'
              }`}
            >
              {product.status.replace('_', ' ').toLowerCase()}
            </span>

            <div className="mt-3 flex gap-2 flex-wrap">
              {product.status !== 'ACTIVE' && (
                <button
                  className="btn-ghost !py-1.5 text-xs flex-1"
                  onClick={() => moderateMutation.mutate({ productId: product.id, status: 'ACTIVE' })}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reactivate
                </button>
              )}
              {product.status !== 'OUT_OF_STOCK' && (
                <button
                  className="btn-ghost !py-1.5 text-xs flex-1"
                  onClick={() => moderateMutation.mutate({ productId: product.id, status: 'OUT_OF_STOCK' })}
                >
                  <PackageX className="h-3.5 w-3.5" /> Mark OOS
                </button>
              )}
              {product.status !== 'DELISTED' && (
                <button
                  className="btn-danger !py-1.5 text-xs flex-1"
                  onClick={() => moderateMutation.mutate({ productId: product.id, status: 'DELISTED' })}
                >
                  <Ban className="h-3.5 w-3.5" /> Delist
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
