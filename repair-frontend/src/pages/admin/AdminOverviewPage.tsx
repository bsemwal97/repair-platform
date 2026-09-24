import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Users, HardHat, CalendarClock, ShieldAlert, ShieldCheck, ShoppingBag } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { StatGridSkeleton } from '../../components/ui/Skeleton';

export default function AdminOverviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ['admin', 'overview'], queryFn: adminApi.getOverview });

  if (isLoading) return <StatGridSkeleton count={6} />;

  const stats = [
    { label: 'Total users', value: data?.totalUsers ?? 0, icon: Users, to: '/admin/users' },
    { label: 'Verified workers', value: `${data?.verifiedWorkers ?? 0} / ${data?.totalWorkers ?? 0}`, icon: HardHat },
    { label: 'Total bookings', value: data?.totalBookings ?? 0, icon: CalendarClock },
    {
      label: 'Active SOS alerts',
      value: data?.activeSosCount ?? 0,
      icon: ShieldAlert,
      danger: (data?.activeSosCount ?? 0) > 0,
      to: '/admin/safety',
    },
    { label: 'Pending KYC', value: data?.pendingKycCount ?? 0, icon: ShieldCheck, to: '/admin/kyc' },
    { label: 'Active listings', value: data?.totalActiveProducts ?? 0, icon: ShoppingBag, to: '/admin/marketplace' },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold">Platform overview</h1>
      <p className="text-steel-500 text-sm mt-1">Live snapshot across every module.</p>

      <div className="mt-6 grid grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map(({ label, value, icon: Icon, danger, to }) => {
          const card = (
            <div className={`ticket p-5 ${danger ? 'border-signal-500/40 bg-signal-50' : ''} ${to ? 'hover:-translate-y-0.5 transition-transform' : ''}`}>
              <Icon className={`h-5 w-5 mb-3 ${danger ? 'text-signal-500' : 'text-amber-600'}`} strokeWidth={1.75} />
              <p className={`font-mono text-2xl font-semibold ${danger ? 'text-signal-700' : ''}`}>{value}</p>
              <p className="text-xs text-steel-500 mt-1">{label}</p>
            </div>
          );
          return to ? (
            <Link key={label} to={to}>
              {card}
            </Link>
          ) : (
            <div key={label}>{card}</div>
          );
        })}
      </div>

      {data?.bookingsByStatus && data.bookingsByStatus.length > 0 && (
        <div className="mt-8 ticket p-5">
          <h2 className="font-display font-semibold text-sm mb-4">Bookings by status</h2>
          <div className="space-y-2">
            {data.bookingsByStatus.map((b) => (
              <div key={b.status} className="flex items-center justify-between text-sm">
                <span className="text-steel-700">{b.status.replace('_', ' ')}</span>
                <span className="font-mono font-semibold">{b.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
