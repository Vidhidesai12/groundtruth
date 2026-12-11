import { Pressable, StyleSheet, Text, View } from 'react-native';

export type VoiceNoteControls = {
  uri?: string; // set once a note has been recorded for this alert
  isRecording: boolean;
  canRecord: boolean; // false while another alert's note is being recorded
  onStart: () => void;
  onStop: () => void;
  onRemove: () => void;
};

export function VoiceNoteButton({ uri, isRecording, canRecord, onStart, onStop, onRemove }: VoiceNoteControls) {
  if (isRecording) {
    return (
      <Pressable
        style={[styles.button, styles.recording]}
        onPress={onStop}
        accessibilityRole="button"
        accessibilityLabel="Stop recording the voice note">
        <Text style={styles.recordingText}>■ Recording… tap to stop</Text>
      </Pressable>
    );
  }

  if (uri) {
    return (
      <View style={styles.attachedRow}>
        <Text style={styles.attachedText}>🎤 Voice note attached</Text>
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel="Remove the voice note">
          <Text style={styles.removeText}>Remove</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable
      style={[styles.button, !canRecord && styles.disabled]}
      onPress={onStart}
      disabled={!canRecord}
      accessibilityRole="button"
      accessibilityLabel="Record an optional voice note">
      <Text style={styles.buttonText}>🎤 Add voice note (optional)</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cfd8dc',
    alignItems: 'center',
  },
  buttonText: { color: '#37474f' },
  disabled: { opacity: 0.4 },
  recording: { backgroundColor: '#ffebee', borderColor: '#c62828' },
  recordingText: { color: '#c62828', fontWeight: '700' },
  attachedRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  attachedText: { color: '#2e7d32', fontWeight: '600' },
  removeText: { color: '#1565c0' },
});
