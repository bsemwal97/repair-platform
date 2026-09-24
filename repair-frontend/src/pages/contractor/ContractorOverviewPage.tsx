import { useQuery } from '@tanstack/react-query';
import { Users, CalendarClock, Wrench, ClipboardCheck } from 'lucide-react';
import { contractorApi } from '../../api/contractor';
import { StatGridSkeleton } from '../../components/ui/Skeleton';

export default function ContractorOverviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ['contractor', 'dashboard'], queryFn: contractorApi.getDashboard });

  if (isLoading) return <StatGridSkeleton />;

  const stats = [
    { label: 'Team members', value: data?.teamSize ?? 0, icon: Users },
    { label: 'Present today', value: data?.presentToday ?? 0, icon: ClipboardCheck },
    { label: 'Active jobs', value: data?.activeBookings ?? 0, icon: CalendarClock },
    { label: 'Equipment on-site', value: data?.activeEquipmentAssignments ?? 0, icon: Wrench },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold">Crew dashboard</h1>
      <p className="text-steel-500 text-sm mt-1">Your team, jobs, and equipment at a glance.</p>

      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="ticket p-5">
            <Icon className="h-5 w-5 text-amber-600 mb-3" strokeWidth={1.75} />
            <p className="font-mono text-2xl font-semibold">{value}</p>
            <p className="text-xs text-steel-500 mt-1">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
