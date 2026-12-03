// 1.6.5d: Alt menüde "OK/NOK" sekmesi (Mesajlar ile Anketler arasında).
// Çözmediysen kartlar art arda gelir; bitince sonuçlar (Herkes / Arkadaşların).
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import type { Lang } from '@/lib/i18n';
import { OkNokSection } from '@/components/OkNokSection';

export function OkNokTab({ lang, topInset, bottomSpace }: { lang: Lang; topInset: number; bottomSpace: number }) {
  const [key, setKey] = useState(0); // aşağı çekince yeniden yükle
  const [refreshing, setRefreshing] = useState(false);
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.topFill, { height: topInset }]} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomSpace }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor="#ffffff"
            onRefresh={() => {
              setRefreshing(true);
              setKey((k) => k + 1);
              setTimeout(() => setRefreshing(false), 600);
            }}
          />
        }
      >
        <OkNokSection key={key} lang={lang} flat />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2F3FA' },
  topFill: { backgroundColor: '#0F2A52' },
});
