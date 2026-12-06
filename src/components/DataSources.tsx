// 1.6.8a: Ben › Veri kaynakları. Hangi açık servis neyi sağlıyor, lisansı ve linki. Kişisel veri paylaşılmaz.
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Lang } from '@/lib/i18n';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';

const SOURCES: { emoji: string; tr: string; en: string; by: string; lic: string; url: string | null }[] = [
  { emoji: '🌧️', tr: 'Hava durumu', en: 'Weather', by: 'MET Norway', lic: 'CC BY 4.0', url: 'https://api.met.no/' },
  { emoji: '📺', tr: 'Dizi, film ve sanatçı adları', en: 'Series, film and artist names', by: 'Wikidata', lic: 'CC0', url: 'https://www.wikidata.org/' },
  { emoji: '🍲', tr: 'Öneriler ve tarifler', en: 'Ideas and recipes', by: 'Şu An Ekibi', lic: '', url: null },
];

export function DataSourcesSheet({ visible, lang, onClose }: { visible: boolean; lang: Lang; onClose: () => void }) {
  const tr = (lang as string) === 'tr';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{tr ? 'Veri kaynakları' : 'Data sources'}</Text>
          <Text style={styles.sub}>
            {tr
              ? 'Bazı bilgileri açık veri servislerinden alıyoruz. Bu servislere senin hakkında hiçbir bilgi gitmez: sorguyu sunucumuz kendi adına yapar.'
              : 'Some information comes from open data services. Nothing about you is sent to them: our server makes the request on its own behalf.'}
          </Text>
          <ScrollView style={{ maxHeight: 360 }}>
            {SOURCES.map((s, i) => (
              <Pressable
                key={s.by}
                disabled={!s.url}
                onPress={() => s.url && Linking.openURL(s.url).catch(() => {})}
                style={({ pressed }) => [styles.row, i === SOURCES.length - 1 && { borderBottomWidth: 0 }, pressed && { opacity: 0.7 }]}
                accessibilityRole={s.url ? 'link' : 'text'}
              >
                <Text style={styles.emoji}>{s.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{tr ? s.tr : s.en}</Text>
                  <Text style={styles.meta}>
                    {s.by}
                    {s.lic ? ` · ${s.lic}` : ''}
                  </Text>
                </View>
                {s.url ? <Text style={styles.chev}>›</Text> : null}
              </Pressable>
            ))}
          </ScrollView>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button">
            <Text style={styles.close}>{tr ? 'Kapat' : 'Close'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.45)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30 },
  title: { fontFamily: F.bold, fontSize: 20, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 13, color: '#5B6078', marginTop: 5, marginBottom: 8, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  emoji: { fontSize: 22, width: 28, textAlign: 'center' },
  name: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  meta: { fontFamily: F.medium, fontSize: 12.5, color: '#6B7280', marginTop: 1 },
  chev: { fontFamily: F.bold, fontSize: 20, color: '#9AA0B4' },
  close: { fontFamily: F.bold, fontSize: 14, color: '#7A7F94', textAlign: 'center', marginTop: 14 },
});
