import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Plus, ArrowRight, Zap, Droplets, Hammer } from 'lucide-react';
import { bookingApi } from '../../api/booking';
import { useAppSelector } from '../../hooks/redux';
import { Ticket, TicketRow, BookingStamp } from '../../components/ui/Ticket';
import { Button } from '../../components/ui/Form';
import { TicketGridSkeleton } from '../../components/ui/Skeleton';

const quickCategories = [
  { label: 'Electrician', icon: Zap },
  { label: 'Plumber', icon: Droplets },
  { label: 'Carpenter', icon: Hammer },
];

export default function CustomerOverviewPage() {
  const { user } = useAppSelector((s) => s.auth);
  const { data: bookings, isLoading } = useQuery({
    queryKey: ['bookings', 'mine'],
    queryFn: bookingApi.listMine,
  });

  const active = bookings?.filter((b) => !['COMPLETED', 'CANCELLED'].includes(b.status)) ?? [];

  return (
    <div>
      <h1 className="text-2xl font-bold">
        {greeting()}, {user?.fullName.split(' ')[0]}
      </h1>
      <p className="text-steel-500 text-sm mt-1">What needs fixing today?</p>

      <div className="mt-6 grid grid-cols-3 sm:grid-cols-4 gap-3">
        {quickCategories.map(({ label, icon: Icon }) => (
          <Link
            key={label}
            to="/app/book"
            className="ticket flex flex-col items-center gap-2 py-6 hover:-translate-y-0.5 transition-transform"
          >
            <Icon className="h-6 w-6 text-amber-600" strokeWidth={1.75} />
            <span className="text-xs font-display font-semibold">{label}</span>
          </Link>
        ))}
        <Link
          to="/app/book"
          className="flex flex-col items-center justify-center gap-2 py-6 rounded-xl border-2 border-dashed border-steel-300 text-steel-500 hover:border-ink hover:text-ink transition-colors"
        >
          <Plus className="h-6 w-6" strokeWidth={1.75} />
          <span className="text-xs font-display font-semibold">More</span>
        </Link>
      </div>

      <div className="mt-10 flex items-center justify-between mb-4">
        <h2 className="font-display font-semibold text-lg">Active bookings</h2>
        <Link to="/app/bookings" className="text-sm font-semibold text-ink hover:text-amber-600 flex items-center gap-1">
          View all <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isLoading && <TicketGridSkeleton count={2} />}

      {!isLoading && active.length === 0 && (
        <Ticket className="text-center py-10">
          <p className="text-steel-500 text-sm">No active bookings right now.</p>
          <Link to="/app/book" className="inline-block mt-4">
            <Button variant="accent">Book a service</Button>
          </Link>
        </Ticket>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {active.slice(0, 4).map((booking) => (
          <Link key={booking.id} to={`/app/bookings/${booking.id}`}>
            <Ticket className="hover:-translate-y-0.5 transition-transform">
              <TicketRow
                left={
                  <>
                    <span className="font-mono text-xs text-steel-500">#{booking.id.slice(0, 8).toUpperCase()}</span>
                    <h3 className="font-display font-semibold text-base mt-1">{booking.category}</h3>
                  </>
                }
                right={<BookingStamp status={booking.status} />}
              />
            </Ticket>
          </Link>
        ))}
      </div>
    </div>
  );
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
