// 1.7.0q: "⚡ Şu An zamanı" ekranı (bildirimden doğrudan açılır) ve ana sayfa şeridi.
// Akış: 5 dk sayaç + an seçimi → herkesin o anki yüzdeleri, rozet / seri → arkadaşların o an ne yapıyordu.
// Seçim normal günün anından ayrıdır. Türkiye yüzdeleri ve arkadaşlar ancak kendi anını seçince açılır.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { awardBadges, type BadgeId } from '@/lib/badges';
import { normalize } from '@/lib/avatar';
import { buildKey, sendFriendMsg } from '@/lib/friendMsgs';
import {
  actEmoji,
  actLabel,
  clockOf,
  getZaman,
  mmss,
  onOpenZaman,
  onZamanChange,
  openZaman,
  pickZaman,
  secondsLeft,
  zamanCached,
  zamanChoices,
  type ZamanState,
} from '@/lib/zaman';
import { AvatarArt } from '@/components/AvatarArt';
import { NotifNudge } from '@/components/NotifNudge';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const PEACH_BG = '#FFE3CF';
const MUTED = '#6B6F7B';
const GREEN = '#1E8E5A';
const BOLT = '#FACC15';

// ---------------- Ana sayfa şeridi ----------------
export function ZamanBanner({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [st, setSt] = useState<ZamanState | null>(zamanCached());
  const [, setTick] = useState(0);
  useEffect(() => {
    let on = true;
    const load = () => getZaman().then((s) => on && s && setSt(s));
    load();
    const off = onZamanChange(() => on && setSt(zamanCached()));
    const t1 = setInterval(load, 60000);
    const t2 = setInterval(() => setTick((x) => x + 1), 1000);
    const sub = AppState.addEventListener('change', (x) => x === 'active' && load());
    return () => {
      on = false;
      off();
      clearInterval(t1);
      clearInterval(t2);
      sub.remove();
    };
  }, []);
  if (!st || st.phase === 'before') return null;
  const left = secondsLeft(st);
  const live = st.phase === 'live' && left > 0;
  let text: string | null = null;
  let sub = '›';
  if (!st.mine && live) {
    text = tr ? `⚡ Şu An zamanı! ${st.liveN} kişi seçti` : `⚡ Şu An time! ${st.liveN} picked`;
    sub = `${mmss(left)} ›`;
  } else if (!st.mine) {
    text = tr ? `⚡ Şu An zamanı geçti (${clockOf(st.startsAt)}), sen de seç` : `⚡ Şu An time passed (${clockOf(st.startsAt)}), pick yours`;
  } else if (st.final) {
    text = tr ? '🌙 Şu An zamanı sonuçları açıklandı' : '🌙 Şu An time results are in';
  } else {
    text = tr ? `⚡ ${clockOf(st.startsAt)} Şu An zamanı · sonuç 21:30'da` : `⚡ ${clockOf(st.startsAt)} Şu An time · results at 21:30`;
  }
  return (
    <Pressable
      onPress={() => {
        track('zaman_banner', { phase: st.phase, picked: st.mine ? 1 : 0 });
        openZaman('banner');
      }}
      style={({ pressed }) => [s.ban, style, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <Text style={s.banText} numberOfLines={1}>
        {text}
      </Text>
      <Text style={s.banSub}>{sub}</Text>
    </Pressable>
  );
}

// ---------------- Ekran (her yerden açılır) ----------------
export function ZamanHost({ lang }: { lang: Lang }) {
  const tr = (lang as string) === 'tr';
  const [via, setVia] = useState<string | null>(null);
  const [st, setSt] = useState<ZamanState | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string[] | null>(null);
  const [sending, setSending] = useState(false);
  const [, setTick] = useState(0);
  const opened = useRef(0);

  useEffect(
    () =>
      onOpenZaman((v) => {
        setShowAll(false);
        setErr(null);
        setSentTo(null);
        setSt(zamanCached());
        setVia(v);
        opened.current = Date.now();
      }),
    []
  );

  const load = useCallback(async () => {
    setLoading(true);
    const r = await getZaman();
    setLoading(false);
    if (r) setSt(r);
  }, []);

  useEffect(() => {
    if (!via) return;
    load().then(() => {
      const c = zamanCached();
      track('zaman_open', { via, phase: c?.phase ?? 'none', picked: c?.mine ? 1 : 0 });
    });
    const t1 = setInterval(load, 10000);
    const t2 = setInterval(() => setTick((x) => x + 1), 1000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [via, load]);

  if (!via) return null;
  const close = () => setVia(null);

  async function pick(id: string) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(id);
    setErr(null);
    const r = await pickZaman(id, via ?? 'x');
    setBusy(null);
    if (!r.ok) {
      setErr(
        r.error === 'not_yet'
          ? tr
            ? 'Bugünün Şu An zamanı henüz gelmedi.'
            : "Today's Şu An time hasn't come yet."
          : tr
            ? 'Bağlantı sorunu, tekrar dene.'
            : 'Connection problem, try again.'
      );
      return;
    }
    if (r.state) setSt(r.state);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    track('zaman_pick', { a: id, via: via ?? 'x', on_time: r.state?.mine?.onTime ? 1 : 0, sec: Math.round((Date.now() - opened.current) / 1000) });
    if (r.badge) setTimeout(() => awardBadges([r.badge as BadgeId]).catch(() => {}), 900);
  }

  const left = st ? secondsLeft(st) : 0;
  const live = !!st && st.phase === 'live' && left > 0;
  const { quick, all } = zamanChoices();
  const list = showAll ? all : quick;
  const same = st?.mine ? st.friends.filter((f) => f.picked && !f.hidden && f.activityId === st.mine?.activityId) : [];
  const picked = st ? st.friends.filter((f) => f.picked) : [];
  const waiting = st ? st.friends.filter((f) => !f.picked).length : 0;

  async function hiAll() {
    if (sending || !st?.mine) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSending(true);
    const key = buildKey('ben_de', st.mine.activityId, null);
    const ok: string[] = [];
    for (const x of same.slice(0, 5)) {
      let r = await sendFriendMsg(x.userId, key);
      if (!r.ok && r.error === 'not_now') r = await sendFriendMsg(x.userId, 'h_hi');
      if (r.ok) ok.push(x.name);
    }
    setSending(false);
    setSentTo(ok);
    track('zaman_hi', { a: st.mine.activityId, n: same.length, ok: ok.length });
    if (ok.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={s.root}>
        <View style={s.box}>
          {!st ? (
            loading ? (
              <ActivityIndicator color={NAVY} style={{ marginVertical: 40 }} />
            ) : (
              <>
                <Text style={[s.title, { textAlign: 'center' }]}>{tr ? 'Bağlantı sorunu, tekrar dene.' : 'Connection problem, try again.'}</Text>
                <Pressable onPress={close} style={s.btn} accessibilityRole="button">
                  <Text style={s.btnText}>{tr ? 'Kapat' : 'Close'}</Text>
                </Pressable>
              </>
            )
          ) : st.phase === 'before' ? (
            <>
              <View style={s.hero}>
                <Text style={s.kick2}>{tr ? '⚡ ŞU AN ZAMANI' : '⚡ ŞU AN TIME'}</Text>
                <Text style={s.heroSub}>
                  {tr ? 'Bugünün Şu An zamanı henüz gelmedi. Saati kimse bilmiyor; gelince herkese aynı anda haber veriyoruz.' : "Today's Şu An time hasn't come yet. Nobody knows when; everyone gets notified at the same moment."}
                </Text>
                {st.streak > 0 ? <Text style={s.badge}>{tr ? `⚡ ${st.streak} gün seri` : `⚡ ${st.streak}-day streak`}</Text> : null}
              </View>
              <NotifNudge
                id={`zaman-${st.day}`}
                source="zaman"
                title={tr ? 'Şu An zamanı gelince haber verelim mi?' : 'Notify you when Şu An time comes?'}
                sub={tr ? 'Günde tek bildirim, saati her gün farklı.' : 'One notification a day, a different time each day.'}
                okText={tr ? '🔔 Evet, haber ver' : '🔔 Yes, notify me'}
                lang={lang}
                style={{ marginTop: 12 }}
              />
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
                <Text style={s.close}>{tr ? 'Kapat' : 'Close'}</Text>
              </Pressable>
            </>
          ) : !st.mine ? (
            <ScrollView contentContainerStyle={{ paddingBottom: 4 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={s.hero}>
                <Text style={s.kick2}>{tr ? '⚡ ŞU AN ZAMANI' : '⚡ ŞU AN TIME'}</Text>
                <Text style={s.timer}>{live ? mmss(left) : clockOf(st.startsAt)}</Text>
                <Text style={s.heroSub}>
                  {live
                    ? tr
                      ? `Herkes aynı anda · şu ana kadar ${st.liveN} kişi`
                      : `Everyone at once · ${st.liveN} so far`
                    : tr
                      ? `5 dakika doldu. Yine de seçebilirsin, "geç" sayılır.`
                      : 'The 5 minutes are up. You can still pick; it counts as late.'}
                </Text>
                {live ? (
                  <View style={s.bar}>
                    <View style={[s.barIn, { width: `${Math.round((left / 300) * 100)}%` }]} />
                  </View>
                ) : null}
              </View>
              <Text style={s.ask}>{tr ? 'Tam şu an ne yapıyorsun?' : 'What are you doing right now?'}</Text>
              <View style={s.grid}>
                {list.map((a) => (
                  <Pressable
                    key={a.id}
                    onPress={() => pick(a.id)}
                    disabled={!!busy}
                    style={({ pressed }) => [s.cell, pressed && { opacity: 0.8 }, busy === a.id && { borderColor: PEACH, backgroundColor: PEACH_BG }]}
                    accessibilityRole="button"
                  >
                    {busy === a.id ? <ActivityIndicator color={NAVY} /> : <Text style={{ fontSize: 22 }}>{a.emoji ?? '⭐'}</Text>}
                    <Text style={s.cellText} numberOfLines={2}>
                      {actLabel(a.id, lang)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {!showAll ? (
                <Pressable onPress={() => setShowAll(true)} hitSlop={8} accessibilityRole="button">
                  <Text style={s.more}>{tr ? 'Tüm anlar ›' : 'All moments ›'}</Text>
                </Pressable>
              ) : null}
              {err ? <Text style={s.err}>{err}</Text> : null}
              <View style={s.lock}>
                <Text style={s.lockText}>{tr ? '🔒 Anını seçince herkesin şu anını ve arkadaşlarını gör' : '🔒 Pick your moment to see everyone and your friends'}</Text>
              </View>
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
                <Text style={s.close}>{tr ? 'Kapat' : 'Close'}</Text>
              </Pressable>
            </ScrollView>
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
              <View style={[s.hero, { paddingVertical: 12 }]}>
                <Text style={s.kick2}>{tr ? `⚡ ${clockOf(st.startsAt)} · ŞU AN ZAMANI` : `⚡ ${clockOf(st.startsAt)} · ŞU AN TIME`}</Text>
                <Text style={s.me}>
                  {tr ? 'Sen: ' : 'You: '}
                  {actEmoji(st.mine.activityId)} {actLabel(st.mine.activityId, lang)}
                </Text>
                <Text style={[s.badge, !st.mine.onTime && s.badgeLate]}>
                  {st.mine.onTime
                    ? tr
                      ? `⚡ Tam zamanında${st.streak > 1 ? ` · ${st.streak} gün seri` : ''}`
                      : `⚡ Right on time${st.streak > 1 ? ` · ${st.streak}-day streak` : ''}`
                    : tr
                      ? '⏱ Geç kaldın · seri ilerlemedi'
                      : '⏱ Late · streak not counted'}
                </Text>
              </View>

              <View style={s.card}>
                <Text style={s.kick}>{tr ? `TÜRKİYE ŞU AN · ${st.total} KİŞİ` : `EVERYONE AT ${clockOf(st.startsAt)} · ${st.total}`}</Text>
                {st.results.map((x) => {
                  const mine = x.id === st.mine?.activityId;
                  return (
                    <View key={x.id} style={[s.res, mine && s.resMine]}>
                      <Text style={s.resName} numberOfLines={1}>
                        {actEmoji(x.id)} {actLabel(x.id, lang)}
                      </Text>
                      <View style={s.resBar}>
                        <View style={[s.resIn, { width: `${Math.max(4, x.pct)}%` }]} />
                      </View>
                      <Text style={s.resPct}>%{x.pct}</Text>
                    </View>
                  );
                })}
                <Text style={s.note}>
                  {st.mine.onTime
                    ? tr
                      ? `Seninle aynı: ${st.sameN} kişi. `
                      : `Same as you: ${st.sameN}. `
                    : ''}
                  {st.final ? (tr ? 'Kesin sonuç.' : 'Final result.') : tr ? "Sonuç 21:30'da kesinleşir." : 'Final at 21:30.'}
                </Text>
              </View>

              <View style={s.card}>
                <Text style={s.kick}>{tr ? `👥 ARKADAŞLARIN · ${clockOf(st.startsAt)}` : `👥 YOUR FRIENDS · ${clockOf(st.startsAt)}`}</Text>
                {picked.length === 0 ? (
                  <Text style={s.note}>
                    {st.friends.length === 0
                      ? tr
                        ? 'Arkadaşın olunca onların o an ne yaptığını da burada görürsün.'
                        : "Once you have friends, you'll see what they were doing here."
                      : tr
                        ? 'Arkadaşlarından henüz seçen yok.'
                        : 'None of your friends picked yet.'}
                  </Text>
                ) : (
                  picked.slice(0, 12).map((f, i) => {
                    const cfg = normalize(f.avatar);
                    return (
                      <View key={f.userId} style={[s.fr, i > 0 && s.frLine]}>
                        <View style={s.av}>{cfg ? <AvatarArt cfg={cfg} size={32} /> : <Text style={{ fontSize: 16 }}>🙂</Text>}</View>
                        <Text style={s.frName} numberOfLines={1}>
                          {f.name}
                        </Text>
                        <Text style={s.frAct} numberOfLines={1}>
                          {f.hidden ? (tr ? '🔒 Özel' : '🔒 Private') : f.activityId ? `${actEmoji(f.activityId)} ${actLabel(f.activityId, lang)}` : ''}
                        </Text>
                        {f.late ? <Text style={s.late}>{tr ? 'geç' : 'late'}</Text> : null}
                      </View>
                    );
                  })
                )}
                {waiting > 0 ? <Text style={s.note}>{tr ? `⏳ ${waiting} arkadaşın henüz seçmedi` : `⏳ ${waiting} friends haven't picked yet`}</Text> : null}
                {same.length > 0 ? (
                  sentTo ? (
                    <Text style={s.sent}>
                      {sentTo.length ? (tr ? `👋 Gönderildi: ${sentTo.join(', ')}` : `👋 Sent: ${sentTo.join(', ')}`) : tr ? 'Şu an gönderilemedi.' : "Couldn't send right now."}
                    </Text>
                  ) : (
                    <Pressable onPress={hiAll} disabled={sending} style={({ pressed }) => [s.hi, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                      {sending ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={s.hiText} numberOfLines={2}>
                          {tr
                            ? `👋 "Ben de" gönder: ${same.slice(0, 2).map((x) => x.name).join(', ')}${same.length > 2 ? ` +${Math.min(same.length, 5) - 2}` : ''}`
                            : `👋 Send "Me too": ${same.slice(0, 2).map((x) => x.name).join(', ')}${same.length > 2 ? ` +${Math.min(same.length, 5) - 2}` : ''}`}
                        </Text>
                      )}
                    </Pressable>
                  )
                ) : null}
              </View>

              <NotifNudge
                id={`zaman-r-${st.day}`}
                source="zaman"
                title={tr ? 'Her gün bir kez, Şu An zamanı gelince haber verelim mi?' : 'Once a day, notify you when Şu An time comes?'}
                sub={tr ? 'Günde tek bildirim, saati her gün farklı.' : 'One notification a day, a different time each day.'}
                okText={tr ? '🔔 Evet, haber ver' : '🔔 Yes, notify me'}
                lang={lang}
                style={{ marginTop: 12 }}
              />
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button">
                <Text style={s.close}>{tr ? 'Kapat' : 'Close'}</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(15,42,82,0.88)', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 50 },
  box: { backgroundColor: '#F5F6FA', borderRadius: 24, padding: 14, maxHeight: '100%' },
  hero: { backgroundColor: NAVY, borderRadius: 20, padding: 16, alignItems: 'center' },
  kick2: { fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, color: BOLT },
  timer: { fontFamily: F.bold, fontSize: 40, color: '#FFFFFF', marginTop: 4, letterSpacing: 1 },
  heroSub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#C9D3E6', textAlign: 'center', marginTop: 4 },
  bar: { alignSelf: 'stretch', height: 6, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10, overflow: 'hidden' },
  barIn: { height: 6, backgroundColor: BOLT },
  me: { fontFamily: F.bold, fontSize: 15, color: '#FFFFFF', marginTop: 4 },
  badge: { fontFamily: F.bold, fontSize: 12.5, color: '#854D0E', backgroundColor: '#FEF9C3', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, marginTop: 8, overflow: 'hidden' },
  badgeLate: { color: '#4B5563', backgroundColor: '#E5E7EB' },
  ask: { fontFamily: F.medium, fontSize: 13, color: MUTED, textAlign: 'center', marginTop: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  cell: { width: '48.5%', backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#E6E8EF', borderRadius: 14, paddingVertical: 11, paddingHorizontal: 6, alignItems: 'center', minHeight: 70, justifyContent: 'center' },
  cellText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY, textAlign: 'center', marginTop: 3 },
  more: { fontFamily: F.bold, fontSize: 13, color: NAVY, textAlign: 'center', marginTop: 10 },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#B91C1C', textAlign: 'center', marginTop: 8 },
  lock: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E6E8EF', padding: 14, marginTop: 12 },
  lockText: { fontFamily: F.bold, fontSize: 13, color: NAVY, textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#E6E8EF', padding: 13, marginTop: 10 },
  kick: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.7, color: '#B5651D', marginBottom: 4 },
  title: { fontFamily: F.bold, fontSize: 16, lineHeight: 22, color: NAVY },
  res: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5, paddingHorizontal: 4, borderRadius: 8 },
  resMine: { backgroundColor: PEACH_BG },
  resName: { width: '44%', fontFamily: F.medium, fontSize: 12.5, color: '#1F2433' },
  resBar: { flex: 1, height: 9, borderRadius: 6, backgroundColor: '#EEF0F5', overflow: 'hidden' },
  resIn: { height: 9, backgroundColor: PEACH },
  resPct: { width: 40, textAlign: 'right', fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  note: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: MUTED, marginTop: 6 },
  fr: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  frLine: { borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  av: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  frName: { flex: 1, fontFamily: F.bold, fontSize: 13, color: NAVY },
  frAct: { maxWidth: '50%', fontFamily: F.medium, fontSize: 12, color: MUTED },
  late: { fontFamily: F.bold, fontSize: 10.5, color: MUTED, backgroundColor: '#F2F4F8', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  hi: { backgroundColor: GREEN, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 10, alignItems: 'center', marginTop: 10, minHeight: 44, justifyContent: 'center' },
  hiText: { fontFamily: F.bold, fontSize: 13.5, color: '#FFFFFF', textAlign: 'center' },
  sent: { fontFamily: F.bold, fontSize: 12.5, color: GREEN, marginTop: 10, textAlign: 'center' },
  btn: { backgroundColor: PEACH, borderRadius: 13, paddingVertical: 12, alignItems: 'center', marginTop: 12, minHeight: 44, justifyContent: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  close: { fontFamily: F.bold, fontSize: 13.5, color: NAVY, textAlign: 'center', marginTop: 14 },
  ban: { backgroundColor: NAVY, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  banText: { flex: 1, fontFamily: F.bold, fontSize: 13.5, color: '#FFFFFF' },
  banSub: { fontFamily: F.bold, fontSize: 12.5, color: BOLT },
});
