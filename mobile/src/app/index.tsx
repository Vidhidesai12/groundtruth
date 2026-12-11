import { Link } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Button, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { fetchSites, type Site } from '@/api';
import { API_URL } from '@/config';

export default function SiteListScreen() {
  const [sites, setSites] = useState<Site[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSites = useCallback(() => {
    setError(null);
    fetchSites()
      .then(setSites)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(loadSites, [loadSites]);

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Can't reach the backend at {API_URL}</Text>
        <Text style={styles.hint}>{error}</Text>
        <Button title="Try again" onPress={loadSites} />
      </View>
    );
  }

  if (!sites) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <FlatList
      data={sites}
      keyExtractor={(site) => String(site.id)}
      contentContainerStyle={styles.list}
      renderItem={({ item: site }) => (
        <Link href={{ pathname: '/sites/[siteId]', params: { siteId: site.id, name: site.name } }} asChild>
          <Pressable style={styles.row}>
            <Text style={styles.siteName}>{site.name}</Text>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </Link>
      )}
    />
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  errorText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  hint: { color: '#666', textAlign: 'center' },
  // Keep content a readable width on a wide laptop screen.
  list: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e3e3e3',
  },
  siteName: { fontSize: 17, fontWeight: '600' },
  chevron: { fontSize: 22, color: '#999' },
});
