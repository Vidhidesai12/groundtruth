import type { AlertType } from './api';

const ALERT_TYPE_NAMES: Record<AlertType, string> = {
  queue_buildup: 'Queue buildup',
  safety_violation: 'Safety violation',
  smoking: 'Smoking',
  unattended_counter: 'Unattended counter',
};

export function alertTypeName(type: AlertType): string {
  return ALERT_TYPE_NAMES[type];
}

export function formatTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString();
}

export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}
