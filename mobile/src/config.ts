// Set in mobile/.env. Expo inlines EXPO_PUBLIC_ variables when it bundles the app.
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8000';

// Same host, WebSocket scheme: http -> ws, https -> wss.
export const WS_URL = API_URL.replace(/^http/, 'ws');

// Who is labelling. There is no login, so this is a setting, not a verified identity.
export const LABELED_BY = process.env.EXPO_PUBLIC_LABELED_BY ?? 'Store manager';
