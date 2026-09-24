import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, PhoneCall, CheckCircle2 } from 'lucide-react';
import { safetyApi } from '../../api/safety';
import { Button } from './Form';
import { Modal } from './Modal';

export function SosButton({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  const triggerMutation = useMutation({
    mutationFn: () => safetyApi.triggerSos(bookingId, reason || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['safety', 'sos', bookingId] });
      setOpen(false);
      setReason('');
    },
  });

  return (
    <>
      <button className="btn-danger text-sm" onClick={() => setOpen(true)}>
        <ShieldAlert className="h-4 w-4" /> Emergency SOS
      </button>

      <Modal open={open} onClose={() => setOpen(false)} title="Trigger emergency SOS?">
        <p className="text-sm text-steel-500 mb-4">
          This immediately notifies your trusted contacts and flags the booking for review. Only use this if you
          feel unsafe.
        </p>
        <textarea
          className="input min-h-[72px] resize-none mb-4"
          placeholder="What's happening? (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="flex gap-2">
          <Button variant="danger" onClick={() => triggerMutation.mutate()} loading={triggerMutation.isPending}>
            Send SOS now
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </div>
      </Modal>
    </>
  );
}

export function ActiveSosBanner({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient();
  const { data: alerts } = useQuery({
    queryKey: ['safety', 'sos', bookingId],
    queryFn: () => safetyApi.listForBooking(bookingId),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'RESOLVED' | 'FALSE_ALARM' }) =>
      safetyApi.resolve(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['safety', 'sos', bookingId] }),
  });

  const active = alerts?.filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED');
  if (!active || active.length === 0) return null;

  return (
    <div className="mb-4 rounded-xl border-2 border-signal-500 bg-signal-50 p-4">
      {active.map((alert) => (
        <div key={alert.id} className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="h-5 w-5 text-signal-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-display font-semibold text-sm text-signal-700">SOS alert active</p>
              <p className="text-xs text-signal-700/80 mt-0.5">{alert.reason || 'Emergency alert triggered'}</p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              className="text-xs font-semibold text-signal-700 underline"
              onClick={() => resolveMutation.mutate({ id: alert.id, status: 'RESOLVED' })}
            >
              <CheckCircle2 className="h-3.5 w-3.5 inline mr-1" /> Mark resolved
            </button>
            <button
              className="text-xs font-semibold text-steel-500 underline"
              onClick={() => resolveMutation.mutate({ id: alert.id, status: 'FALSE_ALARM' })}
            >
              False alarm
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CheckInPrompt({ bookingId }: { bookingId: string }) {
  const [dismissed, setDismissed] = useState(false);
  const checkInMutation = useMutation({
    mutationFn: (ok: boolean) => safetyApi.checkIn(bookingId, ok),
    onSuccess: () => setDismissed(true),
  });

  if (dismissed) return null;

  return (
    <div className="mb-4 rounded-xl border border-amber-500/40 bg-amber-50 p-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <PhoneCall className="h-4 w-4 text-amber-700" />
        <p className="text-sm text-amber-700 font-medium">Everything OK?</p>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" className="!py-1.5 !px-3 text-xs" onClick={() => checkInMutation.mutate(true)}>
          Yes, all good
        </Button>
        <Button variant="danger" className="!py-1.5 !px-3 text-xs" onClick={() => checkInMutation.mutate(false)}>
          Need help
        </Button>
      </div>
    </div>
  );
}
