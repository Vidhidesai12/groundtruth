import { screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import type { SitePrecision } from '@/api';
import PrecisionScreen from '@/app/sites/[siteId]/precision';

import { fakeFetch } from './fake-backend';

const PRECISION: SitePrecision = {
  site_id: 1,
  alert_types: [
    { alert_type: 'queue_buildup', real: 9, false_alarm: 1, total: 10, precision: 0.9, noisy: false, suggested_threshold_increase: null },
    { alert_type: 'safety_violation', real: 2, false_alarm: 1, total: 3, precision: 2 / 3, noisy: false, suggested_threshold_increase: null },
    { alert_type: 'smoking', real: 6, false_alarm: 6, total: 12, precision: 0.5, noisy: true, suggested_threshold_increase: 0.1 },
    { alert_type: 'unattended_counter', real: 0, false_alarm: 0, total: 0, precision: null, noisy: false, suggested_threshold_increase: null },
  ],
};

test('precision screen shows the Noisy badge and threshold suggestion only for the noisy type', async () => {
  fakeFetch({ precision: PRECISION });

  await renderRouter({ 'sites/[siteId]/precision': PrecisionScreen }, { initialUrl: '/sites/1/precision' });

  expect(await screen.findByText('NOISY')).toBeOnTheScreen();
  expect(screen.getAllByText('NOISY')).toHaveLength(1);
  expect(screen.getByText("Suggestion: raise this type's confidence threshold by +0.10")).toBeOnTheScreen();
  expect(screen.getByText('6 real · 6 false alarm · 12 labels')).toBeOnTheScreen();
  expect(screen.getByText('Needs 7 more labels before it can be judged.')).toBeOnTheScreen();
});
