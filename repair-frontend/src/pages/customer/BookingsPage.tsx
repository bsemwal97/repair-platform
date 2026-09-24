import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarClock, Plus, MapPin } from 'lucide-react';
import { format } from 'date-fns';
import { bookingApi } from '../../api/booking';
import { PageHeader } from '../../components/layout/AppShell';
import { Ticket, TicketRow, BookingStamp } from '../../components/ui/Ticket';
import { EmptyState } from '../../components/ui/EmptyState';
import { TicketGridSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Form';

export default function CustomerBookingsPage() {
  const { data: bookings, isLoading } = useQuery({
    queryKey: ['bookings', 'mine'],
    queryFn: bookingApi.listMine,
  });

  return (
    <div>
      <PageHeader
        title="My Bookings"
        action={
          <Link to="/app/book">
            <Button variant="accent">
              <Plus className="h-4 w-4" />
              New booking
            </Button>
          </Link>
        }
      />

      {isLoading && <TicketGridSkeleton />}

      {!isLoading && (!bookings || bookings.length === 0) && (
        <EmptyState
          icon={CalendarClock}
          title="No bookings yet"
          body="When you book a service, your job tickets will show up here."
          action={
            <Link to="/app/book">
              <Button variant="accent">Book your first service</Button>
            </Link>
          }
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {bookings?.map((booking) => (
          <Link key={booking.id} to={`/app/bookings/${booking.id}`}>
            <Ticket className="hover:-translate-y-0.5 transition-transform h-full">
              <TicketRow
                left={
                  <>
                    <span className="font-mono text-xs text-steel-500">#{booking.id.slice(0, 8).toUpperCase()}</span>
                    <h3 className="font-display font-semibold text-base mt-1">{booking.category}</h3>
                  </>
                }
                right={<BookingStamp status={booking.status} />}
              />
              <div className="mt-3 flex items-start gap-1.5 text-sm text-steel-500">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="line-clamp-1">{booking.addressText}</span>
              </div>
              <div className="mt-4 pt-3 border-t border-dashed border-steel-100 flex items-center justify-between">
                <span className="text-xs text-steel-500">
                  {format(new Date(booking.createdAt), 'd MMM, h:mm a')}
                </span>
                <span className="font-mono font-semibold text-sm">
                  ₹{booking.finalCost ?? booking.estimatedCost}
                </span>
              </div>
            </Ticket>
          </Link>
        ))}
      </div>
    </div>
  );
}
