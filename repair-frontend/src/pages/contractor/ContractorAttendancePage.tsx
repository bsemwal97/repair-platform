import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardCheck, MapPin, MapPinOff } from 'lucide-react';
import { format } from 'date-fns';
import { contractorApi } from '../../api/contractor';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';
import { Button } from '../../components/ui/Form';

function getGeolocation(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos),
      () => resolve(null),
      { timeout: 5000 }
    );
  });
}

export default function ContractorAttendancePage() {
  const queryClient = useQueryClient();
  const { data: team, isLoading: teamLoading } = useQuery({ queryKey: ['contractor', 'team'], queryFn: contractorApi.listTeam });
  const { data: attendance, isLoading: attendanceLoading } = useQuery({
    queryKey: ['contractor', 'attendance'],
    queryFn: () => contractorApi.listAttendance(),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['contractor', 'attendance'] });
    queryClient.invalidateQueries({ queryKey: ['contractor', 'dashboard'] });
  };

  const checkInMutation = useMutation({
    mutationFn: async (teamMemberId: string) => {
      const position = await getGeolocation();
      return contractorApi.checkIn(teamMemberId, {
        latitude: position?.coords.latitude,
        longitude: position?.coords.longitude,
      });
    },
    onSuccess: invalidate,
  });

  const checkOutMutation = useMutation({
    mutationFn: async (teamMemberId: string) => {
      const position = await getGeolocation();
      return contractorApi.checkOut(teamMemberId, {
        latitude: position?.coords.latitude,
        longitude: position?.coords.longitude,
      });
    },
    onSuccess: invalidate,
  });

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const attendanceByMember = new Map(
    (attendance ?? [])
      .filter((a) => a.date.slice(0, 10) === todayStr)
      .map((a) => [a.teamMemberId, a])
  );

  const isLoading = teamLoading || attendanceLoading;

  return (
    <div>
      <PageHeader title="Attendance" />

      {isLoading && <Spinner />}
      {!isLoading && (!team || team.length === 0) && (
        <EmptyState icon={ClipboardCheck} title="No team members" body="Add workers to your team to start tracking attendance." />
      )}

      <div className="grid gap-4 sm:grid-cols-2 mb-8">
        {team?.map((member) => {
          const record = attendanceByMember.get(member.id);
          const checkedIn = record?.checkInAt && !record?.checkOutAt;
          return (
            <div key={member.id} className="ticket p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display font-semibold text-sm">{member.worker.fullName}</p>
                  <p className="text-xs text-steel-500">{member.roleTitle || 'Team member'}</p>
                </div>
                {record?.checkInAt && (
                  <span className={`stamp ${record.checkOutAt ? 'stamp-steel' : 'stamp-circuit'}`}>
                    {record.checkOutAt ? 'Checked out' : 'On site'}
                  </span>
                )}
              </div>

              {record && (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-steel-500">
                  {record.locationVerified === true && <MapPin className="h-3 w-3 text-circuit-500" />}
                  {record.locationVerified === false && <MapPinOff className="h-3 w-3 text-signal-500" />}
                  <span>
                    In: {record.checkInAt ? format(new Date(record.checkInAt), 'h:mm a') : '—'}
                    {record.checkOutAt && ` · Out: ${format(new Date(record.checkOutAt), 'h:mm a')}`}
                    {record.hoursWorked != null && ` · ${record.hoursWorked}h`}
                  </span>
                </div>
              )}

              <div className="mt-3">
                {!checkedIn ? (
                  <Button
                    variant="accent"
                    className="w-full"
                    onClick={() => checkInMutation.mutate(member.id)}
                    loading={checkInMutation.isPending && checkInMutation.variables === member.id}
                    disabled={!!record?.checkOutAt}
                  >
                    {record?.checkOutAt ? 'Day complete' : 'Check in'}
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => checkOutMutation.mutate(member.id)}
                    loading={checkOutMutation.isPending && checkOutMutation.variables === member.id}
                  >
                    Check out
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
