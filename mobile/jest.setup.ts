// Runs before every test file.

// Jest has no native UI thread, so use the official mocks from Reanimated and
// Worklets. In them animations finish instantly and worklets run inline.
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
// Workaround for Reanimated 4.7 under jest-expo: Jest resolves the *native*
// initializer, which calls an API that Reanimated's JS (test) module rejects.
// Use Reanimated's own non-native initializer instead.
jest.mock('react-native-reanimated/src/initializers', () =>
  jest.requireActual('react-native-reanimated/src/initializers.ts'),
);
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));

// No microphone in tests: a recorder that does nothing.
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  useAudioRecorder: () => ({
    prepareToRecordAsync: jest.fn(),
    record: jest.fn(),
    stop: jest.fn(),
    uri: null,
  }),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(),
}));
