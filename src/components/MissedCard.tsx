// 1.6.5g: "Sen yokken" kartı. Bildirim izni olmayan kişi uygulamayı açınca ana sayfanın üstünde:
// "Dün seni 3 kişi merak etti · 1 arkadaşlık teklifi · 2 selam". Sayılar gerçek (son 24 saat).
// Kaçırdığı bir şey yoksa çıkmaz. "Gerek yok" denirse 3 gün bekler, en fazla 3 kez.
// Daha önce sistem penceresinde "İzin verme" dediyse buton telefon ayarlarını açar (acceptNotifAsk bunu yapar).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { claimPromptSlot } from '@/lib/firstVisit';
import { getMissedSummary, type MissedSummary } from '@/lib/firstFriends';
import { getNotifications, hasNotificationPermission } from '@/lib/notifications';
import { acceptNotifAsk } from '@/lib/notifAsk';
import { registerPushToken } from '@/lib/ask';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const KEY = 'missed_card_v1'; // { n, last }
const GAP_MS = 3 * 24 * 60 * 60 * 1000;
const MAX = 3;

async function readSaved(): Promise<{ n: number; last: number }> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') return { n: Number(v.n) || 0, last: Number(v.last) || 0 };
  } catch {}
  return { n: 0, last: 0 };
}

export function MissedCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [sum, setSum] = useState<MissedSummary | null>(null);
  const [st, setSt] = useState<'ask' | 'busy' | 'ok' | 'settings' | 'denied' | 'hidden'>('hidden');
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    (async () => {
      if (Platform.OS === 'web' || !getNotifications()) return;
      if (await hasNotificationPermission().catch(() => true)) return;
      const s = await readSaved();
      if (s.n >= MAX || (s.last && Date.now() - s.last < GAP_MS)) return;
      const m = await getMissedSummary();
      if (!alive.current || !m || m.people <= 0) return;
      if (!(await claimPromptSlot('missed')) || !alive.current) return; // 1.6.6p: ilk gün yok, sonra ara ara
      setSum(m);
      setSt('ask');
      track('notif_ask_shown', { source: 'missed', people: m.people });
    })().catch(() => {});
    return () => {
      alive.current = false;
    };
  }, []);

  async function yes() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSt('busy');
    const r = await acceptNotifAsk('instant');
    track('notif_ask_answer', { answer: r, source: 'missed' });
    if (r === 'granted') registerPushToken(true).catch(() => {});
    if (alive.current) setSt(r === 'granted' ? 'ok' : r);
  }

  async function no() {
    Haptics.selectionAsync().catch(() => {});
    track('notif_ask_answer', { answer: 'later', source: 'missed' });
    const s = await readSaved();
    await AsyncStorage.setItem(KEY, JSON.stringify({ n: s.n + 1, last: Date.now() })).catch(() => {});
    setSt('hidden');
  }

  if (st === 'hidden' || !sum) return null;
  if (st === 'ok') return <Text style={[styles.ok, style]}>{tr ? '🔔 Bildirimler açık. Artık kaçırmazsın.' : "🔔 Notifications on. You won't miss a thing."}</Text>;
  if (st === 'settings' || st === 'denied')
    return (
      <Text style={[styles.warn, style]}>
        {tr
          ? 'Telefonun ayarlarından Şu An bildirimlerini açınca haber vermeye başlarız.'
          : "Turn on notifications for Şu An in your phone settings and we'll start letting you know."}
      </Text>
    );

  const parts: string[] = [];
  if (sum.offers + sum.likes) parts.push(tr ? `🤝 ${sum.offers + sum.likes} arkadaşlık teklifi` : `🤝 ${sum.offers + sum.likes} friend offers`);
  if (sum.selams) parts.push(tr ? `👋 ${sum.selams} selam` : `👋 ${sum.selams} hellos`);
  if (sum.msgs) parts.push(tr ? `💬 ${sum.msgs} mesaj` : `💬 ${sum.msgs} messages`);
  if (sum.asks) parts.push(tr ? `👀 ${sum.asks} "ne yapıyorsun?"` : `👀 ${sum.asks} "what are you up to?"`);

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tr ? '👀 SEN YOKKEN' : '👀 WHILE YOU WERE AWAY'}</Text>
      <Text style={styles.title}>
        {tr ? `Son 24 saatte seni ${sum.people} kişi merak etti` : `${sum.people} people reached out in the last 24 hours`}
      </Text>
      {parts.length ? <Text style={styles.sub}>{parts.join(' · ')}</Text> : null}
      <Text style={styles.sub}>{tr ? 'Bildirimler kapalı olduğu için haber veremedik.' : "Notifications are off, so we couldn't tell you."}</Text>
      <Pressable onPress={yes} disabled={st === 'busy'} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        {st === 'busy' ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.btnText}>{tr ? '🔔 Bildirimleri aç' : '🔔 Turn on notifications'}</Text>}
      </Pressable>
      <Pressable onPress={no} hitSlop={8} style={styles.no} accessibilityRole="button">
        <Text style={styles.noText}>{tr ? 'Gerek yok' : 'No thanks'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF4EA', borderRadius: 22, borderWidth: 2, borderColor: PEACH, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  title: { fontFamily: F.bold, fontSize: 17, lineHeight: 23, color: NAVY, marginTop: 5 },
  sub: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#5D6478', marginTop: 5 },
  btn: { backgroundColor: NAVY, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 12, minHeight: 46, justifyContent: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: '#ffffff' },
  no: { alignItems: 'center', paddingVertical: 9 },
  noText: { fontFamily: F.bold, fontSize: 13, color: '#7A7F94' },
  ok: { fontFamily: F.bold, fontSize: 13.5, color: '#2E9B63' },
  warn: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#B5651D' },
});
