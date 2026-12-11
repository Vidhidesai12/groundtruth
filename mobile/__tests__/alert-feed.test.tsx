import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { createGestureController } from 'react-native-gesture-handler/jest-utils';

import * as api from '@/api';
import RootLayout from '@/app/_layout';
import SiteListScreen from '@/app/index';
import PrecisionScreen from '@/app/sites/[siteId]/precision';
import AlertFeedScreen from '@/app/sites/[siteId]/index';
import { UNDO_WINDOW_MS } from '@/hooks/use-label-with-undo';

import { FakeWebSocket, fakeFetch, installFakeWebSocket, makeAlert } from './fake-backend';

const ALERTS = [
  makeAlert({ id: 12, type: 'smoking', created_at: '2026-12-01T10:02:00Z' }),
  makeAlert({ id: 11, type: 'queue_buildup', created_at: '2026-12-01T10:01:00Z' }),
  // Already labelled by someone, so it should not be shown for labelling.
  makeAlert({ id: 10, type: 'safety_violation', latest_verdict: 'real' }),
];

let postLabel: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  fakeFetch({ alerts: ALERTS });
  installFakeWebSocket();
  postLabel = jest.spyOn(api, 'postLabel').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function openFeed() {
  // Include the real root layout: it provides the GestureHandlerRootView swipes need.
  await renderRouter(
    {
      _layout: RootLayout,
      index: SiteListScreen,
      'sites/[siteId]/index': AlertFeedScreen,
      'sites/[siteId]/precision': PrecisionScreen,
    },
    { initialUrl: '/sites/1' },
  );
  await screen.findByText('Smoking'); // wait for the socket to open and the list to load
}

/** Drag the alert's card sideways by `dx` points and let go. */
async function swipe(alertId: number, dx: number) {
  const gesture = createGestureController(`swipe-${alertId}`);
  await act(async () => {
    gesture.begin({ translationX: 0 });
    gesture.activate({ translationX: dx / 2 });
    gesture.update({ translationX: dx });
    gesture.end({ translationX: dx });
    jest.advanceTimersByTime(500); // let the fly-out animation finish
  });
}

async function waitOutUndoWindow() {
  await act(async () => {
    jest.advanceTimersByTime(UNDO_WINDOW_MS);
  });
}

test('feed shows unlabelled alerts, newest first', async () => {
  await openFeed();

  const titles = screen.getAllByText(/^(Smoking|Queue buildup|Safety violation)$/).map((t) => t.props.children);
  expect(titles).toEqual(['Smoking', 'Queue buildup']);
});

test('an alert pushed over the WebSocket appears at the top', async () => {
  await openFeed();

  await act(async () => {
    FakeWebSocket.instances[0].push(
      makeAlert({ id: 13, type: 'unattended_counter', created_at: '2026-12-01T10:03:00Z' }),
    );
  });

  const titles = screen.getAllByText(/^(Smoking|Queue buildup|Unattended counter)$/).map((t) => t.props.children);
  expect(titles[0]).toBe('Unattended counter');
});

test('swiping right submits "real", but only after the undo window', async () => {
  await openFeed();

  await swipe(12, 200);

  expect(screen.queryByText('Smoking')).toBeNull(); // optimistic: the card is gone
  expect(screen.getByText('Smoking marked as Real')).toBeOnTheScreen();
  expect(postLabel).not.toHaveBeenCalled();

  await waitOutUndoWindow();
  expect(postLabel).toHaveBeenCalledWith(12, 'real', 'Store manager', undefined);
});

test('swiping left submits "false_alarm"', async () => {
  await openFeed();

  await swipe(11, -200);
  await waitOutUndoWindow();

  expect(postLabel).toHaveBeenCalledWith(11, 'false_alarm', 'Store manager', undefined);
});

test('undo brings the card back and nothing is sent', async () => {
  await openFeed();

  await swipe(12, 200);
  await act(async () => {
    fireEvent.press(screen.getByText('Undo'));
  });
  await waitOutUndoWindow();

  expect(screen.getByText('Smoking')).toBeOnTheScreen();
  expect(postLabel).not.toHaveBeenCalled();
});
