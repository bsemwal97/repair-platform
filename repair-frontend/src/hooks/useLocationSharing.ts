import { useEffect, useRef, useState } from 'react';
import { trackingApi } from '../api/tracking';

const PING_INTERVAL_MS = 20_000;

export function useLocationSharing(bookingId: string, enabled: boolean) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastPingRef = useRef(0);

  async function start() {
    if (!navigator.geolocation) {
      setError('Location sharing is not supported on this device.');
      return;
    }
    try {
      await trackingApi.giveConsent(bookingId);
    } catch {
      setError('Could not enable tracking consent. Please try again.');
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        if (now - lastPingRef.current < PING_INTERVAL_MS) return;
        lastPingRef.current = now;
        trackingApi
          .ping(bookingId, position.coords.latitude, position.coords.longitude, position.coords.accuracy)
          .catch(() => undefined);
      },
      () => setError('Location permission denied — the customer will not see live tracking.'),
      { enableHighAccuracy: true, maximumAge: 10_000 }
    );
    setSharing(true);
  }

  function stop() {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setSharing(false);
  }

  useEffect(() => {
    if (!enabled && sharing) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => stop, []);

  return { sharing, error, start, stop };
}
