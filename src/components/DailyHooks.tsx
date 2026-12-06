// 1.6.9j: Arkadaşlık ve ertesi gün bağları.
// FriendSameCard: sonuç ekranında, arkadaşın şu an aynı andaysa "Arkadaşın da şu an … · Selam ver".
// YesterdayCard: ana ekranda, dün bu saatlerde seçtiğin anı hatırlatır (bugün henüz an seçmediysen).
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import { activityName, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { getFriends, type Friend } from '@/lib/friends';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { openTabFromNotification } from '@/lib/ask';
import { ActivityIndicator, Share } from 'react-native';
import { DOWNLOAD_PAGE } from '@/lib/invite';
import { withMoment } from '@/lib/pendingPick';
import { ensureSession, supabase } from '@/lib/supabase';

const MOOD = new Set(['happy', 'calm', 'hurt', 'angry', 'bored', 'procrastinating', 'nothing', 'sick', 'money', 'sleep']);

export function FriendSameCard({ activityId, lang, style }: { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [list, setList] = useState<Friend[]>([]);
  const logged = useRef(false);
  useEffect(() => {
    let alive = true;
    if (MOOD.has(activityId)) return;
    // Seçimden hemen sonra sunucudaki an da güncellensin diye kısa bekle
    const t = setTimeout(() => {
      getFriends()
        .then((fs) => {
          if (!alive) return;
          const same = fs.filter((f) => !f.official && f.activityId === activityId);
          setList(same);
          if (same.length && !logged.current) {
            logged.current = true;
            track('friend_same_card', { act: 'show', n: same.length, a: activityId });
          }
        })
        .catch(() => {});
    }, 1200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [activityId]);
  if (!list.length) return null;
  const f = list[0];
  const name = activityName(activityId, lang);
  const more = list.length - 1;
  return (
    <View style={[s.card, style]}>
      <Text style={s.title} numberOfLines={2}>
        {tr
          ? `🤝 ${f.name}${more > 0 ? ` ve ${more} arkadaşın` : ''} da şu an "${name}"`
          : `🤝 ${f.name}${more > 0 ? ` and ${more} more` : ''} also: "${name}"`}
      </Text>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          track('friend_same_card', { act: 'open', a: activityId });
          openChatFromNotification(f.id, null);
          openTabFromNotification('inbox');
        }}
        style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={s.btnText}>{tr ? '👋 Selam ver' : '👋 Say hi'}</Text>
      </Pressable>
    </View>
  );
}

type Entry = { id: string; at: number };

export function YesterdayCard({
  history,
  lang,
  onPick,
  style,
}: {
  history: Entry[];
  lang: Lang;
  onPick: (activityId: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const tr = (lang as string) === 'tr';
  const logged = useRef(false);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yStart = start - 24 * 3600 * 1000;
  if (history.some((e) => e.at >= start)) return null; // bugün zaten seçti
  const yest = history.filter((e) => e.at >= yStart && e.at < start);
  if (!yest.length) return null;
  // Dün, şu anki saate en yakın an
  const target = now.getTime() - 24 * 3600 * 1000;
  const best = yest.reduce((a, b) => (Math.abs(b.at - target) < Math.abs(a.at - target) ? b : a));
  const d = new Date(best.at);
  const hh = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const name = activityName(best.id, lang);
  if (!logged.current) {
    logged.current = true;
    track('yesterday_card', { act: 'show', a: best.id });
  }
  return (
    <View style={[s.yCard, style]}>
      <Text style={s.yTitle}>{tr ? `Dün ${hh}'de: "${name}"` : `Yesterday at ${hh}: "${name}"`}</Text>
      <Text style={s.ySub}>{tr ? 'Bugün ne yapıyorsun? Aynıysa tek dokunuş.' : 'What about today? Same? One tap.'}</Text>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          track('yesterday_card', { act: 'same', a: best.id });
          onPick(best.id);
        }}
        style={({ pressed }) => [s.yBtn, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={s.yBtnText}>{tr ? `Bugün de "${name}"` : `"${name}" again`}</Text>
      </Pressable>
    </View>
  );
}


// ---- 1.6.9k: Yarına söz ----
// Akşam (17:00 sonrası) sonuç ekranında: "Yarın bu saatte ne yapıyor olacaksın?" Ertesi gün aynı saatte bildirim + ana ekranda "Tuttun mu?".
export function PromiseSetCard({ activityId, options, lang, style }: { activityId: string; options: string[]; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [state, setState] = useState<'loading' | 'ask' | 'done' | 'hidden'>('loading');
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    if (new Date().getHours() < 17) {
      setState('hidden');
      return;
    }
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('promise_state');
        if (!alive) return;
        if (data?.pending) {
          setChosen(String(data.pending.activity));
          setState('done');
        } else {
          setState('ask');
          track('promise', { act: 'show' });
        }
      } catch {
        if (alive) setState('hidden');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (state === 'loading' || state === 'hidden') return null;
  const now = new Date();
  const hh = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  async function pick(id: string) {
    if (busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    let ok = false;
    try {
      const { data } = await supabase.rpc('promise_set', { p_act: id });
      ok = !!data?.ok;
    } catch {}
    setBusy(false);
    track('promise', { act: 'set', a: id, ok, same: id === activityId });
    if (ok) {
      setChosen(id);
      setState('done');
    }
  }
  const list = [activityId, ...options.filter((o) => o !== activityId)].slice(0, 5);
  return (
    <View style={[s.pCard, style]}>
      {state === 'done' && chosen ? (
        <Text style={s.pTitle}>
          {tr ? `🔮 Söz verdin: yarın ${hh} civarı "${activityName(chosen, lang)}". Tuttun mu diye soracağız.` : `🔮 Promise made: tomorrow around ${hh}, "${activityName(chosen, lang)}". We'll ask if you kept it.`}
        </Text>
      ) : (
        <>
          <Text style={s.pTitle}>{tr ? `🔮 Yarın ${hh}'de ne yapıyor olacaksın?` : `🔮 What will you be doing tomorrow at ${hh}?`}</Text>
          {busy ? (
            <ActivityIndicator color="#5B21B6" style={{ marginTop: 8 }} />
          ) : (
            <View style={s.pWrap}>
              {list.map((id) => (
                <Pressable key={id} onPress={() => pick(id)} style={({ pressed }) => [s.pChip, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                  <Text style={s.pChipText} numberOfLines={1}>
                    {id === activityId ? (tr ? `Yine "${activityName(id, lang)}"` : `"${activityName(id, lang)}" again`) : activityName(id, lang)}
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

export function PromiseDueCard({ lang, onKept, style }: { lang: Lang; onKept: (activityId: string) => void; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [due, setDue] = useState<{ id: number; activity: string; pct: number | null } | null>(null);
  const [answered, setAnswered] = useState<boolean | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('promise_state');
        if (!alive || !data?.due) return;
        setDue({ id: Number(data.due.id), activity: String(data.due.activity), pct: data.due.kept_pct == null ? null : Number(data.due.kept_pct) });
        track('promise', { act: 'due_show' });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, []);
  if (!due) return null;
  async function answer(kept: boolean) {
    if (!due) return;
    Haptics.selectionAsync().catch(() => {});
    setAnswered(kept);
    track('promise', { act: kept ? 'kept' : 'broken', a: due.activity });
    try {
      await supabase.rpc('promise_answer', { p_id: due.id, p_kept: kept });
    } catch {}
    if (kept) setTimeout(() => onKept(due.activity), 700);
  }
  const name = activityName(due.activity, lang);
  return (
    <View style={[s.pCard, style]}>
      {answered === null ? (
        <>
          <Text style={s.pTitle}>{tr ? `🔮 Dün söz vermiştin: "${name}". Tuttun mu?` : `🔮 Yesterday you promised: "${name}". Did you keep it?`}</Text>
          {due.pct != null ? <Text style={s.pSub}>{tr ? `Bu sözü verenlerin %${due.pct}'i tuttu.` : `${due.pct}% of people kept this promise.`}</Text> : null}
          <View style={s.pWrap}>
            <Pressable onPress={() => answer(true)} style={[s.pChip, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]} accessibilityRole="button">
              <Text style={s.pChipText}>{tr ? '✓ Tuttum' : '✓ Kept it'}</Text>
            </Pressable>
            <Pressable onPress={() => answer(false)} style={s.pChip} accessibilityRole="button">
              <Text style={s.pChipText}>{tr ? '✗ Tutmadım 😅' : '✗ Nope 😅'}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={s.pTitle}>{answered ? (tr ? '🎉 Sözünü tuttun! Anını seçiyoruz…' : '🎉 You kept it!') : tr ? '😅 Olur böyle. Bugün ne yapıyorsun?' : '😅 It happens. What are you doing today?'}</Text>
      )}
    </View>
  );
}

// ---- 1.6.9k: Mesai bitti anı (hafta içi 16:30–20:30) ----
export function OffWorkCard({ lang, onPick, style }: { lang: Lang; onPick: () => void; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [n, setN] = useState<number | null>(null);
  const d = new Date();
  const mins = d.getHours() * 60 + d.getMinutes();
  const on = d.getDay() >= 1 && d.getDay() <= 5 && mins >= 16 * 60 + 30 && mins < 20 * 60 + 30;
  useEffect(() => {
    let alive = true;
    if (!on) return;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('moment_recent', { p_act: 'off_work' });
        if (alive && data) setN(Number(data.today) || 0);
        track('offwork_card', { act: 'show' });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [on]);
  if (!on) return null;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        track('offwork_card', { act: 'pick' });
        onPick();
      }}
      style={({ pressed }) => [s.oCard, style, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <Text style={{ fontSize: 26 }}>🏁</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.oTitle}>{tr ? 'Mesai bitti mi?' : 'Off work yet?'}</Text>
        <Text style={s.oSub}>
          {n && n >= 2
            ? tr
              ? `Bugün ${n} kişi "Mesaiden çıktım" dedi. Sen de katıl, selamlaşın.`
              : `${n} people got off work today. Join them.`
            : tr
              ? 'Günü birlikte kapatalım: "Mesaiden çıktım" de.'
              : 'Close the day together: tap "Just got off work".'}
        </Text>
      </View>
    </Pressable>
  );
}


// ---- 1.6.9l: Haftalık an karnesi + son 3 anım (Ben sekmesi; Pazar akşamı ana ekranda haber) ----
export function weekStats(history: Entry[]) {
  const since = Date.now() - 7 * 24 * 3600 * 1000;
  const week = history.filter((e) => e.at >= since);
  const counts: Record<string, number> = {};
  week.forEach((e) => (counts[e.id] = (counts[e.id] ?? 0) + 1));
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? null;
  const night = week.filter((e) => {
    const h = new Date(e.at).getHours();
    return h >= 23 || h < 5;
  }).length;
  const days = new Set(week.map((e) => new Date(e.at).toDateString())).size;
  const last3 = [...history].sort((a, b) => b.at - a.at).slice(0, 3).map((e) => e.id);
  return { n: week.length, top: top ? { id: top[0], n: top[1] } : null, night, days, last3 };
}

function weekTitle(st: ReturnType<typeof weekStats>, tr: boolean): string {
  if (st.night >= 3) return tr ? 'Gece Kuşu 🦉' : 'Night Owl 🦉';
  if (st.days >= 6) return tr ? 'Her Gün Buradayım 🔥' : 'Every Day 🔥';
  if (st.top && ['study', 'work', 'remote', 'jobhunt'].includes(st.top.id)) return tr ? 'Çalışkan Arı 🐝' : 'Busy Bee 🐝';
  if (st.top && ['lying', 'resting', 'nothing', 'sleep'].includes(st.top.id)) return tr ? 'Keyif Ustası 😌' : 'Chill Master 😌';
  if (st.top && ['scrolling', 'gaming', 'tv', 'music'].includes(st.top.id)) return tr ? 'Ekran Kaşifi 📱' : 'Screen Explorer 📱';
  return tr ? 'Anların Kâşifi 🧭' : 'Moment Explorer 🧭';
}

export function WeekCard({ history, lang, style }: { history: Entry[]; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const st = weekStats(history);
  const logged = useRef(false);
  if (st.n < 2) return null;
  if (!logged.current) {
    logged.current = true;
    track('week_card', { act: 'show', n: st.n });
  }
  const title = weekTitle(st, tr);
  const topName = st.top ? activityName(st.top.id, lang) : null;
  const topPct = st.top ? Math.round((st.top.n / st.n) * 100) : 0;
  async function share() {
    Haptics.selectionAsync().catch(() => {});
    const link = withMoment(DOWNLOAD_PAGE, st.top?.id ?? null, topName ?? undefined);
    const msg = tr
      ? `Bu hafta Şu An'da "${title}" çıktım. En çok "${topName}" dedim (%${topPct}). Senin haftan nasıl geçti? 👀 ${link}`
      : `This week on Şu An I'm a "${title}". Most picked: "${topName}" (${topPct}%). How was your week? 👀 ${link}`;
    try {
      const r = await Share.share({ message: msg });
      track('week_card', { act: r.action !== Share.dismissedAction ? 'share' : 'dismiss' });
    } catch {}
  }
  return (
    <View style={[s.wCard, style]}>
      <Text style={s.wKick}>{tr ? 'BU HAFTAN' : 'YOUR WEEK'}</Text>
      <Text style={s.wTitle}>{title}</Text>
      <Text style={s.wLine}>
        {tr
          ? `${st.days} gün, ${st.n} an. En çok "${topName}" (%${topPct}).`
          : `${st.days} days, ${st.n} moments. Most: "${topName}" (${topPct}%).`}
      </Text>
      {st.last3.length ? (
        <View style={s.wChips}>
          <Text style={s.wSmall}>{tr ? 'Son 3 anın:' : 'Your last 3:'}</Text>
          {st.last3.map((id, i) => (
            <Text key={`${id}${i}`} style={s.wChip} numberOfLines={1}>
              {activityName(id, lang)}
            </Text>
          ))}
        </View>
      ) : null}
      <Pressable onPress={share} style={({ pressed }) => [s.wBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={s.wBtnText}>{tr ? '📤 Haftanı paylaş' : '📤 Share your week'}</Text>
      </Pressable>
    </View>
  );
}

export function WeekReadyCard({ history, lang, onOpen, style }: { history: Entry[]; lang: Lang; onOpen: () => void; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const d = new Date();
  if (d.getDay() !== 0 || d.getHours() < 18) return null;
  const st = weekStats(history);
  if (st.n < 3) return null;
  return (
    <Pressable
      onPress={() => {
        track('week_card', { act: 'home_open' });
        onOpen();
      }}
      style={({ pressed }) => [s.oCard, { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }, style, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <Text style={{ fontSize: 26 }}>📊</Text>
      <View style={{ flex: 1 }}>
        <Text style={[s.oTitle, { color: '#7C2D12' }]}>{tr ? `Haftan hazır: ${weekTitle(st, tr)}` : `Your week: ${weekTitle(st, tr)}`}</Text>
        <Text style={[s.oSub, { color: '#9A3412' }]}>{tr ? 'Ben sekmesinde gör, istersen paylaş ›' : 'See it in Me, share if you like ›'}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#ECFDF5', borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: '#A7F3D0' },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, lineHeight: 19, color: '#065F46' },
  btn: { backgroundColor: '#059669', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  btnText: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#ffffff' },
  yCard: { backgroundColor: '#ffffff', borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: '#E0E7FF' },
  yTitle: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#0F2A52' },
  ySub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#5D6478', marginTop: 2 },
  yBtn: { alignSelf: 'flex-start', backgroundColor: '#EEF2FF', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, marginTop: 10 },
  yBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 13.5, color: '#4338CA' },
  pCard: { backgroundColor: '#F5F3FF', borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: '#DDD6FE' },
  pTitle: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, lineHeight: 19, color: '#4C1D95' },
  pSub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#6D28D9', marginTop: 3 },
  pWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  pChip: { borderRadius: 999, borderWidth: 1.5, borderColor: '#DDD6FE', backgroundColor: '#ffffff', paddingVertical: 7, paddingHorizontal: 12, maxWidth: '100%' },
  pChipText: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#4C1D95' },
  wCard: { backgroundColor: '#0F2A52', borderRadius: 22, padding: 16 },
  wKick: { fontFamily: 'DMSans_700Bold', fontSize: 11, letterSpacing: 1, color: '#A5B4FC' },
  wTitle: { fontFamily: 'DMSans_700Bold', fontSize: 20, color: '#ffffff', marginTop: 4 },
  wLine: { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#C9D3EE', marginTop: 4 },
  wChips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 10 },
  wSmall: { fontFamily: 'DMSans_500Medium', fontSize: 12, color: '#C9D3EE' },
  wChip: { fontFamily: 'DMSans_700Bold', fontSize: 12, color: '#ffffff', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10, overflow: 'hidden' },
  wBtn: { backgroundColor: '#ffffff', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 12 },
  wBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#0F2A52' },
  oCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F0FDFA', borderRadius: 18, padding: 14, borderWidth: 1.5, borderColor: '#99F6E4' },
  oTitle: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#134E4A' },
  oSub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#0F766E', marginTop: 2 },
});
