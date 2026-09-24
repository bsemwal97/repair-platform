import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ShoppingBag, Search, ShoppingCart, Plus, Check } from 'lucide-react';
import { marketplaceApi } from '../../api/marketplace';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { TicketGridSkeleton } from '../../components/ui/Skeleton';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import { addItem } from '../../store/slices/cartSlice';

const categories = [
  { value: '', label: 'All' },
  { value: 'TOOLS', label: 'Tools' },
  { value: 'PAINT', label: 'Paint' },
  { value: 'PLUMBING_ITEMS', label: 'Plumbing' },
  { value: 'ELECTRICAL_ITEMS', label: 'Electrical' },
  { value: 'FURNITURE', label: 'Furniture' },
  { value: 'CONSTRUCTION_MATERIALS', label: 'Construction' },
];

export default function MarketplacePage() {
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const dispatch = useAppDispatch();
  const cartCount = useAppSelector((s) => s.cart.items.reduce((sum, i) => sum + i.quantity, 0));
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const { data: products, isLoading } = useQuery({
    queryKey: ['marketplace', category, search],
    queryFn: () => marketplaceApi.search(category || undefined, search || undefined),
  });

  function handleAddToCart(product: NonNullable<typeof products>[number]) {
    dispatch(
      addItem({ productId: product.id, name: product.name, priceINR: product.priceINR, maxStock: product.stockQty })
    );
    setJustAdded(product.id);
    setTimeout(() => setJustAdded(null), 1200);
  }

  return (
    <div>
      <PageHeader
        title="Marketplace"
        action={
          <Link to="/app/marketplace/cart" className="btn-ghost relative">
            <ShoppingCart className="h-4 w-4" /> Cart
            {cartCount > 0 && (
              <span className="absolute -top-2 -right-2 h-5 w-5 rounded-full bg-amber-500 text-ink text-[10px] font-bold flex items-center justify-center">
                {cartCount}
              </span>
            )}
          </Link>
        }
      />

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-steel-500" />
          <input
            className="input pl-9"
            placeholder="Search tools, paint, materials..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {categories.map((c) => (
          <button
            key={c.value}
            onClick={() => setCategory(c.value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-display font-semibold transition-colors ${
              category === c.value ? 'bg-ink text-canvas' : 'bg-white border border-steel-100 text-steel-700 hover:border-steel-300'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {isLoading && <TicketGridSkeleton count={6} />}
      {!isLoading && (!products || products.length === 0) && (
        <EmptyState icon={ShoppingBag} title="No products found" body="Try a different category or search term." />
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {products?.map((product) => (
          <div key={product.id} className="ticket p-4">
            <div className="aspect-square rounded-lg bg-steel-50 flex items-center justify-center mb-3 overflow-hidden">
              {product.images?.[0] ? (
                <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
              ) : (
                <ShoppingBag className="h-8 w-8 text-steel-300" />
              )}
            </div>
            <h3 className="font-display font-semibold text-sm line-clamp-1">{product.name}</h3>
            <p className="text-xs text-steel-500 line-clamp-2 mt-1">{product.description}</p>
            <div className="mt-3 flex items-center justify-between">
              <span className="font-mono font-semibold text-sm">₹{product.priceINR}</span>
              <span className="text-xs text-steel-500">{product.stockQty} in stock</span>
            </div>
            <button
              className="btn-ghost w-full mt-3 !py-1.5 text-xs"
              onClick={() => handleAddToCart(product)}
              disabled={product.stockQty === 0}
            >
              {justAdded === product.id ? (
                <>
                  <Check className="h-3.5 w-3.5" /> Added
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> Add to cart
                </>
              )}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
