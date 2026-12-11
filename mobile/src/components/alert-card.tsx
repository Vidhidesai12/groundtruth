import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Alert, Severity, Verdict } from '@/api';
import { alertTypeName, formatPercent, formatTime } from '@/format';

import { VoiceNoteButton, type VoiceNoteControls } from './voice-note-button';

const SWIPE_THRESHOLD = 120; // how far (px) the card must be dragged to count as a decision
const OFF_SCREEN_X = 700;

const SEVERITY_COLORS: Record<Severity, string> = {
  high: '#c62828',
  medium: '#ef6c00',
  low: '#607d8b',
};

type Props = {
  alert: Alert;
  onLabel: (alert: Alert, verdict: Verdict) => void;
  voiceNote: VoiceNoteControls;
};

/** Swipe right = Real, swipe left = False alarm. The buttons do the same, for accessibility. */
export function AlertCard({ alert, onLabel, voiceNote }: Props) {
  const translateX = useSharedValue(0);
  const name = alertTypeName(alert.type);

  // Runs on the JS thread, once the card has left the screen.
  const finishLabel = (verdict: Verdict) => onLabel(alert, verdict);

  // A worklet, so it can run on the UI thread (from the gesture) or the JS thread (from a button).
  function flyOut(verdict: Verdict) {
    'worklet';
    const direction = verdict === 'real' ? 1 : -1;
    translateX.set(
      withTiming(direction * OFF_SCREEN_X, { duration: 200 }, (finished) => {
        if (finished) scheduleOnRN(finishLabel, verdict);
      }),
    );
  }

  // Gesture callbacks run on the UI thread, so dragging stays smooth.
  const swipe = usePanGesture({
    testID: `swipe-${alert.id}`, // lets tests drive the gesture
    enabled: !voiceNote.isRecording,
    activeOffsetX: [-10, 10], // only start after a clear sideways drag...
    failOffsetY: [-10, 10], // ...so scrolling the list up and down still works
    onUpdate: (event) => {
      translateX.set(event.translationX);
    },
    onDeactivate: (event) => {
      if (event.translationX > SWIPE_THRESHOLD) flyOut('real');
      else if (event.translationX < -SWIPE_THRESHOLD) flyOut('false_alarm');
      else translateX.set(withSpring(0)); // not far enough: snap back
    },
  });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { rotate: `${interpolate(translateX.get(), [-300, 300], [-6, 6], Extrapolation.CLAMP)}deg` },
    ],
  }));
  const realHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.get(), [0, SWIPE_THRESHOLD], [0, 1], Extrapolation.CLAMP),
  }));
  const falseAlarmHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.get(), [-SWIPE_THRESHOLD, 0], [1, 0], Extrapolation.CLAMP),
  }));

  return (
    <View>
      {/* Coloured hints behind the card, revealed as it is dragged. */}
      <Animated.View style={[styles.hint, styles.realHint, realHintStyle]}>
        <Text style={styles.hintText}>✓ Real</Text>
      </Animated.View>
      <Animated.View style={[styles.hint, styles.falseAlarmHint, falseAlarmHintStyle]}>
        <Text style={styles.hintText}>False alarm ✗</Text>
      </Animated.View>

      <GestureDetector gesture={swipe}>
        <Animated.View
          style={[styles.card, cardStyle]}
          testID={`alert-card-${alert.id}`}
          accessibilityHint="Swipe right if the alert is real, left if it is a false alarm, or use the buttons.">
          <View style={styles.snapshot}>
            <Text style={styles.snapshotText}>Camera snapshot</Text>
          </View>

          <View style={styles.titleRow}>
            <Text style={styles.type}>{name}</Text>
            <Text style={[styles.severity, { backgroundColor: SEVERITY_COLORS[alert.severity] }]}>
              {alert.severity.toUpperCase()}
            </Text>
          </View>
          <Text style={styles.meta}>
            {formatTime(alert.created_at)} · {formatPercent(alert.confidence)} confidence
          </Text>

          <VoiceNoteButton {...voiceNote} />

          {/* Same order as the swipe directions: false alarm on the left, real on the right. */}
          <View style={styles.buttons}>
            <Pressable
              style={[styles.button, styles.falseAlarmButton]}
              disabled={voiceNote.isRecording}
              onPress={() => flyOut('false_alarm')}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${name} alert as a false alarm`}>
              <Text style={styles.buttonText}>✗ False alarm</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.realButton]}
              disabled={voiceNote.isRecording}
              onPress={() => flyOut('real')}
              accessibilityRole="button"
              accessibilityLabel={`Mark ${name} alert as real`}>
              <Text style={styles.buttonText}>✓ Real</Text>
            </Pressable>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  realHint: { backgroundColor: '#2e7d32', alignItems: 'flex-start' },
  falseAlarmHint: { backgroundColor: '#c62828', alignItems: 'flex-end' },
  hintText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  card: {
    padding: 14,
    gap: 8,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e3e3e3',
  },
  snapshot: {
    height: 120,
    borderRadius: 8,
    backgroundColor: '#eceff1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapshotText: { color: '#78909c', fontSize: 13 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  type: { fontSize: 17, fontWeight: '600' },
  severity: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  meta: { fontSize: 13, color: '#666' },
  buttons: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  falseAlarmButton: { backgroundColor: '#c62828' },
  realButton: { backgroundColor: '#2e7d32' },
  buttonText: { color: '#fff', fontWeight: '700' },
});
