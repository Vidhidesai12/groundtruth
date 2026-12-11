import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function RootLayout() {
  return (
    // Gesture Handler needs this at the root of the app for swipes to work.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Sites' }} />
        <Stack.Screen name="sites/[siteId]/index" options={{ title: 'Live alerts' }} />
        <Stack.Screen name="sites/[siteId]/precision" options={{ title: 'Precision' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
