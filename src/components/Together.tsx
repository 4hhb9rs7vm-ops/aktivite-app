// 1.6.9y: "Birlikte" oturumları: sonuç ekranı kartı, oturum açma, canlı oda, ana ekran şeridi.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { awardBadges } from '@/lib/badges';
import { openTabFromNotification } from '@/lib/ask';
import { requestSimilarSeg } from '@/lib/similar';
import { NotifNudge } from '@/components/NotifNudge';
import {
  CHEERS,
  clock,
  createSession,
  durLabel,
  finishSession,
  getMine,
  getRoom,
  joinSession,
  kindDef,
  kindName,
  leaveSession,
  listSessions,
  onOpenTogetherRoom,
  onTogetherChange,
  openTogetherRoom,
  sendCheer,
  whoLabel,
  type KindDef,
  type Mine,
  type RoomState,
  type SessionList,
} from '@/lib/together';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const PEACH_BG = '#FFE3CF';
const MUTED = '#6B6F7B';
const GREEN = '#1E8E5A';
const RED = '#E11D48';
const FACES = ['🙂', '😊', '😎', '😌', '🤓', '🙂', '😄', '🤗'];

function hhmmss(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${p(m)}:${p(ss)}`;
}

// ---------------- Sonuç ekranı kartı ----------------
export function TogetherCard({ kind, lang, style }: { kind: KindDef; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [data, setData] = useState<SessionList | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinedId, setJoinedId] = useState<number | null>(null); // 1.7.0g
  const shown = useRef(false);

  const load = useCallback(async () => {
    const d = await listSessions(kind.id);
    if (d) setData(d);
    if (d && !shown.current) {
      shown.current = true;
      track('together_shown', { kind: kind.id, n: d.items.length, live: d.items.filter((x) => x.live).length });
    }
  }, [kind.id]);
  useEffect(() => {
    load();
    const off = onTogetherChange(load);
    const t = setInterval(load, 60000);
    return () => {
      off();
      clearInterval(t);
    };
  }, [load]);

  async function join(id: number, live: boolean) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(id);
    setMsg(null);
    const r = await joinSession(id);
    setBusy(null);
    track('together_join', { kind: kind.id, live, ok: r === true });
    if (r === true) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setJoinedId(id);
      if (live) openTogetherRoom(id);
      else setMsg(tr ? '✓ Katıldın. Başlamadan 10 dk önce haber vereceğiz.' : "✓ You're in. We'll remind you 10 min before.");
      return;
    }
    setMsg(r === 'limit' ? (tr ? 'Aynı anda en fazla 3 oturuma katılabilirsin.' : 'You can join up to 3 sessions.') : r === 'over' ? (tr ? 'Bu oturum bitti.' : 'This session is over.') : tr ? 'Bağlantı yok, tekrar dene.' : 'No connection, try again.');
  }

  if (!data) return null;
  const items = data.items.slice(0, 4);
  return (
    <View style={[s.card, style]}>
      <Text style={s.kick}>{tr ? '👥 BİRLİKTE YAPALIM' : '👥 DO IT TOGETHER'}</Text>
      <Text style={s.title}>{tr ? `${kind.emoji} ${kind.tr} oturumları` : `${kind.emoji} ${kind.en} sessions`}</Text>
      <Text style={s.note}>
        {kind.id === 'phone'
          ? tr
            ? 'Herkes telefonu aynı anda bırakır. Uygulamadan çıkan oturumu bozar 😄'
            : 'Everyone puts the phone down together. Leaving the app breaks it 😄'
          : tr
            ? 'Herkes kendi yerinde, aynı anda. Konuşma yok, sadece motivasyon.'
            : 'Everyone in their own place, at the same time. Just motivation.'}
      </Text>
      {items.map((it, i) => (
        <View key={it.id} style={[s.row, i > 0 && s.rowLine]}>
          <View style={s.ic}>
            <Text style={{ fontSize: 19 }}>{kind.emoji}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.rowTitle} numberOfLines={1}>
              {it.live ? <Text style={s.live}>{tr ? ' CANLI ' : ' LIVE '}</Text> : null}
              {it.live ? ` ${durLabel(it.durMin, lang)}` : `${clock(it.startsAt)} · ${durLabel(it.durMin, lang)}`}
              {it.friendsOnly ? (tr ? ' · arkadaşlar' : ' · friends') : ''}
            </Text>
            <Text style={s.rowSub} numberOfLines={1}>
              {it.n
                ? tr
                  ? `${it.n} kişi${it.live ? ` · ${Math.max(1, Math.round((it.endsAt - Date.now()) / 60000))} dk kaldı` : ' katılıyor'}${it.friends ? ` · ${it.friends} arkadaşın` : ''}`
                  : `${it.n} joined${it.friends ? ` · ${it.friends} friends` : ''}`
                : tr
                  ? 'İlk katılan sen ol'
                  : 'Be the first to join'}
            </Text>
          </View>
          {it.joined ? (
            <Pressable onPress={() => openTogetherRoom(it.id)} style={[s.join, s.joinOn]} accessibilityRole="button">
              <Text style={[s.joinText, { color: GREEN }]}>{it.live ? (tr ? 'Odaya gir' : 'Open') : tr ? '✓ Varım' : "✓ I'm in"}</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => join(it.id, it.live)} disabled={busy !== null} style={({ pressed }) => [s.join, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              {busy === it.id ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={s.joinText}>{tr ? 'Katıl' : 'Join'}</Text>}
            </Pressable>
          )}
        </View>
      ))}
      {!items.length ? <Text style={[s.note, { marginTop: 8 }]}>{tr ? 'Şu an açık oturum yok. İlkini sen aç!' : 'No open sessions. Start the first one!'}</Text> : null}
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
      {joinedId ? (
        <NotifNudge
          id={`together:${joinedId}`}
          source="together"
          title={tr ? '🔔 Oturum başlamadan haber verelim mi?' : '🔔 Want a reminder before the session starts?'}
          okText={tr ? '✓ Tamam, başlamadan 10 dk önce haber vereceğiz.' : "✓ Done, we'll remind you 10 min before."}
          preview={tr ? `${kind.emoji} Birlikte ${kind.tr.toLocaleLowerCase('tr-TR')} birazdan başlıyor · 7 kişi katılıyor` : `${kind.emoji} ${kind.en} together starts soon`}
          lang={lang}
          style={{ marginTop: 10 }}
        />
      ) : null}
      <Pressable onPress={() => (Haptics.selectionAsync().catch(() => {}), setCreateOpen(true))} style={({ pressed }) => [s.ghostBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
        <Text style={s.ghostText}>{tr ? '＋ Kendi oturumunu aç' : '＋ Start your own session'}</Text>
      </Pressable>
      {data.today >= 3 ? <Text style={s.foot}>{tr ? `Bugün ${data.today} kişi ${kind.tr.toLocaleLowerCase('tr-TR')} oturumlarına katıldı` : `${data.today} people joined today`}</Text> : null}
      <CreateSheet visible={createOpen} kind={kind} lang={lang} onClose={() => setCreateOpen(false)} />
    </View>
  );
}

// ---------------- Oturum açma ----------------
function CreateSheet({ visible, kind, lang, onClose }: { visible: boolean; kind: KindDef; lang: Lang; onClose: () => void }) {
  const tr = (lang as string) === 'tr';
  const [when, setWhen] = useState<number>(0);
  const [dur, setDur] = useState<number>(kind.id === 'phone' ? 30 : kind.id === 'match' ? 120 : 60);
  const [friendsOnly, setFriendsOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (visible) setErr(null);
  }, [visible]);

  // saat seçenekleri: hemen, 15 dk sonra, sonraki tam saatler
  const now = Date.now();
  const ist = new Date(now + 3 * 3600 * 1000);
  const minsToNextHour = 60 - ist.getUTCMinutes();
  const opts: { label: string; inMin: number }[] = [
    { label: tr ? 'Hemen' : 'Now', inMin: 0 },
    { label: tr ? '15 dk sonra' : 'In 15 min', inMin: 15 },
  ];
  for (let i = 0; i < 4; i++) {
    const m = minsToNextHour + i * 60;
    if (m > 20 && m <= 720) opts.push({ label: clock(now + m * 60000), inMin: m });
  }
  const durs = kind.id === 'phone' ? [25, 30, 45, 60] : kind.id === 'match' ? [45, 60, 120] : [25, 60, 75, 120];

  async function create() {
    if (busy) return;
    setBusy(true);
    setErr(null);
    const r = await createSession(kind.id, when, dur, friendsOnly);
    setBusy(false);
    track('together_create', { kind: kind.id, in_min: when, dur, friends: friendsOnly, ok: typeof r === 'object' });
    if (typeof r === 'object') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onClose();
      if (when === 0) openTogetherRoom(r.id);
      return;
    }
    setErr(
      r === 'limit'
        ? tr
          ? 'Günde en fazla 2 oturum açabilirsin.'
          : 'You can start up to 2 sessions a day.'
        : r === 'need_moment'
          ? tr
            ? 'Oturum açmak için önce bir an seç.'
            : 'Pick a moment first.'
          : tr
            ? 'Bağlantı yok, tekrar dene.'
            : 'No connection, try again.'
    );
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,42,82,0.35)' }} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.grab} />
        <Text style={s.title}>{tr ? `${kind.emoji} ${kind.tr} oturumu` : `${kind.emoji} ${kind.en} session`}</Text>
        <Text style={s.note}>{tr ? 'Herkes görebilir; adın yalnızca arkadaşlarına görünür.' : 'Anyone can see it; your name shows only to friends.'}</Text>
        <Text style={s.step}>{tr ? 'NE ZAMAN' : 'WHEN'}</Text>
        <View style={s.chips}>
          {opts.map((o) => (
            <Chip key={o.inMin} text={o.label} on={when === o.inMin} onPress={() => setWhen(o.inMin)} />
          ))}
        </View>
        <Text style={s.step}>{tr ? 'NE KADAR' : 'HOW LONG'}</Text>
        <View style={s.chips}>
          {durs.map((d) => (
            <Chip key={d} text={durLabel(d, lang) + (d === 75 ? (tr ? ' (molalı)' : ' (breaks)') : '')} on={dur === d} onPress={() => setDur(d)} />
          ))}
        </View>
        <Text style={s.step}>{tr ? 'KİMLER' : 'WHO'}</Text>
        <View style={s.chips}>
          <Chip text={tr ? 'Herkes' : 'Everyone'} on={!friendsOnly} onPress={() => setFriendsOnly(false)} />
          <Chip text={tr ? 'Sadece arkadaşlarım' : 'Friends only'} on={friendsOnly} onPress={() => setFriendsOnly(true)} />
        </View>
        {err ? <Text style={s.msg}>{err}</Text> : null}
        <Pressable onPress={create} disabled={busy} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          {busy ? <ActivityIndicator color={NAVY} /> : <Text style={s.btnText}>{tr ? 'Oturumu aç' : 'Start session'}</Text>}
        </Pressable>
        <Text style={[s.foot, { marginBottom: 6 }]}>{tr ? 'Başlamadan 10 dk önce katılanlara bildirim gider. Günde en fazla 2 oturum.' : 'Joiners get a reminder 10 min before. Up to 2 a day.'}</Text>
      </View>
    </Modal>
  );
}

function Chip({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => (Haptics.selectionAsync().catch(() => {}), onPress())} style={[s.c, on && s.cOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.cText, on && s.cTextOn]}>{text}</Text>
    </Pressable>
  );
}

// ---------------- Ana ekran şeridi ----------------
export function TogetherBanner({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [mine, setMine] = useState<Mine>(null);
  const [, setTick] = useState(0);
  useEffect(() => {
    let on = true;
    const load = () => getMine().then((m) => on && setMine(m));
    load();
    const off = onTogetherChange(load);
    const t1 = setInterval(load, 60000);
    const t2 = setInterval(() => setTick((x) => x + 1), 1000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && load());
    return () => {
      on = false;
      off();
      clearInterval(t1);
      clearInterval(t2);
      sub.remove();
    };
  }, []);
  if (!mine) return null;
  const k = kindDef(mine.kind);
  if (!k) return null;
  const now = Date.now() + mine.skew;
  const live = now >= mine.startsAt && now < mine.endsAt;
  const over = now >= mine.endsAt;
  return (
    <Pressable onPress={() => openTogetherRoom(mine.id)} style={({ pressed }) => [s.ban, style, pressed && { opacity: 0.9 }]} accessibilityRole="button">
      <Text style={s.banText} numberOfLines={1}>
        {over
          ? tr
            ? `✅ ${k.emoji} Oturum bitti, sonucunu gör`
            : `✅ ${k.emoji} Session over, see result`
          : live
            ? tr
              ? `🔴 ${mine.n} kişiyle ${k.verbTr.replace('yoruz', 'yorsun').replace('bıraktık', 'bıraktın')}`
              : `🔴 ${k.emoji} ${k.verbEn} with ${mine.n}`
            : tr
              ? `${k.emoji} ${clock(mine.startsAt)} oturumun yaklaşıyor · ${mine.n} kişi`
              : `${k.emoji} Session at ${clock(mine.startsAt)} · ${mine.n} joined`}
      </Text>
      <Text style={s.banSub}>{live ? `${hhmmss(mine.endsAt - now)} ›` : '›'}</Text>
    </Pressable>
  );
}

// ---------------- Canlı oda (her yerden açılır) + 📵 koruması ----------------
export function TogetherRoomHost({ lang }: { lang: Lang }) {
  const tr = (lang as string) === 'tr';
  const [id, setId] = useState<number | null>(null);
  const [st, setSt] = useState<RoomState | null>(null);
  const [, setTick] = useState(0);
  const [cheerBusy, setCheerBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [result, setResult] = useState<{ count: number; doneN: number } | null>(null);
  const [finishErr, setFinishErr] = useState<string | null>(null);
  const finishing = useRef(false);

  useEffect(() => onOpenTogetherRoom((x) => (setResult(null), setFinishErr(null), setNote(null), setSt(null), setId(x))), []);

  const load = useCallback(async () => {
    if (!id) return;
    const r = await getRoom(id);
    if (r) setSt(r);
  }, [id]);
  useEffect(() => {
    if (!id) return;
    load();
    const t1 = setInterval(load, 10000);
    const t2 = setInterval(() => setTick((x) => x + 1), 1000);
    return () => {
      clearInterval(t1);
      clearInterval(t2);
    };
  }, [id, load]);

  // süre dolunca tamamla
  const now = Date.now() + (st?.skew ?? 0);
  const over = !!st && now >= st.endsAt - 30000;
  useEffect(() => {
    if (!st || !over || !st.joined || st.done || result || finishing.current) return;
    finishing.current = true;
    finishSession(st.id).then((r) => {
      finishing.current = false;
      if (r.ok) {
        setResult({ count: r.count, doneN: r.doneN });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        track('together_done', { kind: st.kind, count: r.count });
        if (r.count >= 5) awardBadges(['birlikte_guclu']).catch(() => {});
      } else {
        if (r.error === 'short') leaveSession(st.id).catch(() => {}); // şeritte asılı kalmasın
        setFinishErr(
          r.error === 'short'
            ? tr
              ? 'Oturuma geç katıldığın için bu sefer sayılmadı. Bir dahakine baştan katıl! 💪'
              : 'You joined too late to count this time.'
            : r.error === 'left'
              ? tr
                ? 'Oturumdan ayrıldığın için tamamlanmadı.'
                : 'You left the session.'
              : null
        );
      }
      load();
    });
  }, [over, st, result, load, tr]);

  // 📵 Telefonu bırakalım: canlı oturumdayken uygulamadan 20 sn'den uzun çıkılırsa oturum bozulur
  const bgAt = useRef<number | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (state) => {
      if (state === 'background') {
        bgAt.current = Date.now();
        return;
      }
      if (state !== 'active' || !bgAt.current) return;
      const away = Date.now() - bgAt.current;
      bgAt.current = null;
      if (away < 20000) return;
      const m = await getMine();
      if (!m || m.kind !== 'phone') return;
      const n = Date.now() + m.skew;
      if (n < m.startsAt || n >= m.endsAt) return;
      await leaveSession(m.id);
      track('together_phone_broken', { away_s: Math.round(away / 1000) });
      setResult(null);
      setFinishErr(tr ? '📵 Telefonu elinden bırakmadın 😄 Bu oturum bozuldu, bir dahakine!' : '📵 You picked up the phone 😄 Session broken.');
      setSt(null);
      setId(m.id);
    });
    return () => sub.remove();
  }, [tr]);

  async function cheer(c: string) {
    if (!st || cheerBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCheerBusy(true);
    const r = await sendCheer(st.id, c);
    setCheerBusy(false);
    if (r === 'slow') setNote(tr ? 'Biraz bekle, sonra tekrar gönder 🙂' : 'Wait a bit 🙂');
    else setNote(null);
    track('together_cheer', { kind: st.kind, c });
    load();
  }
  async function leave() {
    if (!st) return;
    await leaveSession(st.id);
    track('together_leave', { kind: st.kind, live: now >= st.startsAt });
    setId(null);
  }
  async function join() {
    if (!st) return;
    const r = await joinSession(st.id);
    if (r === true) load();
  }

  if (!id) return null;
  const k = st ? kindDef(st.kind) : null;
  const live = !!st && now >= st.startsAt && now < st.endsAt;
  const pct = st ? Math.min(1, Math.max(0, (now - st.startsAt) / (st.endsAt - st.startsAt))) : 0;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setId(null)} statusBarTranslucent>
      <View style={s.roomRoot}>
        <View style={s.room}>
          {!st || !k ? (
            finishErr ? (
              <>
                <Text style={[s.title, { textAlign: 'center' }]}>{finishErr}</Text>
                <Pressable onPress={() => setId(null)} style={s.btn} accessibilityRole="button">
                  <Text style={s.btnText}>{tr ? 'Tamam' : 'OK'}</Text>
                </Pressable>
              </>
            ) : (
              <ActivityIndicator color={NAVY} style={{ marginVertical: 40 }} />
            )
          ) : (
            <ScrollView contentContainerStyle={{ paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
              <View style={s.top}>
                <Text style={{ fontSize: 30, textAlign: 'center' }}>{k.emoji}</Text>
                <Text style={s.topTitle}>{tr ? `Birlikte ${k.verbTr}` : `${k.en} together`}</Text>
                <Text style={s.timer}>{live ? hhmmss(st.endsAt - now) : now < st.startsAt ? clock(st.startsAt) : '✓'}</Text>
                <Text style={s.topSub}>
                  {live
                    ? tr
                      ? `${st.n} kişi · ${durLabel(st.durMin, lang)} oturum`
                      : `${st.n} people · ${durLabel(st.durMin, lang)}`
                    : now < st.startsAt
                      ? tr
                        ? `${hhmmss(st.startsAt - now)} sonra başlıyor · ${st.n} kişi katılıyor`
                        : `Starts in ${hhmmss(st.startsAt - now)} · ${st.n} joined`
                      : tr
                        ? 'Oturum bitti'
                        : 'Session over'}
                </Text>
                <View style={s.bar}>
                  <View style={[s.barIn, { width: `${Math.round(pct * 100)}%` }]} />
                </View>
              </View>

              {result || (over && st.done) ? (
                <View style={s.done}>
                  <Text style={{ fontSize: 38, textAlign: 'center' }}>✅</Text>
                  <Text style={[s.title, { textAlign: 'center' }]}>
                    {tr ? `${result?.doneN ?? st.doneN} kişiyle ${durLabel(st.durMin, lang)} tamamladınız!` : `Completed ${durLabel(st.durMin, lang)} with ${result?.doneN ?? st.doneN}!`}
                  </Text>
                  {st.today >= 2 ? <Text style={[s.note, { textAlign: 'center' }]}>{tr ? `Bugün ${st.today} kişi birlikte ${k.tr.toLocaleLowerCase('tr-TR')} oturumuna katıldı ${k.emoji}` : `${st.today} people joined today`}</Text> : null}
                  <View style={s.rewRow}>
                    <Text style={s.rew}>+15 {tr ? 'puan' : 'points'}</Text>
                    {result && result.count >= 5 ? <Text style={s.rew}>🏅 {tr ? 'Birlikte Güçlü' : 'Stronger Together'}</Text> : null}
                    {result && result.count < 5 ? <Text style={s.rew}>{tr ? `🏅 Rozete ${5 - result.count} oturum` : `🏅 ${5 - result.count} to badge`}</Text> : null}
                  </View>
                  <View style={s.sim}>
                    <Text style={s.simTitle}>{tr ? '👥 Senin gibi anlar seçen kişiler' : '👥 People like you'}</Text>
                    <Text style={s.note}>{tr ? 'İkiniz de kabul ederseniz arkadaş olursunuz; ad o zaman görünür.' : 'Become friends when you both accept.'}</Text>
                    <Pressable
                      onPress={() => {
                        track('together_to_similar', { kind: st.kind });
                        setId(null);
                        requestSimilarSeg();
                        openTabFromNotification('friends');
                      }}
                      style={s.btn}
                      accessibilityRole="button"
                    >
                      <Text style={s.btnText}>{tr ? 'Sana benzeyenleri gör' : 'See people like you'}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  <View style={s.ppl}>
                    {st.members.slice(0, 16).map((m, i) => (
                      <View key={i} style={s.p}>
                        <View style={[s.av, (m.who.me || m.who.name) && { backgroundColor: '#DBEAFE' }]}>
                          <Text style={{ fontSize: 19 }}>{m.done ? '✅' : FACES[i % FACES.length]}</Text>
                          {m.brk ? <Text style={s.brk}>☕</Text> : null}
                        </View>
                        <Text style={[s.pName, !(m.who.me || m.who.name) && s.pAnon]} numberOfLines={2}>
                          {whoLabel(m.who, lang)}
                        </Text>
                      </View>
                    ))}
                    {st.n > 16 ? (
                      <View style={s.p}>
                        <View style={s.av}>
                          <Text style={{ fontSize: 13, fontFamily: F.bold, color: NAVY }}>+{st.n - 16}</Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                  {st.cheers.length ? (
                    <View style={s.feed}>
                      {st.cheers.slice(0, 5).map((c, i) => {
                        const cd = CHEERS[c.c];
                        return (
                          <Text key={i} style={s.feedLine} numberOfLines={1}>
                            {`${cd?.emoji ?? '✨'} ${whoLabel(c.who, lang)}: ${cd ? (tr ? cd.tr : cd.en) : ''}`}
                          </Text>
                        );
                      })}
                    </View>
                  ) : null}
                  {finishErr ? <Text style={s.msg}>{finishErr}</Text> : null}
                  {st.joined ? (
                    live ? (
                      <View style={s.cheerRow}>
                        {k.cheers.map((c) => (
                          <Pressable key={c} onPress={() => cheer(c)} disabled={cheerBusy} style={({ pressed }) => [s.cheer, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                            <Text style={s.cheerText}>{`${CHEERS[c]?.emoji ?? ''} ${tr ? CHEERS[c]?.tr ?? '' : CHEERS[c]?.en ?? ''}`}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null
                  ) : !over ? (
                    <Pressable onPress={join} style={s.btn} accessibilityRole="button">
                      <Text style={s.btnText}>{tr ? 'Katıl' : 'Join'}</Text>
                    </Pressable>
                  ) : null}
                  {note ? <Text style={[s.foot, { marginTop: 6 }]}>{note}</Text> : null}
                  {k.id === 'phone' && live && st.joined ? (
                    <Text style={[s.foot, { marginTop: 8 }]}>{tr ? '📵 Şimdi telefonu bırak. Uygulamadan çıkarsan oturum bozulur, ekran açık kalabilir.' : '📵 Put the phone down. Leaving the app breaks the session.'}</Text>
                  ) : null}
                </>
              )}
              <View style={s.roomFoot}>
                {st.joined && !over && !st.done ? (
                  <Pressable onPress={leave} hitSlop={10} accessibilityRole="button">
                    <Text style={s.leave}>{tr ? 'Oturumdan ayrıl' : 'Leave session'}</Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                <Pressable onPress={() => setId(null)} hitSlop={10} accessibilityRole="button">
                  <Text style={s.close}>{tr ? 'Kapat' : 'Close'}</Text>
                </Pressable>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}


const s = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: '#E6E8EF', padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8, color: '#B5651D' },
  title: { fontFamily: F.bold, fontSize: 16, lineHeight: 22, color: NAVY, marginTop: 3 },
  note: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: MUTED, marginTop: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  ic: { width: 40, height: 40, borderRadius: 12, backgroundColor: PEACH_BG, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  rowSub: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 1 },
  live: { fontFamily: F.bold, fontSize: 10.5, color: '#FFFFFF', backgroundColor: RED, overflow: 'hidden', borderRadius: 5 },
  join: { backgroundColor: PEACH, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8, minWidth: 64, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  joinOn: { backgroundColor: '#ECFDF3' },
  joinText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  ghostBtn: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#DADDE6', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  ghostText: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  msg: { fontFamily: F.bold, fontSize: 12.5, lineHeight: 17, color: '#B5651D', marginTop: 8 },
  foot: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, marginTop: 8, textAlign: 'center' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 28 },
  grab: { width: 40, height: 4, borderRadius: 4, backgroundColor: '#D9DCE4', alignSelf: 'center', marginBottom: 10 },
  step: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#B5651D', marginTop: 14, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  c: { backgroundColor: '#F2F4F8', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1.5, borderColor: 'transparent' },
  cOn: { backgroundColor: PEACH_BG, borderColor: PEACH },
  cText: { fontFamily: F.medium, fontSize: 13, color: '#1F2433' },
  cTextOn: { fontFamily: F.bold, color: NAVY },
  btn: { backgroundColor: PEACH, borderRadius: 13, paddingVertical: 12, alignItems: 'center', marginTop: 12, minHeight: 44, justifyContent: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  ban: { backgroundColor: NAVY, borderRadius: 14, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  banText: { flex: 1, fontFamily: F.bold, fontSize: 13.5, color: '#FFFFFF' },
  banSub: { fontFamily: F.bold, fontSize: 12.5, color: PEACH },
  roomRoot: { flex: 1, backgroundColor: 'rgba(15,42,82,0.88)', justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 50 },
  room: { backgroundColor: '#F5F6FA', borderRadius: 24, padding: 14, maxHeight: '100%' },
  top: { backgroundColor: NAVY, borderRadius: 20, padding: 14 },
  topTitle: { fontFamily: F.bold, fontSize: 16, color: '#FFFFFF', textAlign: 'center', marginTop: 2 },
  timer: { fontFamily: F.bold, fontSize: 32, color: '#FFFFFF', textAlign: 'center', marginTop: 4, letterSpacing: 1 },
  topSub: { fontFamily: F.medium, fontSize: 12, color: '#C9D3E6', textAlign: 'center', marginTop: 2 },
  bar: { height: 6, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)', marginTop: 10, overflow: 'hidden' },
  barIn: { height: 6, backgroundColor: PEACH },
  ppl: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, rowGap: 10 },
  p: { width: '25%', alignItems: 'center' },
  av: { width: 44, height: 44, borderRadius: 22, backgroundColor: PEACH_BG, alignItems: 'center', justifyContent: 'center' },
  brk: { position: 'absolute', right: -4, bottom: -4, fontSize: 13 },
  pName: { fontFamily: F.bold, fontSize: 11, color: NAVY, marginTop: 4, textAlign: 'center', paddingHorizontal: 2 },
  pAnon: { fontFamily: F.medium, color: MUTED, fontSize: 10.5 },
  feed: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, marginTop: 12, gap: 3 },
  feedLine: { fontFamily: F.medium, fontSize: 12.5, color: '#374151' },
  cheerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  cheer: { flexGrow: 1, flexBasis: '22%', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E6E8EF', borderRadius: 12, paddingVertical: 9, alignItems: 'center' },
  cheerText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  roomFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingHorizontal: 4 },
  leave: { fontFamily: F.medium, fontSize: 12.5, color: MUTED },
  close: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  done: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, marginTop: 12, borderWidth: 2, borderColor: PEACH },
  rewRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 10 },
  rew: { fontFamily: F.bold, fontSize: 12, color: GREEN, backgroundColor: '#ECFDF3', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, overflow: 'hidden' },
  sim: { backgroundColor: '#FFF8F2', borderWidth: 1.5, borderColor: PEACH, borderRadius: 14, padding: 10, marginTop: 12 },
  simTitle: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
});
