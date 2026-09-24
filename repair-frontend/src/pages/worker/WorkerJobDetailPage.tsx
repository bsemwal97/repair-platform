import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MapPin, IndianRupee, KeyRound, CheckCircle2, Navigation } from 'lucide-react';
import { bookingApi } from '../../api/booking';
import { BookingStamp } from '../../components/ui/Ticket';
import { Button, Input } from '../../components/ui/Form';
import { DetailPageSkeleton } from '../../components/ui/Skeleton';
import { ActiveSosBanner, SosButton } from '../../components/ui/SosControls';
import { useLocationSharing } from '../../hooks/useLocationSharing';

export default function WorkerJobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [startCode, setStartCode] = useState('');
  const [completionCode, setCompletionCode] = useState('');
  const [finalCost, setFinalCost] = useState('');

  const { data: booking, isLoading } = useQuery({
    queryKey: ['bookings', id],
    queryFn: () => bookingApi.getOne(id!),
    enabled: !!id,
  });

  const isActive = booking?.status === 'IN_PROGRESS';
  const location = useLocationSharing(id!, !!isActive);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['bookings'] });

  const requestStartOtp = useMutation({
    mutationFn: () => bookingApi.requestStartOtp(id!),
  });
  const verifyStartOtp = useMutation({
    mutationFn: () => bookingApi.verifyStartOtp(id!, startCode),
    onSuccess: invalidate,
  });
  const requestCompletionOtp = useMutation({
    mutationFn: () => bookingApi.requestCompletionOtp(id!),
  });
  const verifyCompletionOtp = useMutation({
    mutationFn: () => bookingApi.verifyCompletionOtp(id!, completionCode, finalCost ? Number(finalCost) : undefined),
    onSuccess: invalidate,
  });

  if (isLoading) return <DetailPageSkeleton />;
  if (!booking) return <p className="text-steel-500 text-sm">Job not found.</p>;

  return (
    <div className="max-w-2xl">
      <Link to="/worker/jobs" className="inline-flex items-center gap-1.5 text-sm text-steel-500 hover:text-ink mb-6">
        <ArrowLeft className="h-4 w-4" /> Back to jobs
      </Link>

      <ActiveSosBanner bookingId={booking.id} />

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
            <IndianRupee className="h-4 w-4 text-steel-500 shrink-0" />
            <span className="font-mono">₹{booking.estimatedCost} estimated</span>
          </div>
        </div>
      </div>

      {booking.status === 'ACCEPTED' && (
        <div className="mt-6 ticket p-6">
          <h2 className="font-display font-semibold text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-amber-600" /> Start the job
          </h2>
          <p className="text-sm text-steel-500 mt-1">
            Ask the customer for the 6-digit code sent to their phone, then enter it below to begin.
          </p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Button
              variant="ghost"
              onClick={() => requestStartOtp.mutate()}
              loading={requestStartOtp.isPending}
            >
              Send code to customer
            </Button>
            {requestStartOtp.isSuccess && (
              <span className="text-xs text-circuit-700">Code sent to {requestStartOtp.data?.sentTo}</span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Input
              label="Enter code"
              value={startCode}
              onChange={(e) => setStartCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="font-mono tracking-widest w-40"
            />
            <Button
              variant="accent"
              onClick={() => verifyStartOtp.mutate()}
              loading={verifyStartOtp.isPending}
              disabled={startCode.length !== 6}
            >
              Confirm start
            </Button>
          </div>
          {verifyStartOtp.isError && (
            <p className="mt-2 text-sm text-signal-700">Incorrect or expired code. Send a new one and try again.</p>
          )}
        </div>
      )}

      {booking.status === 'IN_PROGRESS' && (
        <div className="mt-6 ticket p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base flex items-center gap-2">
              <Navigation className="h-4 w-4 text-amber-600" /> Location sharing
            </h2>
            <SosButton bookingId={booking.id} />
          </div>
          <p className="text-sm text-steel-500 mt-1">
            {location.sharing
              ? 'Your live location is being shared with the customer.'
              : 'Share your location so the customer can track your arrival.'}
          </p>
          {location.error && <p className="text-xs text-signal-700 mt-2">{location.error}</p>}
          {!location.sharing && (
            <Button variant="ghost" className="mt-3" onClick={() => location.start()}>
              Start sharing location
            </Button>
          )}
          {location.sharing && (
            <span className="inline-flex items-center gap-1.5 mt-3 text-xs font-semibold text-circuit-700">
              <span className="h-2 w-2 rounded-full bg-circuit-500 animate-pulse" /> Sharing live
            </span>
          )}
        </div>
      )}

      {booking.status === 'IN_PROGRESS' && (
        <div className="mt-6 ticket p-6">
          <h2 className="font-display font-semibold text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-circuit-500" /> Complete the job
          </h2>
          <p className="text-sm text-steel-500 mt-1">
            Once the work is done, ask the customer for the completion code.
          </p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <Button
              variant="ghost"
              onClick={() => requestCompletionOtp.mutate()}
              loading={requestCompletionOtp.isPending}
            >
              Send code to customer
            </Button>
            {requestCompletionOtp.isSuccess && (
              <span className="text-xs text-circuit-700">Code sent to {requestCompletionOtp.data?.sentTo}</span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-sm">
            <Input
              label="Completion code"
              value={completionCode}
              onChange={(e) => setCompletionCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="font-mono tracking-widest"
            />
            <Input
              label="Final cost (₹)"
              type="number"
              value={finalCost}
              onChange={(e) => setFinalCost(e.target.value)}
              placeholder={String(booking.estimatedCost)}
            />
          </div>
          <Button
            variant="accent"
            className="mt-4"
            onClick={() => verifyCompletionOtp.mutate()}
            loading={verifyCompletionOtp.isPending}
            disabled={completionCode.length !== 6}
          >
            Mark job complete
          </Button>
          {verifyCompletionOtp.isError && (
            <p className="mt-2 text-sm text-signal-700">Incorrect or expired code. Send a new one and try again.</p>
          )}
        </div>
      )}

      {booking.status === 'COMPLETED' && (
        <div className="mt-6 ticket p-6 text-center">
          <CheckCircle2 className="h-8 w-8 text-circuit-500 mx-auto" />
          <p className="mt-2 font-display font-semibold">Job completed</p>
          <p className="text-sm text-steel-500 mt-1">Final cost: ₹{booking.finalCost}</p>
        </div>
      )}
    </div>
  );
}
