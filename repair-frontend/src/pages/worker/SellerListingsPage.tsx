import { useState, FormEvent } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, ShoppingBag, Trash2, Pencil, Package } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppSelector } from '../../hooks/redux';
import { marketplaceApi } from '../../api/marketplace';
import { PageHeader } from '../../components/layout/AppShell';
import { Input, Select, Button } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Modal } from '../../components/ui/Modal';

const categoryOptions = [
  { value: 'TOOLS', label: 'Tools' },
  { value: 'PAINT', label: 'Paint' },
  { value: 'PLUMBING_ITEMS', label: 'Plumbing Items' },
  { value: 'ELECTRICAL_ITEMS', label: 'Electrical Items' },
  { value: 'FURNITURE', label: 'Furniture' },
  { value: 'CONSTRUCTION_MATERIALS', label: 'Construction Materials' },
];

export default function SellerListingsPage() {
  const queryClient = useQueryClient();
  const role = useAppSelector((s) => s.auth.user?.role);
  const basePath = role === 'WORKER' ? '/worker' : '/contractor';
  const { data: products, isLoading } = useQuery({
    queryKey: ['marketplace', 'mine'],
    queryFn: marketplaceApi.listMyProducts,
  });

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('TOOLS');
  const [priceINR, setPriceINR] = useState('');
  const [stockQty, setStockQty] = useState('1');

  const createMutation = useMutation({
    mutationFn: () =>
      marketplaceApi.createProduct({
        name,
        description,
        category,
        priceINR: Number(priceINR),
        stockQty: Number(stockQty),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['marketplace', 'mine'] });
      setShowForm(false);
      setName('');
      setDescription('');
      setPriceINR('');
      setStockQty('1');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => marketplaceApi.deleteProduct(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['marketplace', 'mine'] }),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (name && description && priceINR) createMutation.mutate();
  }

  return (
    <div>
      <PageHeader
        title="My Listings"
        action={
          <div className="flex gap-2">
            <Link to={`${basePath}/selling-orders`} className="btn-ghost">
              <Package className="h-4 w-4" /> Orders to fulfill
            </Link>
            <Button variant="accent" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" /> New listing
            </Button>
          </div>
        }
      />

      <Modal open={showForm} onClose={() => setShowForm(false)} title="New listing">
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bosch drill machine" />
          <div>
            <label className="label">Description</label>
            <textarea
              className="input min-h-[72px] resize-none"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Condition, brand, what's included"
            />
          </div>
          <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {categoryOptions.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Price (₹)" type="number" value={priceINR} onChange={(e) => setPriceINR(e.target.value)} />
            <Input label="Stock quantity" type="number" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
          </div>
          <Button type="submit" variant="accent" className="w-full" loading={createMutation.isPending}>
            Publish listing
          </Button>
        </form>
      </Modal>

      {isLoading && <Spinner />}
      {!isLoading && (!products || products.length === 0) && (
        <EmptyState icon={ShoppingBag} title="No listings yet" body="Sell tools, materials, or equipment to other customers and workers." />
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products?.map((product) => (
          <div key={product.id} className="ticket p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display font-semibold text-sm">{product.name}</h3>
              <span
                className={`stamp ${
                  product.status === 'ACTIVE' ? 'stamp-circuit' : product.status === 'OUT_OF_STOCK' ? 'stamp-amber' : 'stamp-signal'
                }`}
              >
                {product.status.replace('_', ' ').toLowerCase()}
              </span>
            </div>
            <p className="text-xs text-steel-500 line-clamp-2 mt-1">{product.description}</p>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="font-mono font-semibold">₹{product.priceINR}</span>
              <span className="text-xs text-steel-500">{product.stockQty} in stock</span>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                className="btn-ghost !py-1.5 text-xs flex-1"
                onClick={() =>
                  marketplaceApi
                    .updateProduct(product.id, { stockQty: product.stockQty + 5 })
                    .then(() => queryClient.invalidateQueries({ queryKey: ['marketplace', 'mine'] }))
                }
              >
                <Pencil className="h-3.5 w-3.5" /> Restock +5
              </button>
              <button
                className="btn-danger !py-1.5 text-xs flex-1"
                onClick={() => deleteMutation.mutate(product.id)}
                disabled={deleteMutation.isPending}
              >
                <Trash2 className="h-3.5 w-3.5" /> Delist
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
