import { useQuery } from '@tanstack/react-query';
import { IndianRupee, TrendingUp } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { PageHeader } from '../../components/layout/AppShell';
import { Spinner } from '../../components/ui/Spinner';
import { BarChart } from '../../components/ui/BarChart';

export default function AdminReportsPage() {
  const { data: earnings, isLoading: loadingEarnings } = useQuery({
    queryKey: ['admin', 'earnings'],
    queryFn: adminApi.getEarningsReport,
  });
  const { data: categories, isLoading: loadingCategories } = useQuery({
    queryKey: ['admin', 'bookings-by-category'],
    queryFn: adminApi.getBookingsByCategoryReport,
  });

  if (loadingEarnings || loadingCategories) return <Spinner />;

  const earningsStats = earnings
    ? [
        { label: 'Held in escrow', value: earnings.held.totalINR, count: earnings.held.count },
        { label: 'Released to workers', value: earnings.released.totalINR, count: earnings.released.count },
        { label: 'Refunded', value: earnings.refunded.totalINR, count: earnings.refunded.count },
        { label: 'Pending', value: earnings.pending.totalINR, count: earnings.pending.count },
      ]
    : [];

  return (
    <div>
      <PageHeader title="Reports & Earnings" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {earningsStats.map((s) => (
          <div key={s.label} className="ticket p-5">
            <IndianRupee className="h-5 w-5 text-amber-600 mb-3" strokeWidth={1.75} />
            <p className="font-mono text-xl font-semibold">₹{s.value.toLocaleString('en-IN')}</p>
            <p className="text-xs text-steel-500 mt-1">{s.label}</p>
            <p className="text-[10px] text-steel-500">{s.count} payment{s.count === 1 ? '' : 's'}</p>
          </div>
        ))}
      </div>

      <div className="ticket p-6">
        <h2 className="font-display font-semibold text-base flex items-center gap-2 mb-5">
          <TrendingUp className="h-4 w-4 text-amber-600" /> Revenue by category
        </h2>
        {categories && categories.length > 0 ? (
          <BarChart
            data={categories.map((c) => ({ label: c.category, value: c.totalRevenueINR }))}
            valueFormatter={(v) => `₹${v.toLocaleString('en-IN')}`}
          />
        ) : (
          <p className="text-sm text-steel-500">No completed bookings with revenue yet.</p>
        )}
      </div>
    </div>
  );
}
