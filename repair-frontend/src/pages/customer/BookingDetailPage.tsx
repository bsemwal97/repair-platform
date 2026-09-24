import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { MapPin, Calendar, IndianRupee, MessageSquare, ArrowLeft } from 'lucide-react';
import { format } from 'date-fns';
import { bookingApi } from '../../api/booking';
import { BookingStamp } from '../../components/ui/Ticket';
import { Button } from '../../components/ui/Form';
import { DetailPageSkeleton } from '../../components/ui/Skeleton';
import { PaymentPanel } from '../../components/ui/PaymentPanel';
import { LiveTrackingPanel } from '../../components/ui/LiveTrackingPanel';
import { SosButton, ActiveSosBanner, CheckInPrompt } from '../../components/ui/SosControls';
import { ReviewPanel } from '../../components/ui/ReviewPanel';

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);

  const { data: booking, isLoading } = useQuery({
    queryKey: ['bookings', id],
    queryFn: () => bookingApi.getOne(id!),
    enabled: !!id,
  });

  const cancelMutation = useMutation({
    mutationFn: () => bookingApi.cancel(id!, cancelReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      setShowCancelForm(false);
    },
  });

  if (isLoading) return <DetailPageSkeleton />;
  if (!booking) return <p className="text-steel-500 text-sm">Booking not found.</p>;

  const canCancel = !['COMPLETED', 'CANCELLED'].includes(booking.status);
  const isActive = booking.status === 'IN_PROGRESS';

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link to="/app/bookings" className="inline-flex items-center gap-1.5 text-sm text-steel-500 hover:text-ink mb-6">
          <ArrowLeft className="h-4 w-4" /> Back to bookings
        </Link>

        <ActiveSosBanner bookingId={booking.id} />
        {isActive && <CheckInPrompt bookingId={booking.id} />}

        <div className="ticket p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs text-steel-500">#{booking.id.slice(0, 8).toUpperCase()}</span>
              <h1 className="text-2xl font-bold mt-1">{booking.category}</h1>
            </div>
            <BookingStamp status={booking.status} />
          </div>

          <div className="mt-6 space-y-3 text-sm">
            <div className="flex items-start gap-2.5">
              <MapPin className="h-4 w-4 text-steel-500 mt-0.5 shrink-0" />
              <span>{booking.addressText}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-steel-500 shrink-0" />
              <span>
                {booking.scheduledAt
                  ? format(new Date(booking.scheduledAt), 'd MMM yyyy, h:mm a')
                  : `Booked ${format(new Date(booking.createdAt), 'd MMM yyyy, h:mm a')}`}
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <IndianRupee className="h-4 w-4 text-steel-500 shrink-0" />
              <span className="font-mono">
                {booking.finalCost ? `₹${booking.finalCost} (final)` : `₹${booking.estimatedCost} (estimated)`}
              </span>
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-dashed border-steel-100 flex flex-wrap gap-3">
            <Link to={`/app/messages?booking=${booking.id}`}>
              <Button variant="ghost">
                <MessageSquare className="h-4 w-4" /> Message worker
              </Button>
            </Link>
            {isActive && <SosButton bookingId={booking.id} />}
            {canCancel && !showCancelForm && (
              <Button variant="ghost" onClick={() => setShowCancelForm(true)}>
                Cancel booking
              </Button>
            )}
          </div>

          {showCancelForm && (
            <div className="mt-4 rounded-lg border border-signal-500/30 bg-signal-50 p-4">
              <label className="label">Reason for cancelling</label>
              <textarea
                className="input min-h-[72px] resize-none"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Let us know what happened"
              />
              <div className="mt-3 flex gap-2">
                <Button
                  variant="danger"
                  onClick={() => cancelMutation.mutate()}
                  loading={cancelMutation.isPending}
                  disabled={cancelReason.trim().length < 3}
                >
                  Confirm cancellation
                </Button>
                <Button variant="ghost" onClick={() => setShowCancelForm(false)}>
                  Never mind
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <BookingTimeline status={booking.status} />
      <LiveTrackingPanel bookingId={booking.id} isActive={isActive} />
      {booking.status === 'COMPLETED' && <ReviewPanel bookingId={booking.id} />}
      {booking.status !== 'CANCELLED' && (
        <PaymentPanel bookingId={booking.id} estimatedCost={booking.estimatedCost} />
      )}
    </div>
  );
}

function BookingTimeline({ status }: { status: string }) {
  const steps = ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED'];
  const currentIndex = steps.indexOf(status);
  const isTerminalFailure = status === 'CANCELLED' || status === 'DISPUTED';

  if (isTerminalFailure) return null;

  return (
    <div className="ticket p-6">
      <h2 className="font-display font-semibold text-sm mb-4">Job progress</h2>
      <div className="flex items-center">
        {steps.map((step, i) => (
          <div key={step} className="flex items-center flex-1 last:flex-none">
            <div
              className={`h-3 w-3 rounded-full shrink-0 ${
                i <= currentIndex ? 'bg-circuit-500' : 'bg-steel-100'
              }`}
            />
            {i < steps.length - 1 && (
              <div className={`h-0.5 flex-1 mx-1 ${i < currentIndex ? 'bg-circuit-500' : 'bg-steel-100'}`} />
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-between mt-2 text-xs text-steel-500 font-medium">
        <span>Requested</span>
        <span>Accepted</span>
        <span>In progress</span>
        <span>Done</span>
      </div>
    </div>
  );
}
