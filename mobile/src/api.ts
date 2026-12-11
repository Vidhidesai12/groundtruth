import { Platform } from 'react-native';

import { API_URL } from './config';

// These mirror the backend's response models (backend/app/schemas.py).
export type AlertType = 'queue_buildup' | 'safety_violation' | 'smoking' | 'unattended_counter';
export type Severity = 'low' | 'medium' | 'high';
export type Verdict = 'real' | 'false_alarm';

export type Site = {
  id: number;
  name: string;
};

export type Alert = {
  id: number;
  site_id: number;
  type: AlertType;
  severity: Severity;
  confidence: number;
  snapshot_url: string;
  created_at: string; // ISO 8601, UTC
  latest_verdict: Verdict | null;
};

export type TypePrecision = {
  alert_type: AlertType;
  real: number;
  false_alarm: number;
  total: number;
  precision: number | null; // null when the type has no labels yet
  noisy: boolean;
  suggested_threshold_increase: number | null; // set only when noisy
};

export type SitePrecision = {
  site_id: number;
  alert_types: TypePrecision[];
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) {
    throw new Error(`GET ${path} failed with status ${response.status}`);
  }
  return (await response.json()) as T;
}

export function fetchSites(): Promise<Site[]> {
  return getJson<Site[]>('/sites');
}

export function fetchAlerts(siteId: number): Promise<Alert[]> {
  return getJson<Alert[]>(`/sites/${siteId}/alerts`);
}

export function fetchPrecision(siteId: number): Promise<SitePrecision> {
  return getJson<SitePrecision>(`/metrics/precision?site_id=${siteId}`);
}

/**
 * Save a label. Sent as multipart form data so the optional voice note goes in
 * the same request. We don't set Content-Type ourselves: fetch adds it with the
 * multipart boundary.
 */
export async function postLabel(
  alertId: number,
  verdict: Verdict,
  labeledBy: string,
  voiceNoteUri?: string,
): Promise<void> {
  const form = new FormData();
  form.append('verdict', verdict);
  form.append('labeled_by', labeledBy);
  if (voiceNoteUri) {
    await appendVoiceNote(form, voiceNoteUri);
  }
  const response = await fetch(`${API_URL}/alerts/${alertId}/label`, { method: 'POST', body: form });
  if (!response.ok) {
    throw new Error(`Saving the label failed with status ${response.status}`);
  }
}

async function appendVoiceNote(form: FormData, uri: string) {
  if (Platform.OS === 'web') {
    // In a browser the recording is a blob: URL, so read it back into a file.
    const audio = await (await fetch(uri)).blob();
    form.append('voice_note', audio, `voice-note${audioExtension(audio.type)}`);
  } else {
    // React Native's FormData uploads a local file when given { uri, name, type }.
    const file = { uri, name: 'voice-note.m4a', type: 'audio/m4a' };
    form.append('voice_note', file as unknown as Blob);
  }
}

function audioExtension(mimeType: string): string {
  if (mimeType.includes('ogg')) return '.ogg';
  if (mimeType.includes('mp4')) return '.m4a';
  return '.webm';
}
