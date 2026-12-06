// 1.6.4l: İlk gün bağlantı kartı. Arkadaşı olmayan birine, karşılık bulduğu son konuşmadan tek dokunuşla arkadaşlık teklifi.
// İlk gün teklif gönderenlerin çoğu ertesi gün dönüyor; bu kart o adımı ana ekrana taşır.
// Kurallar: yalnızca arkadaşı yokken, günde bir kez ("Şimdi değil" denirse o gün çıkmaz), hassas anlarda çıkmaz (sunucu).
// Ölçüm: invite_ask_shown / invite_ask_answer, source: 'connect'.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { findReaction } from '@/lib/catalog';
import { getConnectSuggestion, offerFriend, type ConnectSuggestion } from '@/lib/friends';
import { track } from '@/lib/analytics';
import { claimPromptSlot } from '@/lib/firstVisit';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';
const KEY = 'connect_card_v1'; // { day, done } — o gün kapatıldı/gösterildi

const OCC: Record<string, { tr: string; en: string }> = {
  student: { tr: 'Öğrenci', en: 'Student' },
  uni: { tr: 'Öğrenci', en: 'Student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğrenci', en: 'Working student' },
  home: { tr: 'Evdeki biri', en: 'At home' },
};

const TEXT = {
  tr: {
    kick: '🤝 BİR BAĞLANTIN VAR',
    title: 'Aynı anı yaşadığın biri sana cevap verdi',
    titleIn: 'Aynı anı yaşadığın biri seninle arkadaş olmak istiyor',
    asked: 'Sorduğun',
    left: 'Bıraktığın',
    answer: 'Cevabı',
    theyAsked: 'Sana sordu',
    you: 'Senin cevabın',
    sub: 'Arkadaş olursanız ne yaptığını görür, hazır mesajlarla yazışırsınız.',
    yes: '🤝 Arkadaş ol',
    no: 'Şimdi değil',
    more: (n: number) => `+${n} kişi daha · Mesaj kutusunda`,
    sent: '⏳ Teklifin gitti. O da evet derse ikinize de haber vereceğiz.',
    matched: (n: string) => `🎉 ${n} ile artık arkadaşsınız. Arkadaşlar'da onu görebilirsin.`,
    limit: 'Bugünlük arkadaşlık teklifin doldu. Yarın yine deneyebilirsin.',
    err: 'Bağlantı yok, biraz sonra tekrar dene.',
    nTitle: '🔔 Kabul edince haber verelim mi?',
    nSub: 'Bildirim kapalıyken öğrenemezsin. 23:00–08:00 sessiz.',
    nOk: '✓ Tamam, kabul edince haber vereceğiz.',
  },
  en: {
    kick: '🤝 YOU HAVE A CONNECTION',
    title: 'Someone in the same moment answered you',
    titleIn: 'Someone in the same moment wants to be friends',
    asked: 'You asked',
    left: 'You left',
    answer: 'Their answer',
    theyAsked: 'They asked you',
    you: 'Your answer',
    sub: 'As friends you can see what they are up to and send ready-made messages.',
    yes: '🤝 Be friends',
    no: 'Not now',
    more: (n: number) => `+${n} more · in your Inbox`,
    sent: "⏳ Request sent. If they say yes too, we'll tell you both.",
    matched: (n: string) => `🎉 You and ${n} are now friends. See them in Friends.`,
    limit: "You've used today's friend requests. Try again tomorrow.",
    err: 'No connection, try again a bit later.',
    nTitle: '🔔 Want us to tell you when they accept?',
    nSub: "You won't find out with notifications off. Quiet 23:00–08:00.",
    nOk: "✓ Done, we'll let you know when they accept.",
  },
};

function istanbulDay(): string {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export function ConnectCard({ lang, active, style }: { lang: Lang; active: boolean; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const tx = tr ? TEXT.tr : TEXT.en;
  const [s, setS] = useState<ConnectSuggestion | null>(null);
  const [st, setSt] = useState<'ask' | 'sent' | 'matched' | 'msg'>('ask');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(false);
  const shown = useRef<number | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const v = raw ? JSON.parse(raw) : null;
      if (v?.day === istanbulDay() && v?.done) return;
    } catch {}
    const r = await getConnectSuggestion();
    if (!alive.current) return;
    // 1.6.6p: öneri kartı ilk gün çıkmaz, sonra açılış başına en fazla bir "ara ara" kartı (gelen teklif hariç)
    if (r && !r.incoming && !(await claimPromptSlot('connect'))) return;
    if (!alive.current) return;
    if (r) {
      setS(r);
      setSt('ask');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!active || st !== 'ask') return;
    load();
    const sub = AppState.addEventListener('change', (a) => a === 'active' && load());
    return () => sub.remove();
  }, [active, load, st]);

  useEffect(() => {
    if (s && active && shown.current !== s.event) {
      shown.current = s.event;
      track('invite_ask_shown', { source: 'connect', incoming: s.incoming });
    }
  }, [s, active]);

  function close() {
    AsyncStorage.setItem(KEY, JSON.stringify({ day: istanbulDay(), done: true })).catch(() => {});
  }

  async function yes() {
    if (!s || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const r = await offerFriend(s.event, true);
    setBusy(false);
    if (!alive.current) return;
    track('invite_ask_answer', { source: 'connect', yes: true, result: r.ok ? (r.matched ? 'matched' : 'sent') : r.error });
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      close();
      if (r.matched) {
        setMsg(tx.matched(r.name));
        setSt('matched');
      } else setSt('sent');
      return;
    }
    if (r.error === 'profile') {
      setProfile(true);
      return;
    }
    if (r.error === 'already') {
      setS(null);
      return;
    }
    setMsg(r.error === 'limit' || r.error === 'limit_me' ? tx.limit : tx.err);
    setSt('msg');
  }

  function no() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    track('invite_ask_answer', { source: 'connect', yes: false });
    close();
    setS(null);
  }

  if (!s || !active) return null;
  const r = findReaction(s.activity, s.key);
  if (!r) return null;
  const rep = r.replies?.find((o) => o.key === s.reply) ?? null;
  const L = (o: { tr: string; en: string }) => (tr ? o.tr : o.en);
  const occ = s.occ ? OCC[s.occ] : null;

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tx.kick}</Text>
      {st === 'ask' ? (
        <>
          <Text style={styles.title}>{s.incoming ? tx.titleIn : tx.title}</Text>
          <View style={styles.q}>
            <Text style={styles.qText}>
              {s.mine ? (r.kind === 'ask' ? tx.asked : tx.left) : tx.theyAsked}{' '}
              <Text style={styles.b}>{`${r.emoji} ${L(r)}`}</Text>
            </Text>
            {rep ? (
              <Text style={styles.qText}>
                {s.mine ? tx.answer : tx.you}: <Text style={styles.b}>{L(rep)}</Text>
                {occ ? `  ·  ${L(occ)}` : ''}
              </Text>
            ) : null}
          </View>
          <Text style={styles.sub}>{tx.sub}</Text>
          <View style={styles.btns}>
            <Pressable onPress={yes} disabled={busy} style={({ pressed }) => [styles.yes, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              {busy ? <ActivityIndicator color={NAVY} /> : <Text style={styles.yesText}>{tx.yes}</Text>}
            </Pressable>
            <Pressable onPress={no} hitSlop={8} style={styles.no} accessibilityRole="button">
              <Text style={styles.noText}>{tx.no}</Text>
            </Pressable>
          </View>
          {s.more > 0 ? <Text style={styles.more}>{tx.more(s.more)}</Text> : null}
        </>
      ) : st === 'sent' ? (
        <>
          <Text style={styles.ok}>{tx.sent}</Text>
          <NotifNudge id={`connect:${s.event}`} source="friend" title={tx.nTitle} sub={tx.nSub} okText={tx.nOk} lang={lang} style={{ marginTop: 10 }} />
        </>
      ) : (
        <Text style={st === 'matched' ? styles.ok : styles.warn}>{msg}</Text>
      )}
      <FriendProfileSheet
        visible={profile}
        lang={lang}
        onClose={(saved) => {
          setProfile(false);
          if (saved) setTimeout(() => yes(), 250);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 2, borderColor: PEACH, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  title: { fontFamily: F.bold, fontSize: 16.5, lineHeight: 22, color: NAVY, marginTop: 6 },
  q: { backgroundColor: '#F6F7FB', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginTop: 10, gap: 3 },
  qText: { fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: NAVY },
  b: { fontFamily: F.bold },
  sub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: MUTED, marginTop: 8 },
  btns: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  yes: { flex: 1, backgroundColor: PEACH, borderRadius: 14, paddingVertical: 13, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  yesText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  no: { paddingVertical: 10, paddingHorizontal: 10 },
  noText: { fontFamily: F.bold, fontSize: 14, color: MUTED },
  more: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 9, textAlign: 'center' },
  ok: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#1E8E5A', backgroundColor: '#E8F6EE', borderRadius: 14, padding: 12, marginTop: 10, overflow: 'hidden' },
  warn: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#B5651D', marginTop: 10 },
});
