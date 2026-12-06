// 1.6.9e: Pasif anlar için "boş an" kartı (sonuç ekranı, oran kartının hemen altında).
// Uzanıyorum / Dinleniyorum / Telefonda geziniyorum / Sıkılıyorum / Erteliyorum / Boş boş oturuyorum.
// Üç tek dokunuşluk seçenek: aynı anı seçen biriyle 1 el oyun · o anı seçenlere selam · günün sorusu.
// A/B: kullanıcı kimliğinin son hanesi çiftse kart (P), tekse kart yok (H, bugünkü ekran). Şu An Ekibi hep görür.
// Sunucuda analiz: ('x' || right(user_id::text, 1))::bit(4)::int % 2 = 0 → P
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { openRandomGames } from '@/lib/games';
import { openTabFromNotification } from '@/lib/ask';
import { hasSentSelam, onSelamChanged, sendSelam } from '@/lib/selam';
import { ensureSession, supabase } from '@/lib/supabase';
import { MomentPoll } from '@/components/MomentPoll';

export const PASSIVE_ACTS = ['lying', 'resting', 'scrolling', 'bored', 'procrastinating', 'nothing'];

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

const HEAD: Record<string, { tr: string; en: string; who: string; whoEn: string; e: string }> = {
  lying: { tr: 'Uzanırken sıkılma 😌', en: "Don't get bored lying down 😌", who: 'uzanıyor', whoEn: 'lying down', e: '🛋' },
  resting: { tr: 'Dinlenirken biraz eğlen 😌', en: 'Have a little fun while resting 😌', who: 'dinleniyor', whoEn: 'resting', e: '🍃' },
  scrolling: { tr: 'Gezinmek yerine biriyle oyna 📱', en: 'Play someone instead of scrolling 📱', who: 'telefonda geziniyor', whoEn: 'scrolling', e: '📱' },
  bored: { tr: 'Sıkılma, biri seni bekliyor 🙃', en: "Don't be bored, someone's waiting 🙃", who: 'sıkılıyor', whoEn: 'bored', e: '🥱' },
  procrastinating: { tr: 'Ertelerken 1 el oyna 😅', en: 'Play one round while you put it off 😅', who: 'erteliyor', whoEn: 'procrastinating', e: '⏳' },
  nothing: { tr: 'Boş oturma, biriyle oyna 😌', en: "Don't just sit, play someone 😌", who: 'boş boş oturuyor', whoEn: 'doing nothing', e: '🪑' },
};

const OPP: Record<string, { tr: string; en: string }> = {
  lying: { tr: 'Uzanan biriyle 1 el oyna', en: 'Play a round with someone lying down' },
  resting: { tr: 'Dinlenen biriyle 1 el oyna', en: 'Play a round with someone resting' },
  scrolling: { tr: 'Gezinen biriyle 1 el oyna', en: 'Play a round with someone scrolling' },
  bored: { tr: 'Sıkılan biriyle 1 el oyna', en: 'Play a round with someone bored' },
  procrastinating: { tr: 'Erteleyen biriyle 1 el oyna', en: 'Play a round with a procrastinator' },
  nothing: { tr: 'Boş oturan biriyle 1 el oyna', en: 'Play a round with someone idle' },
};

const SELAM: Record<string, { tr: string; en: string }> = {
  lying: { tr: 'Uzananlara selam ver', en: 'Wave to those lying down' },
  resting: { tr: 'Dinlenenlere selam ver', en: 'Wave to those resting' },
  scrolling: { tr: 'Gezinenlere selam ver', en: 'Wave to those scrolling' },
  bored: { tr: 'Sıkılanlara selam ver', en: 'Wave to the bored' },
  procrastinating: { tr: 'Erteleyenlere selam ver', en: 'Wave to procrastinators' },
  nothing: { tr: 'Boş oturanlara selam ver', en: 'Wave to the idle' },
};

let groupCache: 'P' | 'H' | null = null;
async function passiveGroup(): Promise<'P' | 'H'> {
  if (groupCache) return groupCache;
  try {
    await ensureSession().catch(() => false);
    const { data } = await supabase.auth.getSession();
    const id = data.session?.user?.id ?? '';
    const last = parseInt(id.slice(-1), 16);
    if (Number.isNaN(last)) return 'H';
    groupCache = last % 2 === 0 ? 'P' : 'H';
    return groupCache;
  } catch {
    return 'H';
  }
}

// Kart gösterilecek mi (pasif an + P grubu ya da ekip). index.tsx bununla kompakt oyun satırını gizler.
export function usePassiveCard(activityId: string, tester: boolean): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    if (!PASSIVE_ACTS.includes(activityId)) {
      setOn(false);
      return;
    }
    if (tester) {
      setOn(true);
      return;
    }
    passiveGroup().then((g) => {
      if (!alive) return;
      setOn(g === 'P');
      track('passive_card', { act: 'group', g, a: activityId });
    });
    return () => {
      alive = false;
    };
  }, [activityId, tester]);
  return on;
}

type Props = { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> };

export function PassiveCard({ activityId, lang, style }: Props) {
  const tr = (lang as string) === 'tr';
  const h = HEAD[activityId] ?? HEAD.lying;
  const [n, setN] = useState<number | null>(null);
  const [selamDone, setSelamDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const shown = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('passive_now', { p_act: activityId });
        if (alive && data && typeof data.now === 'number') setN(data.now);
      } catch {}
    })();
    hasSentSelam(activityId).then((v) => alive && setSelamDone(v));
    const off = onSelamChanged(() => hasSentSelam(activityId).then((v) => alive && setSelamDone(v)));
    if (!shown.current) {
      shown.current = true;
      track('passive_card', { act: 'show', a: activityId });
    }
    return () => {
      alive = false;
      off();
    };
  }, [activityId]);

  const sub =
    n !== null && n >= 2
      ? tr
        ? `Şu an ${n} kişi seninle aynı anda ${h.who}. Birini seç, tek dokunuşla başla:`
        : `${n} people are ${h.whoEn} right now, like you. Pick one, start with a tap:`
      : tr
        ? 'Seninle aynı anı seçenlerle tek dokunuşla buluş:'
        : 'Meet people in the same moment with one tap:';

  function game() {
    Haptics.selectionAsync().catch(() => {});
    track('passive_card', { act: 'game', a: activityId });
    track('rgame_open', { kind: 'rps', from: 'passive' });
    openRandomGames('rps');
  }

  async function selam() {
    if (selamDone || busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy('selam');
    const ok = await sendSelam(activityId);
    setBusy(null);
    track('passive_card', { act: 'selam', a: activityId, ok });
    if (ok) {
      setSelamDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }

  function question() {
    Haptics.selectionAsync().catch(() => {});
    track('passive_card', { act: 'question', a: activityId });
    openTabFromNotification('polls');
  }

  return (
    <View style={[s.card, style]}>
      <Text style={s.title}>{tr ? h.tr : h.en}</Text>
      <Text style={s.sub}>{sub}</Text>

      <Pressable onPress={game} style={({ pressed }) => [s.opt, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={s.e}>🎮</Text>
        <Text style={s.optText} numberOfLines={2}>
          {tr ? (OPP[activityId] ?? OPP.lying).tr : (OPP[activityId] ?? OPP.lying).en}
        </Text>
        <Text style={s.r}>{tr ? '~10 sn' : '~10 s'}</Text>
      </Pressable>

      <Pressable onPress={selam} disabled={selamDone || !!busy} style={({ pressed }) => [s.opt, selamDone && s.optDone, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={s.e}>👋</Text>
        <Text style={s.optText} numberOfLines={2}>
          {selamDone
            ? tr
              ? 'Selamın gitti! Gelen selamlar Mesajlar’da'
              : 'Wave sent! Replies show in Messages'
            : tr
              ? (SELAM[activityId] ?? SELAM.lying).tr
              : (SELAM[activityId] ?? SELAM.lying).en}
        </Text>
        {busy === 'selam' ? <ActivityIndicator color="#ffffff" /> : <Text style={s.r}>{selamDone ? '✓' : tr ? 'anında' : 'instant'}</Text>}
      </Pressable>

      <Pressable onPress={question} style={({ pressed }) => [s.opt, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={s.e}>❓</Text>
        <Text style={s.optText} numberOfLines={2}>
          {tr ? 'Günün sorusu: sen ne dersin?' : "Today's question: what do you say?"}
        </Text>
        <Text style={s.r}>{tr ? '1 dk' : '1 min'}</Text>
      </Pressable>
      {/* 1.6.9k: bu saatin mini anketi (canlı sonuç) */}
      <MomentPoll activityId={activityId} lang={lang} dark style={{ marginTop: 10 }} />
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#6D5BD0', borderRadius: 18, padding: 14 },
  title: { fontFamily: F.bold, fontSize: 16, color: '#ffffff' },
  sub: { fontFamily: F.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 9,
  },
  optDone: { backgroundColor: 'rgba(255,255,255,0.10)' },
  e: { fontSize: 22 },
  optText: { flex: 1, fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  r: { fontFamily: F.medium, fontSize: 12, color: 'rgba(255,255,255,0.85)' },
});
