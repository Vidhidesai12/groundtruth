import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Alert, Verdict } from '@/api';
import { AlertCard } from '@/components/alert-card';
import { Toast } from '@/components/toast';
import { alertTypeName } from '@/format';
import { useLabelWithUndo } from '@/hooks/use-label-with-undo';
import { useLiveAlerts, type ConnectionStatus } from '@/hooks/use-live-alerts';
import { useVoiceNotes } from '@/hooks/use-voice-notes';

export default function AlertFeedScreen() {
  const { siteId, name } = useLocalSearchParams<{ siteId: string; name?: string }>();
  const { alerts, status } = useLiveAlerts(Number(siteId));
  const labels = useLabelWithUndo();
  const voice = useVoiceNotes();

  // Alerts still waiting for a verdict, minus the ones just labelled on this screen.
  const toReview = alerts.filter(
    (alert) => alert.latest_verdict === null && !labels.hiddenIds.has(alert.id),
  );

  function handleLabel(alert: Alert, verdict: Verdict) {
    labels.label(alert, verdict, voice.notes[alert.id]);
  }

  const error = labels.error ?? voice.error;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: name ?? `Site ${siteId}`,
          headerRight: () => (
            <Link href={{ pathname: '/sites/[siteId]/precision', params: { siteId, name } }} asChild>
              <Pressable accessibilityRole="link" hitSlop={8}>
                <Text style={styles.headerLink}>Precision</Text>
              </Pressable>
            </Link>
          ),
        }}
      />
      <StatusBanner status={status} />
      <FlatList
        data={toReview}
        extraData={voice} // re-render the cards when recording starts or stops
        keyExtractor={(alert) => String(alert.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          toReview.length > 0 ? (
            <Text style={styles.instructions}>
              Swipe right if the alert is real, left if it is a false alarm.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <AlertCard
            alert={item}
            onLabel={handleLabel}
            voiceNote={{
              uri: voice.notes[item.id],
              isRecording: voice.recordingFor === item.id,
              canRecord: voice.recordingFor === null,
              onStart: () => voice.start(item.id),
              onStop: voice.stop,
              onRemove: () => voice.remove(item.id),
            }}
          />
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>All caught up. New alerts appear here automatically.</Text>
        }
      />

      {labels.pending ? (
        <Toast
          message={`${alertTypeName(labels.pending.alert.type)} marked as ${
            labels.pending.verdict === 'real' ? 'Real' : 'False alarm'
          }`}
          actionLabel="Undo"
          onAction={labels.undo}
        />
      ) : error ? (
        <Toast
          tone="error"
          message={error}
          actionLabel="Dismiss"
          onAction={() => {
            labels.clearError();
            voice.clearError();
          }}
        />
      ) : null}
    </View>
  );
}

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connecting: 'Connecting…',
  live: '● Live',
  reconnecting: 'Connection lost, reconnecting…',
};

function StatusBanner({ status }: { status: ConnectionStatus }) {
  return (
    <View style={[styles.banner, status === 'live' ? styles.bannerLive : styles.bannerWaiting]}>
      <Text style={styles.bannerText} accessibilityLiveRegion="polite">
        {STATUS_TEXT[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerLink: { color: '#1565c0', fontSize: 16, fontWeight: '600', paddingHorizontal: 8 },
  // Room at the bottom so the toast never covers the last card.
  list: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, paddingBottom: 90, gap: 14 },
  instructions: { textAlign: 'center', color: '#666' },
  empty: { textAlign: 'center', color: '#666', marginTop: 40 },
  banner: { paddingVertical: 6, alignItems: 'center' },
  bannerLive: { backgroundColor: '#e3f6e8' },
  bannerWaiting: { backgroundColor: '#fff4d6' },
  bannerText: { fontSize: 13, fontWeight: '600' },
});
