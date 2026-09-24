import { useEffect } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { format } from 'date-fns';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { fetchNotifications, markNotificationRead, markAllNotificationsRead } from '../store/slices/notificationSlice';
import { PageHeader } from '../components/layout/AppShell';
import { EmptyState } from '../components/ui/EmptyState';
import { Button } from '../components/ui/Form';

const typeColor: Record<string, string> = {
  SAFETY_ALERT: 'border-l-signal-500',
  BOOKING: 'border-l-amber-500',
  JOB_STARTED: 'border-l-circuit-500',
  JOB_FINISHED: 'border-l-circuit-500',
  PAYMENT: 'border-l-ink',
  REVIEW_REMINDER: 'border-l-steel-300',
  CHAT_MESSAGE: 'border-l-steel-300',
};

export default function NotificationsPage() {
  const dispatch = useAppDispatch();
  const notifications = useAppSelector((s) => s.notifications.items);

  useEffect(() => {
    dispatch(fetchNotifications());
  }, [dispatch]);

  const hasUnread = notifications.some((n) => !n.readAt);

  return (
    <div className="max-w-xl">
      <PageHeader
        title="Notifications"
        action={
          hasUnread ? (
            <Button variant="ghost" onClick={() => dispatch(markAllNotificationsRead())}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          ) : undefined
        }
      />

      {notifications.length === 0 && (
        <EmptyState icon={Bell} title="No notifications" body="Updates about your bookings and jobs will show up here." />
      )}

      <div className="space-y-2">
        {notifications.map((n) => (
          <button
            key={n.id}
            onClick={() => !n.readAt && dispatch(markNotificationRead(n.id))}
            className={`w-full text-left ticket p-4 border-l-4 ${typeColor[n.type] ?? 'border-l-steel-300'} ${
              !n.readAt ? 'bg-amber-50/40' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-sm">{n.title}</p>
                <p className="text-sm text-steel-500 mt-0.5">{n.body}</p>
              </div>
              {!n.readAt && <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0 mt-1.5" />}
            </div>
            <p className="text-[10px] text-steel-500 mt-2 font-mono">
              {format(new Date(n.createdAt), 'd MMM, h:mm a')}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
