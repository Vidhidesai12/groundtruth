import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  message: string;
  actionLabel: string;
  onAction: () => void;
  tone?: 'info' | 'error';
};

/** A bar pinned to the bottom of the screen with one action button. */
export function Toast({ message, actionLabel, onAction, tone = 'info' }: Props) {
  // Keep clear of the phone's gesture bar / home indicator.
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.wrapper, { bottom: bottom + 16 }]}>
      <View
        style={[styles.toast, tone === 'error' && styles.error]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite">
        <Text style={styles.message}>{message}</Text>
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={styles.action}>{actionLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // box-none: taps outside the toast itself still reach the list underneath.
  wrapper: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'box-none' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    width: '92%',
    maxWidth: 600,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#263238',
  },
  error: { backgroundColor: '#b71c1c' },
  message: { flex: 1, color: '#fff' },
  action: { color: '#80cbc4', fontWeight: '700', textTransform: 'uppercase' },
});
