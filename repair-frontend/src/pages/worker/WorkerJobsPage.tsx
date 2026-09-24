import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Briefcase, MapPin } from 'lucide-react';
import { bookingApi } from '../../api/booking';
import { PageHeader } from '../../components/layout/AppShell';
import { Ticket, TicketRow, BookingStamp } from '../../components/ui/Ticket';
import { EmptyState } from '../../components/ui/EmptyState';
import { TicketGridSkeleton } from '../../components/ui/Skeleton';

export default function WorkerJobsPage() {
  const { data: jobs, isLoading } = useQuery({
    queryKey: ['bookings', 'assigned'],
    queryFn: bookingApi.listAssignedToMe,
  });

  return (
    <div>
      <PageHeader title="All Jobs" />
      {isLoading && <TicketGridSkeleton />}
      {!isLoading && (!jobs || jobs.length === 0) && (
        <EmptyState icon={Briefcase} title="No jobs yet" body="Jobs you accept will show up here." />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {jobs?.map((job) => (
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
              <div className="mt-3 flex items-start gap-1.5 text-sm text-steel-500">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="line-clamp-1">{job.addressText}</span>
              </div>
            </Ticket>
          </Link>
        ))}
      </div>
    </div>
  );
}
