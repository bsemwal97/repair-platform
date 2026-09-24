import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Trash2, ShoppingCart, ArrowLeft, Minus, Plus } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import { removeItem, setQuantity, clearCart } from '../../store/slices/cartSlice';
import { marketplaceApi } from '../../api/marketplace';
import { PageHeader } from '../../components/layout/AppShell';
import { Button, Input } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';

export default function CartPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const items = useAppSelector((s) => s.cart.items);
  const [address, setAddress] = useState('');

  const total = items.reduce((sum, i) => sum + i.priceINR * i.quantity, 0);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      marketplaceApi.placeOrder(
        address,
        items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
      ),
    onSuccess: (order) => {
      dispatch(clearCart());
      navigate(`/app/marketplace/orders/${order.id}`);
    },
  });

  return (
    <div className="max-w-xl">
      <Link to="/app/marketplace" className="inline-flex items-center gap-1.5 text-sm text-steel-500 hover:text-ink mb-6">
        <ArrowLeft className="h-4 w-4" /> Continue shopping
      </Link>
      <PageHeader title="Your Cart" />

      {items.length === 0 && (
        <EmptyState
          icon={ShoppingCart}
          title="Your cart is empty"
          body="Add some tools or materials from the marketplace."
          action={
            <Link to="/app/marketplace">
              <Button variant="accent">Browse marketplace</Button>
            </Link>
          }
        />
      )}

      {items.length > 0 && (
        <>
          <div className="space-y-3 mb-6">
            {items.map((item) => (
              <div key={item.productId} className="ticket p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{item.name}</p>
                  <p className="font-mono text-xs text-steel-500">₹{item.priceINR} each</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    className="h-7 w-7 rounded-full border border-steel-300 flex items-center justify-center hover:bg-steel-50"
                    onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity - 1 }))}
                    disabled={item.quantity <= 1}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-mono text-sm w-6 text-center">{item.quantity}</span>
                  <button
                    className="h-7 w-7 rounded-full border border-steel-300 flex items-center justify-center hover:bg-steel-50"
                    onClick={() => dispatch(setQuantity({ productId: item.productId, quantity: item.quantity + 1 }))}
                    disabled={item.quantity >= item.maxStock}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    className="p-1.5 text-steel-500 hover:text-signal-500"
                    onClick={() => dispatch(removeItem(item.productId))}
                    aria-label="Remove"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="ticket p-5">
            <div className="flex items-center justify-between text-sm mb-4">
              <span className="text-steel-500">Total</span>
              <span className="font-mono font-semibold text-lg">₹{total}</span>
            </div>

            <Input
              label="Shipping address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Flat, street, landmark, city"
            />

            <Button
              variant="accent"
              className="w-full mt-4"
              onClick={() => checkoutMutation.mutate()}
              loading={checkoutMutation.isPending}
              disabled={address.trim().length < 5}
            >
              Place order
            </Button>
            {checkoutMutation.isError && (
              <p className="text-xs text-signal-700 mt-2">
                Could not place the order — a product may be out of stock. Please review your cart.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
