import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BarChart } from 'react-native-gifted-charts';

import { fetchPrecision, type AlertType, type SitePrecision, type TypePrecision } from '@/api';
import { alertTypeName, formatPercent } from '@/format';

// Must match the backend's rule (backend/app/precision.py); shown on the chart and in the text.
const NOISY_BELOW = 0.7;
const MIN_LABELS = 10;

const COLORS = {
  noisy: '#c62828',
  trusted: '#2e7d32',
  tooFewLabels: '#90a4ae',
};

// Short names so the four labels fit under the bars on a phone.
const SHORT_NAMES: Record<AlertType, string> = {
  queue_buildup: 'Queue',
  safety_violation: 'Safety',
  smoking: 'Smoking',
  unattended_counter: 'Counter',
};

function barColor(row: TypePrecision): string {
  if (row.noisy) return COLORS.noisy;
  if (row.total < MIN_LABELS) return COLORS.tooFewLabels;
  return COLORS.trusted;
}

export default function PrecisionScreen() {
  const { siteId, name } = useLocalSearchParams<{ siteId: string; name?: string }>();
  const [data, setData] = useState<SitePrecision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { width } = useWindowDimensions();

  const load = useCallback(() => {
    setRefreshing(true);
    fetchPrecision(Number(siteId))
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setRefreshing(false));
  }, [siteId]);

  // Reload every time the screen comes into view, so new labels show up.
  useFocusEffect(load);

  const title = `${name ?? `Site ${siteId}`} · Precision`;

  if (!data) {
    return (
      <View style={styles.centered}>
        <Stack.Screen options={{ title }} />
        {error ? <Text style={styles.error}>Could not load precision: {error}</Text> : <ActivityIndicator />}
      </View>
    );
  }

  // Chart fits the screen, capped at the same readable width as the rest of the app.
  const chartWidth = Math.min(width, 640) - 110;
  const barWidth = Math.min(48, chartWidth / 7);
  const chartData = data.alert_types.map((row) => ({
    value: row.precision === null ? 0 : row.precision * 100,
    label: SHORT_NAMES[row.alert_type],
    frontColor: barColor(row),
    topLabelComponent: () => (
      <Text style={styles.barTopLabel}>{row.precision === null ? '–' : formatPercent(row.precision)}</Text>
    ),
  }));

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}>
      <Stack.Screen options={{ title }} />

      <Text style={styles.explainer}>
        Precision = real ÷ (real + false alarm). An alert type is noisy when it is below{' '}
        {formatPercent(NOISY_BELOW)} with at least {MIN_LABELS} labels.
      </Text>

      <View
        style={styles.chartCard}
        accessible
        accessibilityLabel={`Precision by alert type. ${data.alert_types
          .map((row) => `${alertTypeName(row.alert_type)}: ${row.precision === null ? 'no labels' : formatPercent(row.precision)}`)
          .join('. ')}`}>
        <BarChart
          data={chartData}
          maxValue={100}
          noOfSections={4}
          yAxisLabelSuffix="%"
          width={chartWidth}
          height={200}
          barWidth={barWidth}
          spacing={(chartWidth - barWidth * 4) / 5}
          initialSpacing={(chartWidth - barWidth * 4) / 5}
          barBorderRadius={4}
          disableScroll
          isAnimated
          xAxisLabelTextStyle={styles.axisText}
          yAxisTextStyle={styles.axisText}
          showReferenceLine1
          referenceLine1Position={NOISY_BELOW * 100}
          referenceLine1Config={{ color: COLORS.noisy, dashWidth: 4, dashGap: 4, thickness: 1 }}
        />
        <View style={styles.legend}>
          <LegendItem color={COLORS.trusted} text="Trustworthy" />
          <LegendItem color={COLORS.noisy} text="Noisy" />
          <LegendItem color={COLORS.tooFewLabels} text={`Under ${MIN_LABELS} labels`} />
        </View>
      </View>

      {data.alert_types.map((row) => (
        <TypeRow key={row.alert_type} row={row} />
      ))}
    </ScrollView>
  );
}

function TypeRow({ row }: { row: TypePrecision }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHeader}>
        <Text style={styles.rowTitle}>{alertTypeName(row.alert_type)}</Text>
        {row.noisy && <Text style={styles.noisyBadge}>NOISY</Text>}
        <Text style={styles.rowPrecision}>
          {row.precision === null ? 'No labels' : formatPercent(row.precision)}
        </Text>
      </View>
      <Text style={styles.counts}>
        {row.real} real · {row.false_alarm} false alarm · {row.total} labels
      </Text>
      {row.noisy && row.suggested_threshold_increase !== null && (
        <Text style={styles.suggestion}>
          Suggestion: raise this type's confidence threshold by +{row.suggested_threshold_increase.toFixed(2)}
        </Text>
      )}
      {!row.noisy && row.total < MIN_LABELS && (
        <Text style={styles.counts}>
          Needs {MIN_LABELS - row.total} more label{MIN_LABELS - row.total === 1 ? '' : 's'} before it can be judged.
        </Text>
      )}
    </View>
  );
}

function LegendItem({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendSwatch, { backgroundColor: color }]} />
      <Text style={styles.axisText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  error: { color: COLORS.noisy, textAlign: 'center' },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, gap: 12 },
  explainer: { color: '#555', lineHeight: 20 },
  chartCard: {
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e3e3e3',
    gap: 12,
  },
  axisText: { fontSize: 12, color: '#555' },
  barTopLabel: { fontSize: 11, color: '#333', marginBottom: 4, textAlign: 'center', width: 48 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  row: {
    padding: 14,
    gap: 4,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e3e3e3',
  },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  rowPrecision: { marginLeft: 'auto', fontSize: 16, fontWeight: '700' },
  noisyBadge: {
    color: '#fff',
    backgroundColor: COLORS.noisy,
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  counts: { color: '#666', fontSize: 13 },
  suggestion: { color: COLORS.noisy, fontSize: 13, fontWeight: '600' },
});
