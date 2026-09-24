import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin } from 'lucide-react';
import { bookingApi } from '../../api/booking';
import { useAppSelector } from '../../hooks/redux';
import { Ticket, TicketRow, BookingStamp } from '../../components/ui/Ticket';
import { EmptyState } from '../../components/ui/EmptyState';
import { TicketGridSkeleton } from '../../components/ui/Skeleton';
import { Button } from '../../components/ui/Form';

export default function WorkerOverviewPage() {
  const { user } = useAppSelector((s) => s.auth);
  const queryClient = useQueryClient();

  const { data: jobs, isLoading } = useQuery({
    queryKey: ['bookings', 'assigned'],
    queryFn: bookingApi.listAssignedToMe,
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => bookingApi.accept(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bookings'] }),
  });

  const pending = jobs?.filter((j) => j.status === 'PENDING') ?? [];
  const active = jobs?.filter((j) => ['ACCEPTED', 'IN_PROGRESS'].includes(j.status)) ?? [];

  const kycStatus = user?.workerProfile?.kycStatus ?? 'NOT_SUBMITTED';

  return (
    <div>
      <h1 className="text-2xl font-bold">Welcome back, {user?.fullName.split(' ')[0]}</h1>
      <p className="text-steel-500 text-sm mt-1">Here's what's on your ticket board today.</p>

      {kycStatus !== 'VERIFIED' && (
        <div className="mt-4 rounded-lg border border-amber-500/40 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          Your KYC is <strong>{kycStatus.replace('_', ' ').toLowerCase()}</strong>. Verified workers get matched to
          jobs automatically —{' '}
          <Link to="/worker/profile" className="underline font-semibold">
            complete verification
          </Link>
          .
        </div>
      )}

      {isLoading && <TicketGridSkeleton count={2} />}

      {!isLoading && pending.length > 0 && (
        <>
          <h2 className="font-display font-semibold text-lg mt-8 mb-4">New requests</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {pending.map((job) => (
              <Ticket key={job.id}>
                <TicketRow
                  left={
                    <>
                      <span className="font-mono text-xs text-steel-500">#{job.id.slice(0, 8).toUpperCase()}</span>
                      <h3 className="font-display font-semibold text-base mt-1">{job.category}</h3>
                    </>
                  }
                  right={<span className="font-mono font-semibold text-sm">₹{job.estimatedCost}</span>}
                />
                <div className="mt-3 flex items-start gap-1.5 text-sm text-steel-500">
                  <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                  <span className="line-clamp-1">{job.addressText}</span>
                </div>
                <Button
                  variant="accent"
                  className="w-full mt-4"
                  onClick={() => acceptMutation.mutate(job.id)}
                  loading={acceptMutation.isPending && acceptMutation.variables === job.id}
                >
                  Accept job
                </Button>
              </Ticket>
            ))}
          </div>
        </>
      )}

      <h2 className="font-display font-semibold text-lg mt-8 mb-4">Active jobs</h2>
      {!isLoading && active.length === 0 && (
        <EmptyState icon={Briefcase} title="No active jobs" body="Accepted jobs will appear here, ready to start." />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {active.map((job) => (
          <Link key={job.id} to={`/worker/jobs/${job.id}`}>
            <Ticket className="hover:-translate-y-0.5 transition-transform">
              <TicketRow
                left={
                  <>
                    <span className="font-mono text-xs text-steel-500">#{job.id.slice(0, 8).toUpperCase()}</span>
                    <h3 className="font-display font-semibold text-base mt-1">{job.category}</h3>
                  </>
                }
                right={<BookingStamp status={job.status} />}
              />
            </Ticket>
          </Link>
        ))}
      </div>
    </div>
  );
}
