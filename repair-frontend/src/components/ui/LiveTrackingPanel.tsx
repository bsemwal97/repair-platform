import { useQuery } from '@tanstack/react-query';
import { Navigation, Clock, Route as RouteIcon } from 'lucide-react';
import { trackingApi } from '../../api/tracking';

const VIEWBOX = 320;
const PADDING = 32;

export function LiveTrackingPanel({ bookingId, isActive }: { bookingId: string; isActive: boolean }) {
  const { data: status } = useQuery({
    queryKey: ['tracking', 'live', bookingId],
    queryFn: () => trackingApi.getLiveStatus(bookingId),
    enabled: isActive,
    refetchInterval: isActive ? 8000 : false,
    retry: false,
  });

  const { data: route } = useQuery({
    queryKey: ['tracking', 'route', bookingId],
    queryFn: () => trackingApi.getRouteHistory(bookingId),
    enabled: isActive,
    refetchInterval: isActive ? 8000 : false,
    retry: false,
  });

  if (!isActive) return null;
  if (!status?.liveLocation && (!route || route.length === 0)) {
    return (
      <div className="ticket p-6">
        <h2 className="font-display font-semibold text-base flex items-center gap-2">
          <Navigation className="h-4 w-4 text-amber-600" /> Live tracking
        </h2>
        <p className="text-sm text-steel-500 mt-2">
          Location sharing will appear here once your worker starts the job and enables tracking.
        </p>
      </div>
    );
  }

  const points = route?.map((p) => ({ lat: p.latitude, lng: p.longitude })) ?? [];
  if (status?.liveLocation) points.push({ lat: status.liveLocation.latitude, lng: status.liveLocation.longitude });

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const spanLat = maxLat - minLat || 0.001;
  const spanLng = maxLng - minLng || 0.001;

  function project(lat: number, lng: number) {
    const x = PADDING + ((lng - minLng) / spanLng) * (VIEWBOX - PADDING * 2);
    const y = VIEWBOX - PADDING - ((lat - minLat) / spanLat) * (VIEWBOX - PADDING * 2);
    return { x, y };
  }

  const pathPoints = points.map((p) => project(p.lat, p.lng));
  const pathD = pathPoints.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  const current = pathPoints[pathPoints.length - 1];

  return (
    <div className="ticket p-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display font-semibold text-base flex items-center gap-2">
          <Navigation className="h-4 w-4 text-amber-600" /> Live tracking
        </h2>
        {status?.lastPingAt && (
          <span className="text-[10px] text-steel-500 font-mono">
            updated {new Date(status.lastPingAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      <div className="mt-4 rounded-xl overflow-hidden border border-steel-100 bg-ink-900 relative">
        <svg viewBox={`0 0 ${VIEWBOX} ${VIEWBOX}`} className="w-full aspect-square">
          <defs>
            <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(246,243,236,0.06)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={VIEWBOX} height={VIEWBOX} fill="url(#grid)" />

          {pathPoints.length > 1 && (
            <path d={pathD} fill="none" stroke="#F5A300" strokeWidth="2" strokeDasharray="4 4" opacity="0.7" />
          )}

          {pathPoints.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r="2.5" fill="#8B96B3" />
          ))}

          {current && (
            <g>
              <circle cx={current.x} cy={current.y} r="10" fill="#F5A300" opacity="0.25">
                <animate attributeName="r" values="8;16;8" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.35;0;0.35" dur="2s" repeatCount="indefinite" />
              </circle>
              <circle cx={current.x} cy={current.y} r="6" fill="#F5A300" stroke="#14213D" strokeWidth="2" />
            </g>
          )}
        </svg>
      </div>

      {status && (
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <Stat icon={Clock} label="Elapsed" value={`${status.elapsedMinutes} min`} />
          <Stat icon={RouteIcon} label="Distance" value={`${status.distanceCoveredKm} km`} />
          <Stat
            icon={Navigation}
            label="Progress"
            value={status.completionPercentage != null ? `${status.completionPercentage}%` : '—'}
          />
        </div>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Clock; label: string; value: string }) {
  return (
    <div className="rounded-lg bg-steel-50 py-2.5">
      <Icon className="h-3.5 w-3.5 text-steel-500 mx-auto mb-1" />
      <p className="font-mono font-semibold text-sm">{value}</p>
      <p className="text-[10px] text-steel-500">{label}</p>
    </div>
  );
}
