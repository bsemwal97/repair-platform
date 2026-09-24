import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, CreditCard, Landmark, Wallet, Smartphone } from 'lucide-react';
import { paymentApi } from '../../api/payment';
import { PaymentStamp } from './Ticket';
import { Button } from './Form';
import { PaymentMethod } from '../../types';

const methodOptions: { value: PaymentMethod; label: string; icon: typeof CreditCard }[] = [
  { value: 'UPI', label: 'UPI', icon: Smartphone },
  { value: 'CARD', label: 'Card', icon: CreditCard },
  { value: 'NET_BANKING', label: 'Net Banking', icon: Landmark },
  { value: 'WALLET', label: 'Wallet', icon: Wallet },
];

export function PaymentPanel({ bookingId, estimatedCost }: { bookingId: string; estimatedCost: number }) {
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [amount, setAmount] = useState(String(Math.round(estimatedCost * 0.3)));
  const [type, setType] = useState<'ADVANCE' | 'FINAL'>('ADVANCE');

  const { data: payments, isLoading } = useQuery({
    queryKey: ['payments', bookingId],
    queryFn: () => paymentApi.listForBooking(bookingId),
  });

  const payMutation = useMutation({
    mutationFn: async () => {
      const { payment, gatewayOrderId } = await paymentApi.initiate(bookingId, type, Number(amount), method);
      // In production this is replaced by the Razorpay/Stripe checkout widget,
      // which calls back here with a real gatewayPaymentId after the user
      // completes payment. The backend gateway is dev-stubbed to auto-approve,
      // so we call confirm immediately with a synthesized reference here.
      return paymentApi.confirm(payment.id, gatewayOrderId, `dev_${Date.now()}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payments', bookingId] }),
  });

  const totalHeld = payments?.filter((p) => p.status === 'HELD').reduce((sum, p) => sum + Number(p.amount), 0) ?? 0;

  return (
    <div className="ticket p-6">
      <h2 className="font-display font-semibold text-base flex items-center gap-2">
        <IndianRupee className="h-4 w-4 text-amber-600" /> Payments
      </h2>

      {!isLoading && payments && payments.length > 0 && (
        <div className="mt-4 space-y-2">
          {payments.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-sm border-b border-dashed border-steel-100 pb-2 last:border-0">
              <span className="text-steel-700">
                {p.type === 'ADVANCE' ? 'Advance' : 'Final'} · {p.method.replace('_', ' ')}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold">₹{p.amount}</span>
                <PaymentStamp status={p.status} />
              </div>
            </div>
          ))}
          {totalHeld > 0 && (
            <p className="text-xs text-steel-500 pt-1">
              ₹{totalHeld} held securely in escrow — released to the worker once the job is marked complete.
            </p>
          )}
        </div>
      )}

      <div className="mt-5 pt-5 border-t border-dashed border-steel-100">
        <p className="text-xs font-display font-semibold uppercase tracking-wide text-steel-500 mb-3">
          Make a payment
        </p>

        <div className="flex gap-2 mb-3">
          {(['ADVANCE', 'FINAL'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`rounded-lg px-3 py-1.5 text-xs font-display font-semibold transition-colors ${
                type === t ? 'bg-ink text-canvas' : 'bg-steel-50 text-steel-700'
              }`}
            >
              {t === 'ADVANCE' ? 'Advance' : 'Final payment'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-2 mb-3">
          {methodOptions.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setMethod(value)}
              className={`flex flex-col items-center gap-1 rounded-lg border-2 py-2.5 text-center transition-colors ${
                method === value ? 'border-ink bg-ink text-canvas' : 'border-steel-100 hover:border-steel-300'
              }`}
            >
              <Icon className={`h-4 w-4 ${method === value ? 'text-amber-500' : 'text-steel-500'}`} />
              <span className="text-[10px] font-semibold">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-end gap-3">
          <div className="flex-1">
            <label className="label">Amount (₹)</label>
            <input
              type="number"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min={1}
            />
          </div>
          <Button
            variant="accent"
            onClick={() => payMutation.mutate()}
            loading={payMutation.isPending}
            disabled={!amount || Number(amount) <= 0}
          >
            Pay now
          </Button>
        </div>

        {payMutation.isError && (
          <p className="mt-2 text-xs text-signal-700">Payment could not be processed. Please try again.</p>
        )}
        {payMutation.isSuccess && (
          <p className="mt-2 text-xs text-circuit-700">Payment held securely — released when the job is complete.</p>
        )}
      </div>
    </div>
  );
}
