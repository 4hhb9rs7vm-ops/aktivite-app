// 1.6.4b: Bağlamlı bildirim sorusu. Kişi bir şey gönderip karşılık beklerken çıkar.
// source: 'ask' (anlarda soru) · 'react' (anlarda tepki) · 'chat' (arkadaşa mesaj) · 'friend' (arkadaşlık teklifi)
// Kendi kararını verir: gösterilemiyorsa hiçbir şey çizmez. Ölçüm: notif_ask_shown / notif_ask_answer + source.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { acceptNotifAsk, canAskNotifContext, noteNotifContextDeclined } from '@/lib/notifAsk';
import { hasNotificationPermission } from '@/lib/notifications';
import { registerPushToken } from '@/lib/ask';
import { getNotifyMode, setNotifyMode } from '@/lib/inbox';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const SOFT = '#C9D0E4';

export type NudgeSource = 'ask' | 'react' | 'chat' | 'friend' | 'game' | 'pick' | 'selam' | 'similar' | 'together' | 'zaman'; // 1.7.0g: similar · together // 1.6.5r: game · 1.6.6k: pick (A/B) · 1.6.8e: selam
type St = 'ask' | 'ok' | 'settings' | 'denied' | null;

// Üst bileşen her çizimde yeniden kurulsa bile (Mesaj kutusundaki iç bileşenler) durum ve ölçüm korunsun
const memo = new Map<string, St>();
const subs = new Set<() => void>();
function put(id: string, v: St) {
  memo.set(id, v);
  subs.forEach((f) => f());
}

const TEXT = {
  tr: {
    sub: 'Sadece sana bir şey gelince. 23:00–08:00 sessiz.',
    yes: 'Haber ver',
    no: 'Şimdi değil',
    settings: 'Ayarlar açıldı. Şu An bildirimlerini açınca haber vermeye başlarız.',
    denied: 'Bildirim izni kapalı. Telefonun ayarlarından Şu An bildirimlerini açınca gelmeye başlar.',
  },
  en: {
    sub: 'Only when something comes to you. Quiet 23:00–08:00.',
    yes: 'Notify me',
    no: 'Not now',
    settings: "Settings opened. Turn on notifications for Şu An and we'll start letting you know.",
    denied: 'Notifications are off. Turn them on for Şu An in your phone settings.',
  },
};

export function NotifNudge({
  id,
  source,
  title,
  sub,
  okText,
  lang,
  tone = 'light',
  style,
  preview,
}: {
  id: string; // bu soru için tekil anahtar (ör. teklif kimliği)
  source: NudgeSource;
  title: string;
  sub?: string;
  okText: string;
  lang: Lang;
  tone?: 'light' | 'dark';
  style?: object;
  preview?: string; // 1.6.5g: örnek bildirim metni (kişi neye izin verdiğini görsün)
}) {
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const [st, setStRaw] = useState<St>(memo.get(id) ?? null);
  const setSt = (v: St) => put(id, v);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const dark = tone === 'dark';

  useEffect(() => {
    alive.current = true;
    const sync = () => alive.current && setStRaw(memo.get(id) ?? null);
    subs.add(sync);
    sync();
    if (!memo.has(id)) {
      memo.set(id, null);
      canAskNotifContext()
        .then((ok) => {
          if (!ok) return;
          track('notif_ask_shown', { source });
          put(id, 'ask');
        })
        .catch(() => {});
    }
    return () => {
      alive.current = false;
      subs.delete(sync);
    };
  }, [id, source]);

  async function yes() {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const had = await hasNotificationPermission().catch(() => false);
    // Karşılık bekliyor: Mesaj kutusu bildirimi henüz seçilmemişse "anında" açılır
    const r = had ? 'granted' : await acceptNotifAsk('instant');
    track('notif_ask_answer', { answer: r, source });
    if (r === 'granted') {
      registerPushToken(true).catch(() => {});
      if (had) {
        const m = await getNotifyMode().catch(() => undefined);
        if (m === null) await setNotifyMode('instant').catch(() => false);
      }
    }
    setSt(r === 'granted' ? 'ok' : r);
    if (alive.current) setBusy(false);
  }

  function no() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    track('notif_ask_answer', { answer: 'later', source });
    noteNotifContextDeclined().catch(() => {});
    setSt(null);
  }

  if (!st) return null;
  if (st === 'ok') return <Text style={[s.ok, dark && { color: '#7DE0AE' }, style]}>{okText}</Text>;
  if (st === 'settings' || st === 'denied')
    return <Text style={[s.note, dark && { color: PEACH }, style]}>{st === 'settings' ? tx.settings : tx.denied}</Text>;
  return (
    <View style={[dark ? s.cardDark : s.card, style]}>
      <Text style={[s.title, dark && { color: '#ffffff' }]}>{title}</Text>
      {preview ? (
        <View style={s.pv}>
          <View style={s.pvIcon} />
          <View style={{ flex: 1 }}>
            <Text style={s.pvApp}>{(lang as string) === 'tr' ? 'ŞU AN · şimdi' : 'ŞU AN · now'}</Text>
            <Text style={s.pvBody}>{preview}</Text>
          </View>
        </View>
      ) : null}
      <Text style={[s.sub, dark && { color: SOFT }]}>{sub ?? tx.sub}</Text>
      <View style={s.btns}>
        <Pressable onPress={yes} disabled={busy} style={({ pressed }) => [s.yes, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={s.yesText}>{tx.yes}</Text>}
        </Pressable>
        <Pressable onPress={no} hitSlop={8} style={s.no} accessibilityRole="button">
          <Text style={[s.noText, dark && { color: SOFT }]}>{tx.no}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#FFF4EA', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: PEACH },
  cardDark: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 12 },
  title: { fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 12.5, color: '#7A7F94', marginTop: 3, lineHeight: 17 },
  btns: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  yes: { flex: 1, backgroundColor: PEACH, borderRadius: 12, paddingVertical: 10, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  yesText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  no: { paddingVertical: 10, paddingHorizontal: 12 },
  noText: { fontFamily: F.bold, fontSize: 14, color: '#7A7F94' },
  ok: { fontFamily: F.bold, fontSize: 13, color: '#2E9B63' },
  pv: { flexDirection: 'row', gap: 9, backgroundColor: '#ffffff', borderRadius: 14, padding: 10, marginTop: 9 },
  pvIcon: { width: 20, height: 20, borderRadius: 5, backgroundColor: NAVY, marginTop: 2 },
  pvApp: { fontFamily: F.bold, fontSize: 10.5, color: '#7A7F94', letterSpacing: 0.3 },
  pvBody: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#111111', marginTop: 2 },
  note: { fontFamily: F.medium, fontSize: 12.5, color: '#B5651D', lineHeight: 18 },
});
