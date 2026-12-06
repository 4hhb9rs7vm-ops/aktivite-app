// 1.6.5g: "İlk arkadaşını bul". Yeni gelen (ilk 48 saat) an seçince sonuç ekranında:
// aynı anı son 3 saatte seçen ve arkadaş arayan en fazla 3 kişi (kimlik gizli). İkisi de evet derse arkadaş.
// Ayrıca biri sana "arkadaş olalım" demişse (liked) ana sayfada da çıkar (activityId = null).
// Evet deyince bağlamlı bildirim sorusu (NotifNudge, source 'friend') önizlemeli çıkar.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { isFirstDay, onFriendAskChange, openInviteSeen, setFriendAsk } from '@/lib/firstVisit';
import { answerFirstFriend, getFirstFriends, type FirstFriendCand } from '@/lib/firstFriends';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';
const GREEN = '#1E8E5A';

type RowSt = 'idle' | 'busy' | 'matched' | 'waiting' | 'skip' | 'err';

export function FirstFriendCard({
  activityId,
  activityName,
  emoji,
  lang,
  style,
}: {
  activityId: string | null; // null: sadece bana "arkadaş olalım" diyenler (ana sayfa)
  activityName?: string | null; // "Ders çalışıyorum"
  emoji?: string | null;
  lang: Lang;
  style?: StyleProp<ViewStyle>;
}) {
  const tr = (lang as string) === 'tr';
  const [list, setList] = useState<FirstFriendCand[] | null>(null);
  const [rows, setRows] = useState<Record<string, RowSt>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [profileFor, setProfileFor] = useState<string | null>(null);
  const alive = useRef(true);
  // 1.6.6p: ilk gün sonuç ekranında açık davet (OpenInviteCard) çıktıysa bu kart çıkmaz (aynı iş, tek kart)
  const [day0, setDay0] = useState(false);
  const [openHere, setOpenHere] = useState(openInviteSeen());
  useEffect(() => {
    isFirstDay().then((v) => alive.current && setDay0(v)).catch(() => {});
    return onFriendAskChange(() => setOpenHere(openInviteSeen()));
  }, []);
  const hiddenByOpen = day0 && !!activityId && openHere;
  useEffect(() => {
    const vis = (list ?? []).filter((c) => rows[c.cand] !== 'skip');
    const yes = Object.values(rows).some((v) => v === 'matched' || v === 'waiting');
    setFriendAsk('first', !!activityId && !hiddenByOpen && vis.length > 0 && !yes && !profileFor);
  }, [list, rows, hiddenByOpen, profileFor, activityId]);
  useEffect(() => () => setFriendAsk('first', false), []);

  useEffect(() => {
    alive.current = true;
    setList(null);
    setRows({});
    getFirstFriends(activityId).then((l) => {
      if (!alive.current) return;
      setList(l);
      if (l.length) track('first_friend_shown', { n: l.length, liked: l.filter((x) => x.liked).length, home: !activityId });
    });
    return () => {
      alive.current = false;
    };
  }, [activityId]);

  async function answer(c: FirstFriendCand, yes: boolean) {
    if (rows[c.cand] === 'busy') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setRows((r) => ({ ...r, [c.cand]: 'busy' }));
    const r = await answerFirstFriend(c.cand, yes, activityId ?? c.activity);
    if (!alive.current) return;
    track('first_friend_answer', { yes, liked: c.liked, result: r.ok ? (r.matched ? 'matched' : 'waiting') : r.error });
    if (!yes) {
      setRows((x) => ({ ...x, [c.cand]: 'skip' }));
      return;
    }
    if (r.ok) {
      if (r.matched) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        if (r.name) setNames((n) => ({ ...n, [c.cand]: r.name as string }));
      }
      setRows((x) => ({ ...x, [c.cand]: r.matched ? 'matched' : 'waiting' }));
      return;
    }
    if (r.error === 'profile') {
      setRows((x) => ({ ...x, [c.cand]: 'idle' }));
      setProfileFor(c.cand);
      return;
    }
    setRows((x) => ({ ...x, [c.cand]: 'err' }));
    setMsg(
      r.error === 'daily'
        ? tr
          ? 'Bugünlük yeterince teklif gönderdin, yarın yine dene.'
          : "You've sent enough offers for today."
        : r.error === 'limit'
          ? tr
            ? 'Arkadaş sınırına ulaşıldı.'
            : 'Friend limit reached.'
          : r.error === 'gone' || r.error === 'already'
            ? tr
              ? 'Bu kişi artık uygun değil.'
              : 'This person is no longer available.'
            : tr
              ? 'Bağlantı yok, biraz sonra tekrar dene.'
              : 'No connection, try again later.'
    );
  }

  if (!list || !list.length || hiddenByOpen) return null;
  const visible = list.filter((c) => rows[c.cand] !== 'skip');
  if (!visible.length) return null;
  const anyYes = Object.values(rows).some((v) => v === 'matched' || v === 'waiting');
  const firstMatched = list.find((c) => rows[c.cand] === 'matched');
  const liked = list.some((c) => c.liked);
  const act = (activityName ?? '').toLocaleLowerCase(tr ? 'tr-TR' : 'en-US');

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{liked ? (tr ? '👋 SENİNLE ARKADAŞ OLMAK İSTİYOR' : '👋 WANTS TO BE FRIENDS') : tr ? '👋 İLK ARKADAŞINI BUL' : '👋 FIND YOUR FIRST FRIEND'}</Text>
      <Text style={styles.title}>
        {liked
          ? tr
            ? 'Aynı anı seçen biri seninle arkadaş olmak istiyor'
            : 'Someone who picked the same moment wants to be friends'
          : tr
            ? `Şu an ${act ? `"${act}" diyen ` : 'seninle aynı anı seçen '}${visible.length} kişi arkadaş arıyor`
            : `${visible.length} people who picked the same moment are looking for friends`}
      </Text>
      {visible.map((c) => {
        const st = rows[c.cand] ?? 'idle';
        return (
          <View key={c.cand} style={styles.row}>
            <View style={styles.av}>
              <Text style={{ fontSize: 17 }}>{emoji || '🙂'}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>
                {st === 'matched' && names[c.cand] ? names[c.cand] : c.liked ? (tr ? 'Sana evet dedi 👀' : 'Said yes to you 👀') : tr ? 'Aynı anı seçen biri' : 'Someone in the same moment'}
              </Text>
              <Text style={styles.meta}>
                {st === 'matched'
                  ? tr
                    ? '🎉 Artık arkadaşsınız'
                    : '🎉 You are friends now'
                  : st === 'waiting'
                    ? tr
                      ? '✅ Teklifin gitti, o da evet derse arkadaş olursunuz'
                      : '✅ Sent. Friends if they say yes too'
                    : tr
                      ? `${c.mins < 60 ? `${c.mins} dk` : `${Math.round(c.mins / 60)} sa`} önce seçti`
                      : `picked ${c.mins < 60 ? `${c.mins} min` : `${Math.round(c.mins / 60)} h`} ago`}
              </Text>
            </View>
            {st === 'idle' || st === 'busy' || st === 'err' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Pressable
                  onPress={() => answer(c, true)}
                  disabled={st === 'busy'}
                  style={({ pressed }) => [styles.go, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  {st === 'busy' ? <ActivityIndicator size="small" color="#ffffff" /> : <Text style={styles.goText}>{tr ? '🤝 Arkadaş ol' : '🤝 Be friends'}</Text>}
                </Pressable>
                {c.liked ? null : (
                  <Pressable onPress={() => answer(c, false)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr ? 'Geç' : 'Skip'}>
                    <Text style={styles.skip}>✕</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
          </View>
        );
      })}
      {msg ? <Text style={styles.warn}>{msg}</Text> : null}
      {!anyYes ? (
        <Text style={styles.note}>
          {tr ? 'O da evet derse arkadaş olursunuz; adınız o zaman görünür.' : "If they say yes too you become friends; names show then."}
        </Text>
      ) : (
        <NotifNudge
          id={`first-friend:${activityId ?? 'home'}`}
          source="friend"
          lang={lang}
          title={
            firstMatched
              ? tr
                ? `${names[firstMatched.cand] ?? 'Arkadaşın'} sana yazınca ya da ne yaptığını sorunca haber verelim mi?`
                : `Should we let you know when ${names[firstMatched.cand] ?? 'your friend'} writes or asks what you're up to?`
              : tr
                ? 'O da evet deyince haber verelim mi?'
                : 'Should we let you know when they say yes?'
          }
          preview={
            firstMatched
              ? tr
                ? `${names[firstMatched.cand] ?? 'Arkadaşın'}: 👋 Selam! Şu an ne yapıyorsun?`
                : `${names[firstMatched.cand] ?? 'Your friend'}: 👋 Hi! What are you up to?`
              : tr
                ? '🎉 Arkadaş oldunuz! Bir selam ver 👋'
                : '🎉 You are now friends! Say hi 👋'
          }
          okText={tr ? '🔔 Tamam, haber vereceğiz' : "🔔 OK, we'll let you know"}
          style={{ marginTop: 10 }}
        />
      )}
      <FriendProfileSheet
        visible={!!profileFor}
        lang={lang}
        onClose={(saved) => {
          const id = profileFor;
          setProfileFor(null);
          const c = list.find((x) => x.cand === id);
          if (saved && c) setTimeout(() => answer(c, true), 250);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF4EA', borderRadius: 22, borderWidth: 2, borderColor: PEACH, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  title: { fontFamily: F.bold, fontSize: 16, lineHeight: 22, color: NAVY, marginTop: 6, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', borderRadius: 16, paddingHorizontal: 11, paddingVertical: 9, marginTop: 7 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#DCE3F2', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  meta: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 1 },
  go: { backgroundColor: NAVY, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, minHeight: 34, justifyContent: 'center' },
  goText: { fontFamily: F.bold, fontSize: 12.5, color: '#ffffff' },
  skip: { fontFamily: F.bold, fontSize: 14, color: MUTED, paddingHorizontal: 4 },
  note: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, marginTop: 9 },
  warn: { fontFamily: F.bold, fontSize: 13, lineHeight: 18, color: '#B5651D', marginTop: 9 },
  ok: { color: GREEN },
});
