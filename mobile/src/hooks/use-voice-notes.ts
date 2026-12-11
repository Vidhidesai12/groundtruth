import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { useState } from 'react';

/**
 * Optional voice notes, recorded with expo-audio.
 *
 * There is one microphone, so one recorder for the whole feed and one
 * recording at a time. A finished recording is kept against its alert
 * until that alert is labelled.
 */
export function useVoiceNotes() {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recordingFor, setRecordingFor] = useState<number | null>(null); // alert id
  const [notes, setNotes] = useState<Record<number, string>>({}); // alert id -> recording uri
  const [error, setError] = useState<string | null>(null);

  async function start(alertId: number) {
    setError(null);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setError('Microphone access was denied, so a voice note cannot be recorded.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingFor(alertId);
    } catch {
      setError('Could not start recording.');
    }
  }

  async function stop() {
    const alertId = recordingFor;
    await recorder.stop();
    setRecordingFor(null);
    const uri = recorder.uri;
    if (alertId !== null && uri) {
      setNotes((current) => ({ ...current, [alertId]: uri }));
    }
  }

  function remove(alertId: number) {
    setNotes(({ [alertId]: _removed, ...rest }) => rest);
  }

  return { recordingFor, notes, error, start, stop, remove, clearError: () => setError(null) };
}
