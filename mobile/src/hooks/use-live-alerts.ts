import { useEffect, useState } from 'react';

import { fetchAlerts, type Alert } from '../api';
import { WS_URL } from '../config';

export type ConnectionStatus = 'connecting' | 'live' | 'reconnecting';

const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 10000;

/**
 * Alerts for one site, newest first, kept up to date over a WebSocket.
 *
 * If the connection drops it reconnects, waiting 1s, 2s, 4s, 8s, then 10s
 * between attempts. Every time the socket opens we also fetch the alert list
 * over REST, so alerts sent while we were disconnected are not lost. We open
 * the socket first and fetch second, so nothing slips through the gap between
 * the two; duplicates are removed by id.
 */
export function useLiveAlerts(siteId: number) {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let failedAttempts = 0;
    let stopped = false; // set when the screen closes, so we stop reconnecting

    function connect() {
      socket = new WebSocket(`${WS_URL}/ws/sites/${siteId}/alerts`);

      socket.onopen = () => {
        failedAttempts = 0;
        setStatus('live');
        fetchAlerts(siteId)
          .then((fetched) => setAlerts((current) => mergeAlerts(current, fetched)))
          .catch((error) => console.warn('Could not load alerts', error));
      };

      socket.onmessage = (event) => {
        const alert = JSON.parse(event.data) as Alert;
        setAlerts((current) => mergeAlerts(current, [alert]));
      };

      // Fires after an error too, so this is the one place we schedule a reconnect.
      socket.onclose = () => {
        if (stopped) return;
        setStatus('reconnecting');
        const delay = Math.min(FIRST_RETRY_MS * 2 ** failedAttempts, MAX_RETRY_MS);
        failedAttempts += 1;
        retryTimer = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      socket?.close();
    };
  }, [siteId]);

  return { alerts, status };
}

/** Combine two alert lists: no duplicate ids, newest first. Newer copies win. */
export function mergeAlerts(current: Alert[], incoming: Alert[]): Alert[] {
  const byId = new Map<number, Alert>();
  for (const alert of [...current, ...incoming]) {
    byId.set(alert.id, alert);
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id,
  );
}
