// A stand-in backend for tests: a fake fetch() and a fake WebSocket.
import type { Alert, SitePrecision } from '@/api';

export function makeAlert(overrides: Partial<Alert>): Alert {
  return {
    id: 1,
    site_id: 1,
    type: 'smoking',
    severity: 'medium',
    confidence: 0.8,
    snapshot_url: '/snapshots/test.jpg',
    created_at: '2026-12-01T10:00:00Z',
    latest_verdict: null,
    ...overrides,
  };
}

/** Answers GET requests by URL path; everything else succeeds with an empty body. */
export function fakeFetch(routes: { alerts?: Alert[]; precision?: SitePrecision }) {
  const fetchMock = jest.fn(async (url: string) => {
    const body = url.includes('/metrics/precision')
      ? routes.precision
      : url.includes('/alerts')
        ? routes.alerts
        : {};
    return { ok: true, status: 200, json: async () => body } as Response;
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

/** A WebSocket that "connects" straight away and lets tests push messages. */
export class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
    setTimeout(() => this.onopen?.(), 0);
  }

  /** Simulate the server pushing a new alert. */
  push(alert: Alert) {
    this.onmessage?.({ data: JSON.stringify(alert) });
  }

  close() {}
}

export function installFakeWebSocket() {
  FakeWebSocket.instances = [];
  globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
}
