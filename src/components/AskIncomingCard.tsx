// 1.6.9p: Arkadaşın "Şu an ne yapıyorsun?" diye sorduysa ana ekranda kart.
// - An seçmemişse: "Anımı seç" (listeye kaydırır; seçince soranlara otomatik haber gider)
// - Aktif anı varsa: "Bu anımı gönder" (tek dokunuş)
// - Gönderince 3 sn yeşil onay, sonra kart kaybolur. Soru sunucuda 3 saat açık kalır.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { activityName, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { answerAsks, fetchOpenAsks, onOpenAsksChanged, type OpenAsks } from '@/lib/ask';

// 1.6.3y: bir kez kapatılan / cevaplanan soranlar o gün ana ekranda tekrar çıkmaz (uygulama yeniden açılsa da)
const HANDLED_KEY = 'ask_card_handled_v1'; // { day: 'YYYY-M-D', names: [...] }
function dayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
async function loadHandled(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(HANDLED_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && v.day === dayKey() && Array.isArray(v.names) ? (v.names as string[]) : [];
  } catch {
    return [];
  }
}
async function addHandled(names: string[]): Promise<void> {
  const cur = await loadHandled();
  const next = Array.from(new Set([...cur, ...names])).slice(-100);
  AsyncStorage.setItem(HANDLED_KEY, JSON.stringify({ day: dayKey(), names: next })).catch(() => {});
}

type Props = {
  lang: Lang;
  activeId: string | null; // aktif anın (varsa)
  activeMinAgo: number | null;
  onPickRequest: () => void; // an listesine kaydır
  style?: StyleProp<ViewStyle>;
};

export function AskIncomingCard({ lang, activeId, activeMinAgo, onPickRequest, style }: Props) {
  const tr = (lang as string) !== 'en';
  const [asks, setAsks] = useState<OpenAsks | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ names: string[]; act: string } | null>(null);
  const [hidden, setHidden] = useState(false);
  const shownFor = useRef<string>('');

  const load = useCallback(() => {
    Promise.all([fetchOpenAsks(), loadHandled()]).then(([raw, handled]) => {
      // Daha önce kapatılan ya da cevaplanan kişiler bugün tekrar gösterilmez
      const names = raw.names.filter((n) => !handled.includes(n));
      const a: OpenAsks = { ...raw, names, n: names.length };
      setAsks(a);
      if (a.n > 0) {
        const key = a.names.join('|');
        if (shownFor.current !== key) {
          shownFor.current = key;
          setHidden(false);
          track('ask_card', { act: 'show', n: a.n, active: !!activeId });
        }
      }
    });
  }, [activeId]);

  useEffect(() => {
    load();
    const off = onOpenAsksChanged(load);
    const sub = AppState.addEventListener('change', (s2) => {
      if (s2 === 'active') load();
    });
    const t = setInterval(load, 60000);
    return () => {
      off();
      sub.remove();
      clearInterval(t);
    };
  }, [load]);

  // Gönderildi onayı 3 sn sonra kaybolur
  useEffect(() => {
    if (!sent) return;
    const t = setTimeout(() => setSent(null), 3000);
    return () => clearTimeout(t);
  }, [sent]);

  if (sent) {
    const who = sent.names.length > 1 ? (tr ? `${sent.names[0]} +${sent.names.length - 1}` : `${sent.names[0]} +${sent.names.length - 1}`) : sent.names[0];
    return (
      <View style={[s.done, style]}>
        <Text style={s.doneText}>{tr ? `✓ Haber gitti · ${who}: “${activityName(sent.act, lang)}”` : `✓ Sent · ${who}: “${activityName(sent.act, lang)}”`}</Text>
      </View>
    );
  }
  if (!asks || asks.n === 0 || hidden) return null;

  const first = asks.names[0] ?? (tr ? 'Bir arkadaşın' : 'A friend');
  const title =
    asks.n > 1
      ? tr
        ? `${first} ve ${asks.n - 1} kişi daha soruyor`
        : `${first} and ${asks.n - 1} more are asking`
      : tr
        ? `${first} şu an ne yaptığını soruyor`
        : `${first} wants to know what you're doing`;
  const sub = activeId
    ? tr
      ? 'Şu an ne yaptığını merak ediyor. Anını tek dokunuşla gönder.'
      : 'They wonder what you are up to. Send your moment with one tap.'
    : tr
      ? 'Anını seç, ona hemen haber gidecek.'
      : 'Pick your moment and they will know right away.';

  async function send() {
    if (!activeId || busy || !asks) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    await answerAsks(true);
    setBusy(false);
    track('ask_card', { act: 'send', n: asks.n });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSent({ names: asks.names, act: activeId });
    addHandled(asks.names).catch(() => {});
    setAsks({ n: 0, names: [] });
  }

  function pick() {
    Haptics.selectionAsync().catch(() => {});
    track('ask_card', { act: 'pick' });
    if (asks) addHandled(asks.names).catch(() => {}); // an seçince soranlara otomatik haber gider; kart tekrar çıkmasın
    onPickRequest();
  }

  function close() {
    track('ask_card', { act: 'close' });
    if (asks) addHandled(asks.names).catch(() => {});
    setHidden(true);
  }

  return (
    <View style={[s.card, style]}>
      <View style={s.row}>
        <View style={s.av}>
          <Text style={{ fontSize: 22 }}>👀</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{title}</Text>
          <Text style={s.sub}>{sub}</Text>
        </View>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
          <Ionicons name="close" size={20} color="#9CA3AF" />
        </Pressable>
      </View>
      {activeId ? (
        <>
          <View style={s.cur}>
            <Text style={s.curName}>{activityName(activeId, lang)}</Text>
            {activeMinAgo !== null ? <Text style={s.curAgo}>{tr ? `${activeMinAgo} dk önce seçtin` : `${activeMinAgo} min ago`}</Text> : null}
          </View>
          <Pressable onPress={send} disabled={busy} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? '👋 Bu anımı gönder' : '👋 Send this moment'}</Text>}
          </Pressable>
        </>
      ) : (
        <Pressable onPress={pick} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={s.btnText}>{tr ? 'Anımı seç ↓' : 'Pick my moment ↓'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#ffffff', borderRadius: 20, padding: 14, borderWidth: 2, borderColor: '#C7D2FE', shadowColor: '#4F46E5', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  av: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FDE68A', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 15.5, lineHeight: 20, color: '#1E1B4B' },
  sub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, lineHeight: 17, color: '#4B5563', marginTop: 2 },
  cur: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F9FAFB', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, marginTop: 12 },
  curName: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#111827' },
  curAgo: { fontFamily: 'DMSans_500Medium', fontSize: 12, color: '#6B7280' },
  btn: { backgroundColor: '#4F46E5', borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  btnText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#ffffff' },
  done: { backgroundColor: '#ECFDF5', borderRadius: 20, padding: 14, borderWidth: 2, borderColor: '#A7F3D0' },
  doneText: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, lineHeight: 20, color: '#065F46' },
});
