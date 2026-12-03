// 1.6.5r: Anda rakip bul. An seçen, son 1 saatte aynı oyunu arayan biriyle isimsiz oynar (önce aynı an).
// Rakip sadece anıyla görünür ("Rakip · Ders çalışırken"), sohbet yok. Günde 3 rastgele oyun.
// Oyun bitince ikisi de "Rövanş + arkadaş ol" derse arkadaş olunur (profil + an şart; eksikse o adım açılır).
// Bağlamlı bildirim soruları: rakip aranırken ve hamleden sonra (NotifNudge, source 'game').
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { loadLang, type Lang } from '@/lib/i18n';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openTabFromNotification } from '@/lib/ask';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { track } from '@/lib/analytics';
import { momentLabel } from '@/lib/inbox';
import {
  GAME_COLORS,
  GAME_META,
  getRandomState,
  onOpenRandomGames,
  openRandomGames,
  blockRandom,
  gameReact,
  GAME_EMOJIS,
  randomBot,
  randomCancel,
  randomFind,
  randomRematch,
  type GameKind,
  type RandomError,
  type RandomGame,
  type RandomState,
} from '@/lib/games';
import { GameCard } from '@/components/GameCard';
import { NotifNudge } from '@/components/NotifNudge';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#7A7F94';
const PURPLE = '#7C3AED';
const KINDS: GameKind[] = ['rps', 'xox', 'num'];

function errText(e: RandomError, tr: boolean): string {
  switch (e) {
    case 'no_moment':
      return tr ? '⚡ Rakip bulmak için önce bugün bir an seç.' : '⚡ Pick a moment today to find an opponent.';
    case 'daily':
      return tr ? 'Bugünkü 3 rastgele oyununu oynadın. Yarın yine! Arkadaşlarınla oynamaya devam edebilirsin.' : "You've played today's 3 random games. Play with friends instead!";
    case 'profile':
      return tr ? 'Arkadaş olmak için önce profilini oluştur.' : 'Create your profile first to become friends.';
    case 'limit':
      return tr ? 'Arkadaş listesi dolu (50).' : 'Friend list is full (50).';
    case 'gone':
      return tr ? 'Bu oyun artık yok.' : 'This game is gone.';
    default:
      return tr ? 'Bağlantı yok, tekrar dene.' : 'No connection, try again.';
  }
}

// ---- Sonuç ekranındaki kart: "🎮 Anda rakip bul" ----
export function RandomFindCard({ lang, style, compact }: { lang: Lang; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  const tr = (lang as string) === 'tr';
  const [st, setSt] = useState<RandomState | null>(null);
  useEffect(() => {
    let alive = true;
    getRandomState().then((s) => alive && setSt(s));
    return () => {
      alive = false;
    };
  }, []);
  if (!st) return null;
  const active = st.games.filter((g) => g.status === 'active').length;
  if (!st.meMoment && !active && !st.queued) return null; // 1.6.5t: bugün an seçmeyene gösterme (önce an)
  const waitTot = KINDS.reduce((a, k) => a + (st.waiting[k] ?? 0), 0);
  // 1.6.5w: tek satırlık sade görünüm (sonuç ekranının altı)
  if (compact) {
    const going = active > 0 || !!st.queued;
    return (
      <View style={[s.mini, style]}>
        <View style={{ flex: 1 }}>
          <Text style={s.miniTitle} numberOfLines={1}>
            {tr ? '🎮 Anda rakip bul' : '🎮 Find an opponent'}
          </Text>
          <Text style={s.miniSub} numberOfLines={1}>
            {going
              ? tr
                ? 'Oyunun devam ediyor'
                : 'Your game is on'
              : waitTot > 0
                ? tr
                  ? `⚡ ${waitTot} kişi bekliyor`
                  : `⚡ ${waitTot} waiting`
                : tr
                  ? `İsimsiz oyun · ${st.left} hak`
                  : `Anonymous · ${st.left} left`}
          </Text>
        </View>
        {going ? (
          <Pressable onPress={() => openRandomGames(null)} style={({ pressed }) => [s.miniGo, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={s.miniGoText}>{tr ? 'Dön ›' : 'Open ›'}</Text>
          </Pressable>
        ) : (
          KINDS.map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                track('rgame_open', { kind: k, from: 'result' });
                openRandomGames(k);
              }}
              style={({ pressed }) => [s.miniKind, { backgroundColor: GAME_COLORS[k] }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={tr ? GAME_META[k].tr : GAME_META[k].en}
            >
              <Text style={{ fontSize: 15 }}>{GAME_META[k].emoji}</Text>
              {st.waiting[k] ? <View style={s.miniDot} /> : null}
            </Pressable>
          ))
        )}
      </View>
    );
  }
  if (st.left <= 0 && !active && !st.queued) return null;
  return (
    <View style={[s.find, style]}>
      <Text style={s.findTitle}>{tr ? '🎮 Anda rakip bul' : '🎮 Find an opponent now'}</Text>
      {!active && !st.queued && waitTot > 0 ? (
        <Text style={s.hot}>{tr ? `⚡ Şu an ${waitTot} kişi rakip arıyor, hemen eşleş!` : `⚡ ${waitTot} waiting for an opponent now!`}</Text>
      ) : null}
      <Text style={s.findSub}>
        {active || st.queued
          ? tr
            ? 'Rastgele oyunun devam ediyor.'
            : 'Your random game is on.'
          : tr
            ? 'Şu an an seçmiş biriyle oyna. İsim yok, sadece oyun.'
            : 'Play someone who picked a moment now. No names, just the game.'}
      </Text>
      {active || st.queued ? (
        <Pressable onPress={() => openRandomGames(null)} style={({ pressed }) => [s.findGo, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={s.findGoText}>{tr ? 'Oyuna dön ›' : 'Back to game ›'}</Text>
        </Pressable>
      ) : (
        <>
          <View style={s.kinds}>
            {KINDS.map((k) => (
              <Pressable
                key={k}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  track('rgame_open', { kind: k, from: 'result' });
                  openRandomGames(k);
                }}
                style={({ pressed }) => [s.kindBtn, { backgroundColor: GAME_COLORS[k] }, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={s.kindEmoji}>{GAME_META[k].emoji}</Text>
                <Text style={s.kindName} numberOfLines={2}>
                  {tr ? GAME_META[k].tr : GAME_META[k].en}
                </Text>
                {st.waiting[k] ? <WaitBadge n={st.waiting[k]!} tr={tr} /> : null}
              </Pressable>
            ))}
          </View>
          <Text style={s.left}>{tr ? `Bugün ${st.left} hakkın var` : `${st.left} left today`}</Text>
        </>
      )}
    </View>
  );
}

// ---- 1.6.5u: An seçince 2 sn sonra üstten kayan bilgi kartı ----
// Biri bekliyorsa: "Biri XOX için rakip bekliyor! Oyna ›" (tek dokunuşla eşleşir).
// Kimse beklemiyorsa: "Anda rakip bul" + 3 oyun (arama başlar, biri gelince bildirim).
// Hakkı bitmişse, oyunu/araması sürüyorsa çıkmaz. ✕ ile kapanır, 15 sn sonra kendiliğinden gider.
const toastShown = new Set<string>(); // her an seçiminde bir kez (ekrana geri dönünce tekrar çıkmaz)
export const OPEN_TOAST_KEY = `open:${Date.now()}`; // 1.6.6n: uygulama açılışı başına bir kez
let lastToastAt = 0; // 1.6.6n: iki teklif üst üste çıkmasın (10 dk)
// 1.6.6n: needWaiting: yalnızca biri rakip bekliyorsa göster (uygulama açılışında). delay: gösterme gecikmesi.
export function RandomToast({ lang, onceKey, needWaiting = false, delay = 7000 }: { lang: Lang; onceKey: string; needWaiting?: boolean; delay?: number }) {
  const tr = (lang as string) === 'tr';
  const insets = useSafeAreaInsets(); // 1.6.5x: saat/pil şeridinin altında dursun
  const [st, setSt] = useState<RandomState | null>(null);
  const [show, setShow] = useState(false);
  const y = useRef(new Animated.Value(-260)).current;
  useEffect(() => {
    let alive = true;
    if (toastShown.has(onceKey)) return;
    const t = setTimeout(async () => {
      const r = await getRandomState();
      if (!alive || !r) return;
      const busy = !!r.queued || r.games.some((g) => g.status === 'active');
      const waitingN = KINDS.reduce((a, k) => a + (r.waiting[k] ?? 0), 0);
      if (r.left <= 0 || busy) return;
      if (!r.meMoment || (needWaiting && waitingN === 0)) return;
      if (Date.now() - lastToastAt < 10 * 60 * 1000) return;
      lastToastAt = Date.now();
      toastShown.add(onceKey);
      setSt(r);
      setShow(true);
      track('rgame_toast', { waiting: waitingN, mode: needWaiting ? 'open' : 'pick' });
      Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 8 }).start();
    }, delay); // 1.6.6n: an seçince 2 sn → 7 sn (önce oranını görsün)
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [y, onceKey, needWaiting, delay]);
  useEffect(() => {
    if (!show) return;
    const t = setTimeout(() => hide(), 15000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show]);
  function hide() {
    Animated.timing(y, { toValue: -260, duration: 220, useNativeDriver: true }).start(() => setShow(false));
  }
  if (!show || !st) return null;
  // en çok bekleyen oyun
  const hotKind = KINDS.reduce<GameKind | null>((best, k) => ((st.waiting[k] ?? 0) > (best ? st.waiting[best] ?? 0 : 0) ? k : best), null);
  const pick = (k: GameKind) => {
    Haptics.selectionAsync().catch(() => {});
    track('rgame_open', { kind: k, from: 'toast', hot: hotKind === k });
    hide();
    openRandomGames(k);
  };
  return (
    <Animated.View style={[s.toast, { top: insets.top + 8, transform: [{ translateY: y }] }]} pointerEvents="box-none">
      <View style={s.toastRow}>
        <Text style={s.toastTitle} numberOfLines={2}>
          {hotKind
            ? tr
              ? `⚡ Biri ${GAME_META[hotKind].tr} için rakip bekliyor!`
              : `⚡ Someone is waiting for a ${GAME_META[hotKind].en} opponent!`
            : tr
              ? '🎮 Anda rakip bul'
              : '🎮 Find an opponent now'}
        </Text>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
          <Ionicons name="close" size={20} color="#ffffff" />
        </Pressable>
      </View>
      {hotKind ? (
        <Pressable onPress={() => pick(hotKind)} style={({ pressed }) => [s.findGo, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={s.findGoText}>{tr ? `${GAME_META[hotKind].emoji} Oyna ›` : `${GAME_META[hotKind].emoji} Play ›`}</Text>
        </Pressable>
      ) : (
        <>
          <Text style={s.findSub}>{tr ? 'Şu an an seçmiş biriyle oyna. İsim yok, sadece oyun.' : 'Play someone in a moment now. No names.'}</Text>
          <View style={s.kinds}>
            {KINDS.map((k) => (
              <Pressable
                key={k}
                onPress={() => pick(k)}
                style={({ pressed }) => [s.kindBtnSm, { backgroundColor: GAME_COLORS[k] }, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={s.kindEmoji}>{GAME_META[k].emoji}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Animated.View>
  );
}

// ---- Rastgele oyun ekranı ----
export function RandomGameSheet({
  visible,
  lang,
  startKind,
  topInset,
  bottomInset,
  onClose,
  onGoNow,
  onOpenFriend,
}: {
  visible: boolean;
  lang: Lang;
  startKind: GameKind | null; // açılırken aranacak oyun (null: sadece durumu göster)
  topInset: number;
  bottomInset: number;
  onClose: () => void;
  onGoNow: () => void; // an seçmeye git
  onOpenFriend: (friendId: string, name: string) => void; // arkadaş olunca sohbet
}) {
  const tr = (lang as string) === 'tr';
  const [st, setSt] = useState<RandomState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<RandomError | null>(null);
  const [profileFor, setProfileFor] = useState<number | null>(null);
  const [moved, setMoved] = useState(false);
  const [nowTs, setNowTs] = useState(Date.now());
  const [rxMuted, setRxMuted] = useState(false); // 1.6.6g: rakibin emoji tepkilerini sustur (bu açılış)
  const alive = useRef(true);

  const load = useCallback(async () => {
    const r = await getRandomState();
    if (alive.current && r) setSt(r);
  }, []);

  const find = useCallback(
    async (k: GameKind) => {
      setErr(null);
      setBusy(`find:${k}`);
      const r = await randomFind(k);
      if (!alive.current) return;
      setBusy(null);
      track('rgame_find', { kind: k, ok: r.ok, matched: r.ok ? !r.waiting : false, error: r.ok ? null : r.error });
      if (!r.ok) setErr(r.error);
      load();
    },
    [load]
  );

  useEffect(() => {
    alive.current = true;
    if (!visible) return;
    setErr(null);
    setMoved(false);
    setSt(null);
    if (startKind) find(startKind);
    else load();
    return () => {
      alive.current = false;
    };
  }, [visible, startKind, find, load]);

  // Canlı: oyun ya da arama varken 4 sn, yoksa durur
  const live = !!st && (!!st.queued || st.games.some((g) => g.status === 'active' || (g.status === 'done' && g.remMe && !g.friends)));
  const botLive = !!st && st.games.some((g) => g.bot && g.status === 'active');
  useEffect(() => {
    if (!visible || !live) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') load();
    }, botLive ? 2000 : 4000);
    return () => clearInterval(t);
  }, [visible, live, botLive, load]);
  // 1.6.6c: arama süresi (60 sn sonra bot teklifi)
  useEffect(() => {
    if (!visible || !st?.queued) return;
    setNowTs(Date.now());
    const t = setInterval(() => setNowTs(Date.now()), 5000);
    return () => clearInterval(t);
  }, [visible, st?.queued]);

  // 1.6.6c: Şu An Bot'u ile oyna
  async function playBot(k: GameKind, src: string) {
    setErr(null);
    setBusy(`bot:${k}`);
    const r = await randomBot(k);
    if (!alive.current) return;
    setBusy(null);
    track('rgame_bot', { kind: k, ok: r.ok, src, error: r.ok ? null : r.error });
    if (!r.ok) setErr(r.error);
    setMoved(false);
    load();
  }

  // 1.6.6e: rakibi engelle / şikayet et (bir daha eşleşmezsiniz, oyun kapanır)
  function askBlock(g: RandomGame) {
    const go = async (reason: 'harassment' | null) => {
      const ok = await blockRandom(g.id, reason);
      track('rgame_block', { report: !!reason, ok });
      if (ok) Alert.alert(tr ? 'Engellendi' : 'Blocked', tr ? 'Bu kişiyle bir daha eşleşmeyeceksin.' + (reason ? ' Şikayetin 24 saat içinde incelenecek.' : '') : "You won't be matched again." + (reason ? " We'll review your report within 24 hours." : ''));
      load();
    };
    Alert.alert(tr ? 'Bu rakip rahatsız mı etti?' : 'Did this opponent bother you?', tr ? 'Engellersen bir daha seninle eşleşmez. Karşı tarafa bildirim gitmez.' : "If you block them, you won't be matched again. They won't be told.", [
      { text: tr ? 'Vazgeç' : 'Cancel', style: 'cancel' },
      { text: tr ? 'Engelle' : 'Block', style: 'destructive', onPress: () => go(null) },
      { text: tr ? 'Şikayet et ve engelle' : 'Report and block', style: 'destructive', onPress: () => go('harassment') },
    ]);
  }

  async function rematch(g: RandomGame, yes: boolean) {
    setErr(null);
    setBusy(`rem:${g.id}`);
    const r = await randomRematch(g.id, yes);
    if (!alive.current) return;
    setBusy(null);
    track('rgame_rematch', { yes, ok: r.ok, friends: r.ok ? r.friends : false, error: r.ok ? null : r.error });
    if (!r.ok) {
      if (r.error === 'profile') {
        setProfileFor(g.id);
        return;
      }
      if (r.error === 'no_moment') {
        onClose();
        setTimeout(onGoNow, 350);
        return;
      }
      setErr(r.error);
    } else if (r.friends) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    load();
  }

  const games = st?.games ?? [];
  const activeGame = games.find((g) => g.status === 'active') ?? null;
  const waitedSec = st?.queuedSince ? Math.max(0, Math.round((nowTs - st.queuedSince) / 1000)) : 0;
  const showBotOffer = !!st?.queued && !activeGame && waitedSec >= 20; // 1.6.6n: 60 sn → 20 sn
  const oppLine = (g: RandomGame) =>
    g.bot ? (tr ? "🤖 Şu An Bot'u" : '🤖 Şu An Bot') : g.friends && g.friendName ? g.friendName : g.oppAct ? `${tr ? 'Rakip' : 'Opponent'} · ${momentLabel(g.oppAct, lang)}` : tr ? 'Rakip' : 'Opponent';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[s.root, { paddingTop: topInset }]}>
        <View style={s.head}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
            <Ionicons name="chevron-back" size={26} color={NAVY} />
          </Pressable>
          <Text style={s.title}>{tr ? '🎲 Rastgele oyun' : '🎲 Random game'}</Text>
          {st ? <Text style={s.headLeft}>{tr ? `${st.left} hak` : `${st.left} left`}</Text> : null}
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 + bottomInset, gap: 12 }} keyboardShouldPersistTaps="handled">
          {!st ? <ActivityIndicator color={PURPLE} style={{ marginTop: 40 }} /> : null}

          {err ? (
            <View style={s.warnBox}>
              <Text style={s.warn}>{errText(err, tr)}</Text>
              {err === 'no_moment' ? (
                <Pressable
                  onPress={() => {
                    onClose();
                    setTimeout(onGoNow, 350);
                  }}
                  style={({ pressed }) => [s.btn, { marginTop: 10 }, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={s.btnText}>{tr ? 'An seç ›' : 'Pick a moment ›'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Rakip aranıyor */}
          {st?.queued && !activeGame ? (
            <View style={s.card}>
              <ActivityIndicator color={PURPLE} size="large" style={{ marginVertical: 8 }} />
              <Text style={[s.cardTitle, { textAlign: 'center' }]}>
                {GAME_META[st.queued].emoji} {tr ? `${GAME_META[st.queued].tr} için rakip aranıyor…` : `Looking for a ${GAME_META[st.queued].en} opponent…`}
              </Text>
              <Text style={[s.sub, { textAlign: 'center' }]}>
                {tr ? 'Ekranda beklemene gerek yok. Biri gelince eşleştirip haber vereceğiz.' : "No need to wait here. We'll match you and let you know."}
              </Text>
              {showBotOffer ? (
                <View style={s.botBox}>
                  <Text style={s.botTitle}>{tr ? 'Rakip bulmak biraz sürebilir ⏳' : 'Finding an opponent may take a bit ⏳'}</Text>
                  <Text style={s.botSub}>
                    {tr
                      ? "Beklerken Şu An Bot'u ile oyna. Gerçek rakip aramaya devam ediyoruz, biri gelince haber veririz."
                      : 'Play Şu An Bot while you wait. We keep looking for a real opponent.'}
                  </Text>
                  <Pressable
                    onPress={() => playBot(st!.queued!, 'wait')}
                    disabled={busy !== null}
                    style={({ pressed }) => [s.botBtn, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    {busy?.startsWith('bot:') ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? "🤖 Şu An Bot'u ile Oyna" : '🤖 Play Şu An Bot'}</Text>}
                  </Pressable>
                </View>
              ) : null}
              <Pressable
                onPress={async () => {
                  await randomCancel();
                  track('rgame_cancel', {});
                  load();
                }}
                hitSlop={8}
                style={{ alignSelf: 'center', marginTop: 10 }}
                accessibilityRole="button"
              >
                <Text style={s.link}>{tr ? 'Aramayı bırak' : 'Stop searching'}</Text>
              </Pressable>
            </View>
          ) : null}
          {st?.queued && !activeGame ? (
            <NotifNudge
              id="rgame:search"
              source="game"
              title={tr ? '🔔 Rakip bulununca haber verelim mi?' : '🔔 Want us to tell you when we find an opponent?'}
              okText={tr ? '✓ Tamam, rakip bulununca haber vereceğiz.' : "✓ Done, we'll let you know."}
              preview={tr ? '🎮 Rakip bulundu! XOX başladı, sıra sende.' : '🎮 Opponent found! Tic-Tac-Toe started, your turn.'}
              lang={lang}
            />
          ) : null}

          {st?.queued && activeGame?.bot ? (
            <Text style={s.botSearching}>{tr ? '🔎 Gerçek rakip aranmaya devam ediyor…' : '🔎 Still looking for a real opponent…'}</Text>
          ) : null}

          {/* Oyunlar */}
          {games.map((g) => (
            <View key={g.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={s.opp}>{oppLine(g)}</Text>
                {!g.bot && !g.friends ? (
                  <Pressable onPress={() => askBlock(g)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Şikayet et ya da engelle' : 'Report or block'}>
                    <Text style={s.flag}>{tr ? '⚑ Şikayet / engelle' : '⚑ Report / block'}</Text>
                  </Pressable>
                ) : null}
              </View>
              <GameCard
                game={g}
                friendId=""
                name={g.bot ? "Şu An Bot'u" : g.friends && g.friendName ? g.friendName : tr ? 'Rakip' : 'Opponent'}
                lang={lang}
                random
                onChanged={() => {
                  setMoved(true);
                  load();
                }}
              />
              {!g.bot && !g.friends && (g.status === 'active' || g.status === 'done') ? (
                <EmojiBar
                  g={g}
                  tr={tr}
                  muted={rxMuted}
                  onMute={() => setRxMuted((m) => !m)}
                  onSent={() => load()}
                />
              ) : null}
              {g.status === 'active' && !g.myTurn && moved && !g.bot ? (
                <NotifNudge
                  id="rgame:turn"
                  source="game"
                  title={tr ? '🔔 Sıra sana gelince haber verelim mi?' : '🔔 Want us to tell you when it’s your turn?'}
                  okText={tr ? '✓ Tamam, sıra sana gelince haber vereceğiz.' : "✓ Done, we'll let you know."}
                  lang={lang}
                />
              ) : null}
              {g.status === 'done' && g.bot ? (
                <View style={s.card}>
                  <Text style={s.cardTitle}>
                    {g.winner === 'me' ? (tr ? '🏆 Bot’u yendin!' : '🏆 You beat the bot!') : g.winner === 'them' ? (tr ? '🤖 Bu sefer bot kazandı' : '🤖 The bot won this time') : tr ? '🤝 Berabere' : '🤝 Draw'}
                  </Text>
                  <Pressable
                    onPress={() => playBot(g.kind, 'again')}
                    disabled={busy !== null}
                    style={({ pressed }) => [s.botBtn, { marginTop: 10 }, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    {busy === `bot:${g.kind}` ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? '🤖 Bot’la tekrar oyna' : '🤖 Play the bot again'}</Text>}
                  </Pressable>
                  {!st?.queued && (st?.left ?? 0) > 0 ? (
                    <Pressable onPress={() => find(g.kind)} disabled={busy !== null} style={({ pressed }) => [s.btnGhost, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                      <Text style={s.btnGhostText}>{tr ? '🎮 Gerçek rakip ara' : '🎮 Find a real opponent'}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : g.status === 'done' ? (
                <View style={s.card}>
                  {g.friends ? (
                    <>
                      <Text style={s.cardTitle}>{tr ? `🎉 Arkadaş oldunuz: ${g.friendName ?? ''}` : `🎉 You're friends now: ${g.friendName ?? ''}`}</Text>
                      <Text style={s.sub}>{tr ? 'Rövanşı sohbetten başlat.' : 'Start the rematch from the chat.'}</Text>
                      {g.friendId ? (
                        <Pressable
                          onPress={() => {
                            onClose();
                            const id = g.friendId!;
                            const nm = g.friendName ?? '';
                            setTimeout(() => onOpenFriend(id, nm), 350);
                          }}
                          style={({ pressed }) => [s.btn, { marginTop: 10 }, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          <Text style={s.btnText}>{tr ? '💬 Sohbeti aç · 🔁 Rövanş' : '💬 Open chat · 🔁 Rematch'}</Text>
                        </Pressable>
                      ) : null}
                    </>
                  ) : g.remMe === true ? (
                    <>
                      <Text style={s.cardTitle}>{tr ? '🔁 Rövanş isteğin gitti' : '🔁 Rematch request sent'}</Text>
                      <Text style={s.sub}>
                        {tr ? 'Rakibin de isterse arkadaş olursunuz. Cevap gelince haber vereceğiz ⏳' : "If they say yes too, you'll become friends ⏳"}
                      </Text>
                    </>
                  ) : g.remMe === false ? (
                    <Text style={s.sub}>{tr ? 'Bu oyunu kapattın. İyi oyundu! 👋' : 'You closed this game. Good game! 👋'}</Text>
                  ) : (
                    <>
                      <Text style={s.cardTitle}>{tr ? '🔁 Rövanş ister misin?' : '🔁 Want a rematch?'}</Text>
                      <Text style={s.sub}>
                        {g.remThem
                          ? tr
                            ? 'Rakibin rövanş istiyor! Sen de istersen arkadaş olursunuz.'
                            : 'Your opponent wants a rematch! Say yes and you become friends.'
                          : tr
                            ? 'İkiniz de istersen arkadaş olursunuz, rövanşı arkadaş olarak oynarsınız. Biri istemezse kimse bir şey öğrenmez.'
                            : "If you both want it, you become friends and play the rematch as friends. If not, nobody learns anything."}
                      </Text>
                      <Pressable
                        onPress={() => rematch(g, true)}
                        disabled={busy !== null}
                        style={({ pressed }) => [s.btnOrange, { marginTop: 10 }, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                      >
                        {busy === `rem:${g.id}` ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? '🔁 Rövanş + arkadaş ol' : '🔁 Rematch + be friends'}</Text>}
                      </Pressable>
                      <Pressable onPress={() => rematch(g, false)} disabled={busy !== null} style={({ pressed }) => [s.btnGhost, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                        <Text style={s.btnGhostText}>{tr ? 'Teşekkürler, bu kadar' : 'Thanks, that’s all'}</Text>
                      </Pressable>
                    </>
                  )}
                </View>
              ) : null}
            </View>
          ))}

          {/* Yeni arama */}
          {st && !st.queued && !activeGame ? (
            st.left > 0 ? (
              <View style={s.find}>
                <Text style={s.findTitle}>{games.length ? (tr ? '🎮 Yeni rakip bul' : '🎮 Find a new opponent') : tr ? '🎮 Anda rakip bul' : '🎮 Find an opponent now'}</Text>
                <Text style={s.findSub}>{tr ? 'Önce senin gibi aynı anı yaşayanlara bakıyoruz.' : 'We look for people in the same moment first.'}</Text>
                <View style={s.kinds}>
                  {KINDS.map((k) => (
                    <Pressable
                      key={k}
                      onPress={() => find(k)}
                      disabled={busy !== null}
                      style={({ pressed }) => [s.kindBtn, { backgroundColor: GAME_COLORS[k] }, pressed && { opacity: 0.85 }]}
                      accessibilityRole="button"
                    >
                      {busy === `find:${k}` ? (
                        <ActivityIndicator color="#ffffff" />
                      ) : (
                        <>
                          <Text style={s.kindEmoji}>{GAME_META[k].emoji}</Text>
                          <Text style={s.kindName} numberOfLines={2}>
                            {tr ? GAME_META[k].tr : GAME_META[k].en}
                          </Text>
                          {st.waiting[k] ? <WaitBadge n={st.waiting[k]!} tr={tr} /> : null}
                        </>
                      )}
                    </Pressable>
                  ))}
                </View>
                <Text style={s.left}>{tr ? `Bugün ${st.left} hakkın var` : `${st.left} left today`}</Text>
              </View>
            ) : (
              <View style={s.card}>
                <Text style={s.sub}>{errText('daily', tr)}</Text>
              </View>
            )
          ) : null}
        </ScrollView>
      </View>

      <FriendProfileSheet
        visible={profileFor !== null}
        lang={lang}
        onClose={(saved) => {
          const id = profileFor;
          setProfileFor(null);
          const g = games.find((x) => x.id === id);
          if (saved && g) setTimeout(() => rematch(g, true), 300);
        }}
      />
    </Modal>
  );
}

function WaitBadge({ n, tr }: { n: number; tr: boolean }) {
  return (
    <View style={s.wbadge}>
      <Text style={s.wbadgeText}>{tr ? `${n} bekliyor` : `${n} waiting`}</Text>
    </View>
  );
}

// 1.6.6g: Rastgele oyunda sabit emoji tepkiler (yazı yok). Rakibin son tepkisi 8 sn baloncukta görünür.
function EmojiBar({ g, tr, muted, onMute, onSent }: { g: RandomGame; tr: boolean; muted: boolean; onMute: () => void; onSent: () => void }) {
  const [sent, setSent] = useState<string | null>(null);
  const pop = useRef(new Animated.Value(0)).current;
  const fresh = !muted && !!g.rxThem && !!g.rxThemAt && Date.now() - g.rxThemAt < 8000;
  const lastAt = useRef<number | null>(null);
  useEffect(() => {
    if (fresh && g.rxThemAt !== lastAt.current) {
      lastAt.current = g.rxThemAt;
      pop.setValue(0);
      Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }).start();
      Haptics.selectionAsync().catch(() => {});
    }
  }, [fresh, g.rxThemAt, pop]);
  async function send(e: string) {
    setSent(e);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const ok = await gameReact(g.id, e);
    track('rgame_emoji', { e, ok });
    setTimeout(() => setSent(null), 1500);
    if (ok) onSent();
  }
  return (
    <View style={s.rxWrap}>
      {fresh ? (
        <Animated.View style={[s.rxBubble, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }]}>
          <Text style={s.rxBubbleText}>{tr ? 'Rakip:' : 'Opponent:'} <Text style={{ fontSize: 20 }}>{g.rxThem}</Text></Text>
        </Animated.View>
      ) : null}
      <View style={s.rxRow}>
        {GAME_EMOJIS.map((e) => (
          <Pressable key={e} onPress={() => send(e)} disabled={!!sent} style={[s.rxBtn, sent === e && s.rxBtnOn]} accessibilityRole="button">
            <Text style={{ fontSize: 19 }}>{e}</Text>
          </Pressable>
        ))}
        <Pressable onPress={onMute} hitSlop={8} accessibilityRole="button" accessibilityLabel={muted ? (tr ? 'Tepkileri aç' : 'Unmute') : tr ? 'Tepkileri sustur' : 'Mute'}>
          <Text style={{ fontSize: 16, opacity: 0.6 }}>{muted ? '🔇' : '🔈'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  rxWrap: { gap: 6 },
  rxRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rxBtn: { width: 40, height: 36, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E4E7EF' },
  rxBtnOn: { backgroundColor: '#EDE9FE', borderColor: '#C4B5FD' },
  rxBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 6, paddingHorizontal: 12, borderWidth: 1, borderColor: '#DDD6FE' },
  rxBubbleText: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#4C1D95' },
  flag: { fontFamily: 'DMSans_700Bold', fontSize: 12, color: '#9AA0B4' },
  botBox: { marginTop: 14, backgroundColor: '#F5F3FF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#DDD6FE' },
  botTitle: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, color: '#4C1D95', textAlign: 'center' },
  botSub: { fontFamily: 'DMSans_400Regular', fontSize: 12.5, lineHeight: 17, color: '#5B21B6', textAlign: 'center', marginTop: 3 },
  botBtn: { marginTop: 10, backgroundColor: '#7C3AED', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  botSearching: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#6B7185', textAlign: 'center' },
  mini: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#ffffff', borderRadius: 18, paddingVertical: 10, paddingLeft: 14, paddingRight: 10, borderWidth: 1.5, borderColor: '#E9D5FF' },
  miniTitle: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  miniSub: { fontFamily: F.medium, fontSize: 12, color: '#6D28D9', marginTop: 1 },
  miniKind: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  miniDot: { position: 'absolute', top: -3, right: -3, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FACC15', borderWidth: 2, borderColor: '#ffffff' },
  miniGo: { backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 14 },
  miniGoText: { fontFamily: F.bold, fontSize: 13, color: '#ffffff' },
  toast: { position: 'absolute', top: 8, left: 12, right: 12, zIndex: 50, elevation: 12, borderRadius: 20, padding: 14, backgroundColor: PURPLE, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  toastRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  toastTitle: { flex: 1, fontFamily: F.bold, fontSize: 15, lineHeight: 20, color: '#ffffff' },
  kindBtnSm: { flex: 1, borderRadius: 12, paddingVertical: 8, alignItems: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' },
  hot: { fontFamily: F.bold, fontSize: 13, color: '#FDE68A', marginTop: 3 },
  wbadge: { position: 'absolute', top: -8, right: -4, backgroundColor: '#FDE68A', borderRadius: 999, paddingVertical: 2, paddingHorizontal: 6 },
  wbadgeText: { fontFamily: F.bold, fontSize: 10, color: '#78350F' },
  root: { flex: 1, backgroundColor: '#F2F3FA' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#E3E6EE' },
  title: { flex: 1, fontFamily: F.bold, fontSize: 18, color: NAVY },
  headLeft: { fontFamily: F.bold, fontSize: 12.5, color: PURPLE },
  card: { backgroundColor: '#ffffff', borderRadius: 20, padding: 14 },
  cardTitle: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#5D6478', marginTop: 4 },
  opp: { fontFamily: F.bold, fontSize: 12.5, color: MUTED, marginLeft: 4 },
  link: { fontFamily: F.bold, fontSize: 13, color: '#B42318' },
  warnBox: { backgroundColor: '#FFF4E8', borderRadius: 16, padding: 12, borderWidth: 1.5, borderColor: '#F8C99B' },
  warn: { fontFamily: F.bold, fontSize: 13, lineHeight: 18, color: '#9A4A12' },
  btn: { backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnOrange: { backgroundColor: '#F0602F', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  btnGhost: { borderRadius: 14, paddingVertical: 11, alignItems: 'center', borderWidth: 1.5, borderColor: '#E3E6EE', marginTop: 8 },
  btnGhostText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  find: { borderRadius: 20, padding: 14, backgroundColor: PURPLE },
  findTitle: { fontFamily: F.bold, fontSize: 16, color: '#ffffff' },
  findSub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#F3E8FF', marginTop: 3 },
  findGo: { backgroundColor: '#ffffff', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  findGoText: { fontFamily: F.bold, fontSize: 13.5, color: PURPLE },
  kinds: { flexDirection: 'row', gap: 7, marginTop: 10 },
  kindBtn: { flex: 1, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', minHeight: 64, borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' },
  kindEmoji: { fontSize: 18 },
  kindName: { fontFamily: F.bold, fontSize: 11.5, lineHeight: 14, color: '#ffffff', textAlign: 'center', marginTop: 2 },
  left: { alignSelf: 'flex-start', marginTop: 9, backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 9, fontFamily: F.bold, fontSize: 11, color: '#ffffff', overflow: 'hidden' },
});

// ---- Kök: her ekrandan açılabilsin (sonuç kartı, Mesajlar şeridi, "rakip bulundu" bildirimi) ----
export function RandomGameHost() {
  const insets = useSafeAreaInsets();
  const [lang, setLang] = useState<Lang>('tr');
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<GameKind | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(
    () =>
      onOpenRandomGames((k) => {
        loadLang()
          .then((l) => setLang((l ?? 'tr') as Lang))
          .catch(() => {});
        setKind(k);
        setNonce((n) => n + 1);
        setOpen(true);
      }),
    []
  );
  return (
    <RandomGameSheet
      key={nonce}
      visible={open}
      lang={lang}
      startKind={kind}
      topInset={insets.top}
      bottomInset={insets.bottom}
      onClose={() => setOpen(false)}
      onGoNow={() => openTabFromNotification('now')}
      onOpenFriend={(id) => {
        openChatFromNotification(id);
        openTabFromNotification('inbox');
      }}
    />
  );
}
