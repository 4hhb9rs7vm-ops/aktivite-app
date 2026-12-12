// 1.6.9n: Aidiyet ve izlenim paketi.
// - ImpressionPrompt: arkadaş sohbetinde gerçek bir etkileşimden sonra "izlenim bırak" (bağlama göre 3-4 hazır, hep olumlu seçenek; serbest yazı yok)
// - ImpressionCard: Ben sekmesinde "Senin hakkında" (yaşanmış etkileşimler; oran/puan yok, mesaj içeriği okunmaz)
// - AnTypeCard: "Bu haftaki ritmin" (son 14 günün seçimlerinden, haftada bir yenilenir)
// - FamiliarFaces: sonuç ekranında "Dün de bu anda olan N kişi bugün yine burada" + aynı anı yaşayanlara selam
// - DqTypeResult: günün sorusu sonucunda "Gece Kuşları en çok ne dedi?"
// Amaç: beğenilme açığını gerçek sinyalle kapatmak ve bir gruba ait hissettirmek.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { activityName, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { DOWNLOAD_PAGE } from '@/lib/invite';
import { hasSentSelam, onSelamChanged, sendSelam } from '@/lib/selam';
import { optionLabel, type DailyQuestion } from '@/lib/dailyQuestion';
import { ensureSession, supabase } from '@/lib/supabase';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

type Opt = { key: string; emoji: string; tr: string; en: string };

// Kapatılan izlenim kartları (arkadaş başına 7 gün gizli)
const DISMISS_KEY = 'imp_dismiss_v1';
const DISMISS_MS = 7 * 24 * 3600 * 1000;
async function isDismissed(friendId: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(DISMISS_KEY);
    const m = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return !!m[friendId] && Date.now() - m[friendId] < DISMISS_MS;
  } catch {
    return false;
  }
}
async function dismiss(friendId: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(DISMISS_KEY);
    const m = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const now = Date.now();
    for (const k of Object.keys(m)) if (now - m[k] > DISMISS_MS) delete m[k];
    m[friendId] = now;
    await AsyncStorage.setItem(DISMISS_KEY, JSON.stringify(m));
  } catch {}
}

// ---------------------------------------------------------------- İzlenim bırak (sohbet içi)
export function ImpressionPrompt({ friendId, name, lang }: { friendId: string; name: string; lang: Lang }) {
  const tr = (lang as string) !== 'en';
  const [st, setSt] = useState<{ show: boolean; ctx: 'game' | 'chat'; options: Opt[]; fromThem: Opt | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Opt | null>(null);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    let alive = true;
    setSt(null);
    setSent(null);
    setClosed(false);
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const [res, dis] = await Promise.all([supabase.rpc('impression_prompt', { p_friend: friendId }), isDismissed(friendId)]);
        const data = res.data;
        if (!alive || !data) return;
        const options: Opt[] = Array.isArray(data.options) ? data.options : [];
        const fromThem: Opt | null = data.from_them && data.from_them.key ? data.from_them : null;
        const show = !!data.show && !dis;
        setSt({ show, ctx: data.ctx === 'game' ? 'game' : 'chat', options, fromThem });
        if (show) track('impression', { act: 'prompt', ctx: data.ctx, recip: !!fromThem });
        if (fromThem) track('impression', { act: 'from_seen', k: fromThem.key });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [friendId]);

  if (!st || closed) return null;
  const fromLine = st.fromThem ? (tr ? `${name}: “${st.fromThem.tr}” ${st.fromThem.emoji}` : `${name}: “${st.fromThem.en}” ${st.fromThem.emoji}`) : null;

  // Bırakacak bir şey yoksa sadece karşı tarafın bıraktığını göster
  if (!st.show && !sent) {
    if (!fromLine) return null;
    return (
      <View style={s.pBox}>
        <Text style={s.pKicker}>{tr ? 'Sana bıraktığı izlenim' : 'Their impression of you'}</Text>
        <Text style={s.pFrom}>{fromLine}</Text>
      </View>
    );
  }

  async function leave(o: Opt) {
    if (busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    let ok = false;
    try {
      const { data } = await supabase.rpc('impression_leave', { p_friend: friendId, p_key: o.key });
      ok = !!data?.ok || data?.error === 'already';
    } catch {}
    setBusy(false);
    track('impression', { act: 'leave', k: o.key, ctx: st?.ctx, ok, recip: !!st?.fromThem });
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSent(o);
    }
  }

  function close() {
    track('impression', { act: 'close', ctx: st?.ctx });
    dismiss(friendId);
    setClosed(true);
  }

  const title = st.fromThem
    ? tr
      ? 'İzlenim bırak'
      : 'Leave an impression'
    : st.ctx === 'game'
      ? tr
        ? `${name} ile oyun nasıldı?`
        : `How was the game with ${name}?`
      : tr
        ? `${name} ile sohbet nasıldı?`
        : `How was chatting with ${name}?`;

  return (
    <View style={s.pBox}>
      {fromLine ? (
        <>
          <Text style={s.pKicker}>{tr ? 'Sana bıraktığı izlenim' : 'Their impression of you'}</Text>
          <Text style={[s.pFrom, { marginBottom: 8 }]}>{fromLine}</Text>
        </>
      ) : null}
      {sent ? (
        <Text style={s.pTitle}>{tr ? `İzlenimin gitti: “${sent.tr}” ${sent.emoji}` : `Sent: “${sent.en}” ${sent.emoji}`}</Text>
      ) : (
        <>
          <View style={s.pRow}>
            <Text style={[s.pTitle, { flex: 1 }]}>{title}</Text>
            <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
              <Ionicons name="close" size={18} color="#8B7FC0" />
            </Pressable>
          </View>
          {busy ? (
            <ActivityIndicator color="#7C3AED" style={{ marginTop: 10 }} />
          ) : (
            <View style={s.chips}>
              {st.options.map((o) => (
                <Pressable key={o.key} onPress={() => leave(o)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                  <Text style={s.chipText} numberOfLines={1}>
                    {o.emoji} {tr ? o.tr : o.en}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- Senin hakkında (Ben sekmesi)
type KeyN = Opt & { n: number };
type Imp = { total: number; unseen: number; week: KeyN[]; keys: KeyN[]; rematch: number; claps: number };

export function ImpressionCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) !== 'en';
  const [d, setD] = useState<Imp | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('my_impressions');
        if (!alive || !data) return;
        setD({
          total: Number(data.total) || 0,
          unseen: Number(data.unseen) || 0,
          week: Array.isArray(data.week) ? data.week : [],
          keys: Array.isArray(data.keys) ? data.keys : [],
          rematch: Number(data.rematch) || 0,
          claps: Number(data.claps) || 0,
        });
        track('impression', { act: 'card', total: Number(data.total) || 0, unseen: Number(data.unseen) || 0 });
        if (Number(data.unseen) > 0) supabase.rpc('impressions_seen').then(() => {}, () => {});
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!d) return null;

  const people = (n: number) => (tr ? (n === 1 ? 'Bir kişi' : `${n} kişi`) : n === 1 ? 'One person' : `${n} people`);
  const lines: string[] = [];
  // Yaşanmış etkileşimler, oran/puan yok
  for (const k of d.week.slice(0, 2)) lines.push(tr ? `Bu hafta ${people(k.n).toLowerCase()} sana “${k.tr}” ${k.emoji} dedi` : `This week ${people(k.n).toLowerCase()} said “${k.en}” ${k.emoji}`);
  if (!d.week.length && d.keys.length) {
    const k = d.keys[0];
    lines.push(tr ? `${people(k.n)} sana “${k.tr}” ${k.emoji} dedi` : `${people(k.n)} said “${k.en}” ${k.emoji}`);
  }
  if (d.rematch > 0) lines.push(tr ? `${d.rematch === 1 ? 'Bir rakibin' : `${d.rematch} rakibin`} rövanş istedi 🔁` : `${d.rematch} opponent${d.rematch > 1 ? 's' : ''} wanted a rematch 🔁`);
  if (d.claps > 0) lines.push(tr ? `Oyunlardan sonra ${d.claps} kez tebrik aldın 👏` : `You got ${d.claps} 👏 after games`);

  return (
    <View style={[s.card, style]}>
      <Text style={s.cTitle}>{tr ? '💛 Senin hakkında' : '💛 About you'}</Text>
      {d.unseen > 0 ? <Text style={s.cNew}>{tr ? `${d.unseen} yeni izlenim` : `${d.unseen} new`}</Text> : null}
      {lines.length ? (
        lines.map((l, i) => (
          <Text key={i} style={s.cLine}>
            {l}
          </Text>
        ))
      ) : (
        <Text style={s.cNote}>
          {tr ? 'Bir arkadaşınla sohbet edince ya da oyun oynayınca birbirinize izlenim bırakabilirsiniz. Gelenler burada görünür.' : 'After chatting or playing with a friend you can leave each other impressions. They show up here.'}
        </Text>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- Bu haftaki ritmin (an tipi)
const TYPES: Record<string, { e: string; tr: string; en: string; trP: string; enP: string }> = {
  night: { e: '🦉', tr: 'Gece Kuşu', en: 'Night Owl', trP: 'Gece Kuşları', enP: 'Night Owls' },
  early: { e: '🐦', tr: 'Erkenci Kuş', en: 'Early Bird', trP: 'Erkenci Kuşlar', enP: 'Early Birds' },
  busy: { e: '🐝', tr: 'Çalışkan Arı', en: 'Busy Bee', trP: 'Çalışkan Arılar', enP: 'Busy Bees' },
  fun: { e: '🎧', tr: 'Keyif Avcısı', en: 'Fun Seeker', trP: 'Keyif Avcıları', enP: 'Fun Seekers' },
  home: { e: '🏡', tr: 'Ev Kuşu', en: 'Homebody', trP: 'Ev Kuşları', enP: 'Homebodies' },
  social: { e: '🦋', tr: 'Sosyal Kelebek', en: 'Social Butterfly', trP: 'Sosyal Kelebekler', enP: 'Social Butterflies' },
  feel: { e: '💭', tr: 'Duygu Gezgini', en: 'Feeler', trP: 'Duygu Gezginleri', enP: 'Feelers' },
};
export function anTypeInfo(type: string | null | undefined) {
  return type ? (TYPES[type] ?? null) : null;
}

export function AnTypeCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) !== 'en';
  const [d, setD] = useState<{ type: string; members: number; top: string | null; early: boolean } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('my_an_type');
        if (!alive || !data || !data.type || !TYPES[data.type]) return;
        setD({ type: String(data.type), members: Number(data.members) || 0, top: typeof data.top === 'string' ? data.top : null, early: data.early === true });
        track('an_type', { act: 'show', t: data.type, early: data.early === true });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!d) return null;
  const t = TYPES[d.type];
  const topName = d.top ? activityName(d.top, lang) : null;

  function share() {
    if (!d) return;
    track('an_type', { act: 'share', t: d.type });
    const msg = tr
      ? `Şu An'da bu haftaki ritmim: ${t.tr} ${t.e} Bu hafta ${d.members} kişiyiz. Seninki ne? ${DOWNLOAD_PAGE}`
      : `My rhythm this week on Şu An: ${t.en} ${t.e} ${d.members} of us this week. What's yours? ${DOWNLOAD_PAGE}`;
    Share.share({ message: msg }).catch(() => {});
  }

  return (
    <View style={[s.tCard, style]}>
      <Text style={s.tEmoji}>{t.e}</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.tKicker}>{d.early ? (tr ? 'Şimdilik' : 'For now') : tr ? 'Bu haftaki ritmin' : 'Your rhythm this week'}</Text>
        <Text style={s.tTitle}>{tr ? t.tr : t.en}</Text>
        <Text style={s.tSub}>
          {tr ? `Bu hafta ${d.members} kişi ${t.tr.toLowerCase()} ritminde.` : `${d.members} people share this rhythm this week.`}
          {topName ? (tr ? ` En çok “${topName}” diyorlar.` : ` Their top moment: “${topName}”.`) : ''}
        </Text>
        <Text style={s.tNote}>{tr ? 'Son 14 gündeki seçimlerine göre, haftada bir yenilenir.' : 'Based on your last 14 days, refreshed weekly.'}</Text>
      </View>
      <Pressable onPress={share} hitSlop={8} style={({ pressed }) => [s.tShare, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <Text style={s.tShareText}>{tr ? 'Paylaş' : 'Share'}</Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------- Günün sorusu: grubun ne dedi
export function DqTypeResult({ question, lang }: { question: DailyQuestion; lang: Lang }) {
  const tr = (lang as string) !== 'en';
  const [d, setD] = useState<{ type: string; key: string; pct: number; n: number } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('dq_type_result', { p_question: question.id });
        if (!alive || !data || !data.type || !TYPES[data.type]) return;
        setD({ type: String(data.type), key: String(data.key), pct: Number(data.pct) || 0, n: Number(data.n) || 0 });
        track('an_type', { act: 'dq', t: data.type });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [question.id]);
  if (!d) return null;
  const t = TYPES[d.type];
  const opt = question.options.find((o) => o.key === d.key);
  if (!opt) return null;
  return (
    <View style={s.dqBox}>
      <Text style={s.dqKicker}>{tr ? `${t.e} ${t.trP} en çok ne dedi?` : `${t.e} What did ${t.enP} say?`}</Text>
      <Text style={s.dqText}>
        “{optionLabel(opt, lang)}” · %{d.pct}
      </Text>
      <Text style={s.dqSub}>{tr ? `${d.n} kişi cevapladı · bu haftaki ritmin` : `${d.n} answered · your rhythm this week`}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- Tanıdık yüzler (sonuç ekranı)
export function FamiliarFaces({ activityId, lang, style }: { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) !== 'en';
  const [d, setD] = useState<{ y: number; w: number; me: boolean } | null>(null);
  const [selamDone, setSelamDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    setD(null);
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('familiar_faces', { p_act: activityId });
        if (!alive || !data) return;
        const v = { y: Number(data.yesterday) || 0, w: Number(data.week) || 0, me: data.me_regular === true };
        if (v.y < 1 && v.w < 2) return;
        setD(v);
        track('familiar', { act: 'show', a: activityId, y: v.y, w: v.w, me: v.me });
      } catch {}
    })();
    hasSentSelam(activityId).then((v) => alive && setSelamDone(v));
    const off = onSelamChanged(() => hasSentSelam(activityId).then((v) => alive && setSelamDone(v)));
    return () => {
      alive = false;
      off();
    };
  }, [activityId]);
  if (!d) return null;

  async function selam() {
    if (selamDone || busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    const ok = await sendSelam(activityId);
    setBusy(false);
    track('familiar', { act: 'selam', a: activityId, ok });
    if (ok) {
      setSelamDone(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  }

  const name = activityName(activityId, lang);
  const text =
    d.y >= 1
      ? tr
        ? `Dün de “${name}” diyen ${d.y} kişi bugün yine burada${d.me ? ', tıpkı senin gibi.' : '.'}`
        : `${d.y} people who said “${name}” yesterday are here again${d.me ? ', just like you.' : '.'}`
      : tr
        ? `Bu hafta sık sık “${name}” diyen ${d.w} kişi şu an burada.`
        : `${d.w} regulars of “${name}” are here right now.`;
  return (
    <View style={[s.fBox, style]}>
      <Text style={s.fText}>👀 {text}</Text>
      <Pressable onPress={selam} disabled={selamDone || busy} style={({ pressed }) => [s.fBtn, selamDone && s.fBtnDone, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        {busy ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={s.fBtnText}>{selamDone ? (tr ? '✓ Selamın gitti' : '✓ Hi sent') : tr ? '👋 Aynı anı yaşayanlara selam ver' : '👋 Say hi to everyone here'}</Text>
        )}
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  pBox: { backgroundColor: '#F5F3FF', borderRadius: 16, padding: 12, marginTop: 10, marginHorizontal: 2, borderWidth: 1, borderColor: '#DDD6FE' },
  pRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pKicker: { fontFamily: F.medium, fontSize: 11.5, color: '#8B7FC0' },
  pFrom: { fontFamily: F.bold, fontSize: 14.5, color: '#7C3AED', marginTop: 2 },
  pTitle: { fontFamily: F.bold, fontSize: 14.5, lineHeight: 19, color: '#1F1147' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { backgroundColor: '#ffffff', borderRadius: 999, borderWidth: 1.5, borderColor: '#DDD6FE', paddingVertical: 7, paddingHorizontal: 11, maxWidth: '100%' },
  chipText: { fontFamily: F.bold, fontSize: 13, color: '#3B2A78' },

  card: { backgroundColor: '#FFF7E6', borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, borderWidth: 1.5, borderColor: '#FDE7B0' },
  cTitle: { fontFamily: F.bold, fontSize: 16, color: '#3A2A05' },
  cNew: { alignSelf: 'flex-start', fontFamily: F.bold, fontSize: 11.5, color: '#ffffff', backgroundColor: '#F59E0B', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6, overflow: 'hidden' },
  cLine: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 19, color: '#5A4310', marginTop: 6 },
  cNote: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#8A6D2A', marginTop: 6 },

  tCard: { backgroundColor: '#EEF2FF', borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: '#C7D2FE' },
  tEmoji: { fontSize: 32 },
  tKicker: { fontFamily: F.medium, fontSize: 11.5, color: '#6366F1' },
  tTitle: { fontFamily: F.bold, fontSize: 16, color: '#1E1B4B' },
  tSub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#4338CA', marginTop: 2 },
  tNote: { fontFamily: F.medium, fontSize: 11, lineHeight: 15, color: '#818CF8', marginTop: 4 },
  tShare: { backgroundColor: '#4F46E5', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  tShareText: { fontFamily: F.bold, fontSize: 12.5, color: '#ffffff' },

  dqBox: { backgroundColor: '#EEF2FF', borderRadius: 16, padding: 12, marginTop: 12 },
  dqKicker: { fontFamily: F.bold, fontSize: 13, color: '#4338CA' },
  dqText: { fontFamily: F.bold, fontSize: 15, color: '#1E1B4B', marginTop: 4 },
  dqSub: { fontFamily: F.medium, fontSize: 11.5, color: '#6366F1', marginTop: 3 },

  fBox: { backgroundColor: '#ECFDF5', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: '#A7F3D0' },
  fText: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 19, color: '#065F46' },
  fBtn: { backgroundColor: '#059669', borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginTop: 8 },
  fBtnDone: { backgroundColor: '#6EE7B7' },
  fBtnText: { fontFamily: F.bold, fontSize: 13.5, color: '#ffffff' },
});
