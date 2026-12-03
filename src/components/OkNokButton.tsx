// 1.6.5b: Ana sayfada (Şu An) altta sabit "🃏 Günün challenge'ı 0/5" butonu.
// Dokununca OK mu NOK mu tam ekran açılır. Bitince "Bitti ✓ · seri N🔥" olarak küçülür (sonuçlara gider).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { getOkNokToday, type OkNokToday } from '@/lib/oknok';
import { OkNokSection } from '@/components/OkNokSection';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

export function OkNokButton({ lang, bottom }: { lang: Lang; bottom: number }) {
  const tr = (lang as string) === 'tr';
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<OkNokToday | null>(null);
  const [open, setOpen] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const d = await getOkNokToday();
    if (alive.current && d) setData(d);
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') load();
    });
    return () => {
      alive.current = false;
      sub.remove();
    };
  }, [load]);

  const n = data?.cards.length ?? 0;
  if (!data || n === 0) return null;
  const done = data.cards.filter((c) => c.mine !== null).length;
  const finished = done === n;
  const streak = data.streak;

  const label = finished
    ? tr
      ? `🃏 Bugün bitti ✓${streak > 1 ? ` · seri ${streak} 🔥` : ''} · Sonuçlar`
      : `🃏 Done today ✓${streak > 1 ? ` · ${streak} day streak 🔥` : ''} · Results`
    : tr
      ? `🃏 Günün challenge'ı ${done}/${n}${streak > 0 ? ` · seri ${streak} 🔥` : ''}`
      : `🃏 Today's challenge ${done}/${n}${streak > 0 ? ` · ${streak} 🔥` : ''}`;

  return (
    <>
      <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            track('oknok_open', { from: 'home', done, n });
            setOpen(true);
          }}
          style={({ pressed }) => [styles.btn, finished && styles.btnDone, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <Text style={[styles.text, finished && styles.textDone]} numberOfLines={1}>
            {label}
          </Text>
          {!finished ? (
            <View style={styles.dots}>
              {data.cards.map((c) => (
                <View key={c.id} style={[styles.dot, c.mine !== null && styles.dotOn]} />
              ))}
            </View>
          ) : null}
        </Pressable>
      </View>

      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        <View style={[styles.modal, { paddingTop: insets.top }]}>
          <View style={styles.modalHead}>
            <Pressable
              onPress={() => {
                setOpen(false);
                load();
              }}
              hitSlop={12}
              style={styles.close}
              accessibilityRole="button"
              accessibilityLabel={tr ? 'Kapat' : 'Close'}
            >
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
            <OkNokSection lang={lang} flat onChange={(d) => setData(d)} />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  btn: {
    backgroundColor: NAVY,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: NAVY,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
    maxWidth: '100%',
  },
  btnDone: { backgroundColor: '#ffffff', borderWidth: 1.5, borderColor: '#D9DCFA', paddingVertical: 10, minHeight: 42 },
  text: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  textDone: { fontSize: 13.5, color: NAVY },
  dots: { flexDirection: 'row', gap: 4, marginTop: 6, width: 120 },
  dot: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  dotOn: { backgroundColor: PEACH },
  modal: { flex: 1, backgroundColor: '#F2F3FA' },
  modalHead: { backgroundColor: NAVY, paddingHorizontal: 12, paddingTop: 6, alignItems: 'flex-end' },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  closeText: { fontSize: 16, color: '#ffffff', fontFamily: F.bold },
});
