// 1.6.0b: Uygulama açılınca ana ekranın en üstünde tek kart: "Sen yokken biri sana … bıraktı".
// Mesaj kutusunda son açılıştan beri yeni bir şey varsa görünür. Selam şeridi bu karta katılır
// (kart görünürken ayrı selam şeridi gizlenir; "selam da aldın" satırından karşılık verilebilir).
// Gör → Mesaj kutusu. Kapat → bir sonraki yeni şeye kadar çıkmaz. Kişi sayısı yazmaz.
// 1.6.0c: kişiye ilk kez bir şey geldiyse başlık İlk mesajın (hayatta bir kez).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { findReaction } from '@/lib/catalog';
import {
  cardDismissed,
  clockOf,
  dismissCard,
  fetchInboxTop,
  firstCardShown,
  markFirstCardShown,
  inboxSeenStamp,
  momentLabel,
  onInboxChanged,
  requestMomentsSeg,
  tagLabels,
  type InboxTop,
} from '@/lib/inbox';
import { onReactionsChanged } from '@/lib/reactions';
import { fetchSelamLive, hasSentSelam, markSelamsSeen, newSelamsSince, onSelamChanged, sendSelam } from '@/lib/selam';
import { checkBadges } from '@/lib/badges';
import { track } from '@/lib/analytics';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

const TEXT = {
  tr: {
    kicker: '✉️ SEN YOKKEN',
    firstKicker: '✉️ İLK MESAJIN',
    isNew: 'YENİ',
    firstGot: (r: string) => `Aynı anı seçen biri sana ${r} bıraktı`,
    got: (r: string) => `Biri sana ${r} bıraktı`,
    ask: (r: string) => `Sana bir soru var: ${r}`,
    back: (r: string, a: string) => `${r} tepkine karşılık geldi: ${a}`,
    answer: (a: string) => `Sorduğun soruya cevap geldi: ${a}`,
    askToo: 'Sana bir soru da var',
    selamToo: 'selam da aldın 👋',
    selamReply: 'Karşılık ver',
    selamDone: 'Selamın gitti 👋',
    close: 'Kapat',
    open: 'Gör ›',
  },
  en: {
    kicker: '✉️ WHILE YOU WERE AWAY',
    firstKicker: '✉️ YOUR FIRST MESSAGE',
    isNew: 'NEW',
    firstGot: (r: string) => `Someone in the same moment left you ${r}`,
    got: (r: string) => `Someone left you ${r}`,
    ask: (r: string) => `You have a question: ${r}`,
    back: (r: string, a: string) => `Your ${r} got a reply: ${a}`,
    answer: (a: string) => `Your question got an answer: ${a}`,
    askToo: 'There is a question for you too',
    selamToo: 'you got hellos too 👋',
    selamReply: 'Say hello back',
    selamDone: 'Hello sent 👋',
    close: 'Close',
    open: 'See ›',
  },
};

type Selam = { total: number; pending: string[] };

type Props = {
  lang: Lang;
  active: boolean;
  onOpen: () => void;
  onVisible: (v: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

export function HomeInboxCard({ lang, active, onOpen, onVisible, style }: Props) {
  const tr = (lang as string) === 'tr';
  const tx = tr ? TEXT.tr : TEXT.en;
  const [top, setTop] = useState<InboxTop | null>(null);
  const [selam, setSelam] = useState<Selam | null>(null);
  const [busy, setBusy] = useState(false);
  const [selamDone, setSelamDone] = useState(false);
  const [first, setFirst] = useState(false); // 1.6.0c: hayatta bir kez İlk mesajın kartı
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [t, seen] = await Promise.all([fetchInboxTop(), inboxSeenStamp()]);
      if (!alive.current) return;
      const fresh = !!t?.item && (t.got > seen.got || t.ans > seen.ans);
      if (!t || !fresh || (await cardDismissed({ got: t.got, ans: t.ans }))) {
        setTop(null);
        return;
      }
      // Selam: son girişten beri yeni geldiyse karta bir satır
      let sel: Selam | null = null;
      const s = await fetchSelamLive();
      if (s && s.total > 0 && (await newSelamsSince(s.total)) > 0) {
        const pending: string[] = [];
        for (const r of s.byActivity) {
          if (pending.length >= 3) break;
          if (!(await hasSentSelam(r.id))) pending.push(r.id);
        }
        sel = { total: s.total, pending };
      }
      const isFirst = t.first && !(await firstCardShown());
      if (!alive.current) return;
      setFirst(isFirst);
      setSelam(sel);
      setTop(t);
    } catch {}
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    const off1 = onInboxChanged(() => load());
    const off2 = onReactionsChanged(() => load());
    const off3 = onSelamChanged(() => load());
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') load();
    });
    return () => {
      alive.current = false;
      off1();
      off2();
      off3();
      sub.remove();
    };
  }, [load]);

  useEffect(() => {
    if (active) load();
  }, [active, load]);

  const item = top?.item ?? null;
  const r = item ? findReaction(item.activity, item.key) : null;
  const visible = active && !!top && !!item && !!r;

  useEffect(() => {
    onVisible(visible);
  }, [visible, onVisible]);

  if (!visible || !item || !r || !top) return null;

  const rLabel = `${r.emoji} ${tr ? r.tr : r.en}`;
  const reply = item.reply ? r.replies?.find((o) => o.key === item.reply) : null;
  const replyLabel = reply ? (tr ? reply.tr : reply.en) : '';
  const title =
    item.t === 'got'
      ? first
        ? tx.firstGot(rLabel)
        : tx.got(rLabel)
      : item.t === 'ask'
        ? tx.ask(rLabel)
        : item.t === 'back'
          ? tx.back(rLabel, replyLabel)
          : tx.answer(replyLabel);
  const tags = tagLabels(item.tags, lang);
  const extra: string[] = [];
  if (top.ask && item.t !== 'ask') extra.push(tx.askToo);
  if (selam) extra.push(tx.selamToo);
  const extraText = extra.length ? extra.join(' · ').replace(/^./, (c) => c.toLocaleUpperCase(tr ? 'tr-TR' : 'en-US')) : '';

  async function close() {
    if (!top) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    await dismissCard({ got: top.got, ans: top.ans });
    if (selam) await markSelamsSeen(selam.total);
    if (first) await markFirstCardShown();
    setTop(null);
  }

  async function open() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (selam) await markSelamsSeen(selam.total);
    if (first) await markFirstCardShown();
    requestMomentsSeg(); // 1.6.3u: kart anlardan gelen tepkiyi gösteriyor → Anlardan bölümü açılsın
    onOpen();
  }

  async function replySelam() {
    if (!selam || busy) return;
    setBusy(true);
    let sentAny = false;
    for (const id of selam.pending) {
      if (await sendSelam(id)) {
        sentAny = true;
        track('selam_sent', { id, reply: true });
      }
    }
    if (!alive.current) return;
    setBusy(false);
    if (sentAny) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSelamDone(true);
      checkBadges().catch(() => {});
    }
    setSelam((s) => (s ? { ...s, pending: [] } : s));
  }

  return (
    <View style={[styles.card, style]}>
      {first ? (
        <View style={styles.firstRow}>
          <Text style={styles.kicker}>{tx.firstKicker}</Text>
          <Text style={styles.newPill}>{tx.isNew}</Text>
        </View>
      ) : (
        <Text style={styles.kicker}>{tx.kicker}</Text>
      )}
      <Text style={styles.title}>{title}</Text>
      {item.t === 'answer' ? <Text style={styles.subtle}>{rLabel}</Text> : null}
      <View style={styles.subRow}>
        <Text style={styles.sub}>{`${momentLabel(item.activity, lang)} · ${clockOf(item.at)}`}</Text>
        {tags.slice(0, 1).map((t) => (
          <Text key={t} style={styles.tag}>
            {t}
          </Text>
        ))}
      </View>
      {extraText ? (
        <View style={styles.extra}>
          <Text style={styles.extraText}>{selamDone ? tx.selamDone : extraText}</Text>
          {selam && selam.pending.length && !selamDone ? (
            <Pressable onPress={replySelam} hitSlop={8} accessibilityRole="button">
              {busy ? <ActivityIndicator size="small" color={PEACH} /> : <Text style={styles.extraLink}>{tx.selamReply}</Text>}
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={styles.btns}>
        <Pressable onPress={close} hitSlop={8} accessibilityRole="button">
          <Text style={styles.close}>{tx.close}</Text>
        </Pressable>
        <Pressable onPress={open} style={({ pressed }) => [styles.open, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={styles.openText}>{tx.open}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: NAVY,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 15,
    shadowColor: NAVY,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  kicker: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.9, color: PEACH },
  firstRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  newPill: {
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 0.6,
    color: NAVY,
    backgroundColor: PEACH,
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 7,
    overflow: 'hidden',
  },
  title: { fontFamily: F.bold, fontSize: 17, lineHeight: 23, color: '#ffffff', marginTop: 6 },
  subtle: { fontFamily: F.medium, fontSize: 13, color: '#DDE3F3', marginTop: 3 },
  subRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  sub: { fontFamily: F.medium, fontSize: 12.5, color: '#B8C0D8' },
  tag: {
    fontFamily: F.bold,
    fontSize: 11.5,
    color: '#ffffff',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 8,
    overflow: 'hidden',
  },
  extra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  extraText: { flex: 1, fontFamily: F.medium, fontSize: 12.5, color: '#DDE3F3' },
  extraLink: { fontFamily: F.bold, fontSize: 12.5, color: PEACH },
  btns: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16, marginTop: 11 },
  close: { fontFamily: F.medium, fontSize: 13.5, color: '#B8C0D8' },
  open: { backgroundColor: PEACH, borderRadius: 14, paddingVertical: 8, paddingHorizontal: 16 },
  openText: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
});
