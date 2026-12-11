import { useCallback, useEffect, useRef, useState } from 'react';

import { postLabel, type Alert, type Verdict } from '../api';
import { LABELED_BY } from '../config';

export const UNDO_WINDOW_MS = 3000;

export type PendingLabel = {
  alert: Alert;
  verdict: Verdict;
  voiceNoteUri?: string;
};

/**
 * Optimistic labelling with a 3-second undo.
 *
 * Labels are append-only on the server, so undo can't delete one. Instead the
 * card disappears at once and the label is held here for 3 seconds; it is only
 * sent when that window closes. Labelling another alert sends the held label
 * straight away, so only the most recent label can be undone. If sending fails,
 * the card comes back so it can be labelled again.
 */
export function useLabelWithUndo() {
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<number>>(new Set());
  const [pending, setPending] = useState<PendingLabel | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Refs, so the timer and the unmount cleanup always see the current label.
  const pendingRef = useRef<PendingLabel | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setHidden = useCallback((alertId: number, hidden: boolean) => {
    setHiddenIds((current) => {
      const next = new Set(current);
      if (hidden) next.add(alertId);
      else next.delete(alertId);
      return next;
    });
  }, []);

  /** Remove the held label from the undo window and return it. */
  const takePending = useCallback(() => {
    clearTimeout(timerRef.current);
    const item = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    return item;
  }, []);

  const send = useCallback(() => {
    const item = takePending();
    if (!item) return;
    postLabel(item.alert.id, item.verdict, LABELED_BY, item.voiceNoteUri).catch(() => {
      setHidden(item.alert.id, false);
      setError('Could not save the label. The alert is back in the feed so you can try again.');
    });
  }, [takePending, setHidden]);

  const label = useCallback(
    (alert: Alert, verdict: Verdict, voiceNoteUri?: string) => {
      send(); // the previous label, if any, can no longer be undone
      const item = { alert, verdict, voiceNoteUri };
      pendingRef.current = item;
      setPending(item);
      setError(null);
      setHidden(alert.id, true);
      timerRef.current = setTimeout(send, UNDO_WINDOW_MS);
    },
    [send, setHidden],
  );

  const undo = useCallback(() => {
    const item = takePending();
    if (item) setHidden(item.alert.id, false);
  }, [takePending, setHidden]);

  // Leaving the screen during the undo window still saves the label.
  useEffect(() => () => send(), [send]);

  return { hiddenIds, pending, error, label, undo, clearError: () => setError(null) };
}
