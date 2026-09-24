import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, MapPin, Phone } from 'lucide-react';
import { format } from 'date-fns';
import { adminApi } from '../../api/admin';
import { PageHeader } from '../../components/layout/AppShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { Spinner } from '../../components/ui/Spinner';

const escalationLabel: Record<string, string> = {
  LEVEL_1_PUSH: 'Push notified',
  LEVEL_2_SMS: 'SMS sent',
  LEVEL_3_CALL: 'Call placed',
  LEVEL_4_EMERGENCY_CONTACT: 'Emergency contact notified',
  LEVEL_5_POLICE_SUGGESTED: 'Police contact suggested',
};

export default function AdminSafetyPage() {
  const { data: alerts, isLoading } = useQuery({
    queryKey: ['admin', 'sos-alerts'],
    queryFn: adminApi.listActiveSosAlerts,
    refetchInterval: 15000,
  });

  return (
    <div>
      <PageHeader title="Safety & Emergency Dashboard" />

      {isLoading && <Spinner />}
      {!isLoading && (!alerts || alerts.length === 0) && (
        <EmptyState icon={ShieldAlert} title="No active alerts" body="All clear — no SOS alerts currently need attention." />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {alerts?.map((alert) => (
          <div key={alert.id} className="ticket p-5 border-signal-500/40">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-signal-500" />
                <span className="stamp stamp-signal">{alert.status.toLowerCase()}</span>
              </div>
              <span className="text-[10px] text-steel-500 font-mono">
                {format(new Date(alert.createdAt), 'd MMM, h:mm a')}
              </span>
            </div>

            <p className="text-sm mt-3 font-medium">{alert.reason || 'Manual SOS triggered'}</p>

            <div className="mt-3 space-y-1.5 text-xs text-steel-500">
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" /> {alert.booking.category} — {alert.booking.addressText}
              </p>
              {alert.triggeredByUser && (
                <p className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> {alert.triggeredByUser.fullName} · {alert.triggeredByUser.phone}
                </p>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-dashed border-steel-100">
              <span className="text-[10px] font-display font-semibold uppercase tracking-wide text-steel-500">
                {escalationLabel[alert.escalationLevel] ?? alert.escalationLevel}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
