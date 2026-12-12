// 1.6.3w: Ana ekranda "Arkadaşların şu an": son 60 dakikada an seçmiş en fazla 2 arkadaş ve tek dokunuşluk hazır tepki.
// Yazı yok: tepki, sohbetteki hazır mesaj olarak gider (o ana uygun olan; yoksa "Selam 👋").
// Arkadaş yoksa "Arkadaş bul", arkadaş var ama yeni durum yoksa "Henüz yeni durum yok" gösterilir.
// 1.6.3z: boşken "WhatsApp'tan davet et"; bir tepki gittikten sonra (günde bir kez) tek satırlık davet.
// 164i: hediye tanıtım kartı: en az bir arkadaşı olana bir kez (arkadaşı yoksa çıkmaz; ilk arkadaşı olunca çıkar). Bildirim yok.
// 164f: arkadaşın anına uygun hediye varsa tepki düğmesinin solunda küçük hediye düğmesi (Hediye et ekranını açar).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { activityName, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { getFriends, type Friend } from '@/lib/friends';
import { fmsgAvailable, fmsgDef, getGiftLeft, giftsFor, isLibMsg, loadFmsgCatalog, openChatFromNotification, sendFriendMsg, type FmsgDef } from '@/lib/friendMsgs';
import { openTabFromNotification } from '@/lib/ask';
import { GiftSheet } from '@/components/GiftSheet';
import { Avatar } from '@/components/QrSheet';
import { inviteViaWhatsApp, type InviteSrc } from '@/lib/invite';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#6B7280';
const ACTIVE_MS = 60 * 60 * 1000;
const REFRESH_MS = 2 * 60 * 1000;

type SendState = 'sending' | 'done' | 'gift' | 'need_moment' | 'limit' | 'closed' | 'error'; // 164f: gift = hediye gitti

// 1.6.3x: tepki verilen arkadaş (o anı için) bir sonraki açılışta satırdan çıkar, yerine sıradaki gelir.
// Arkadaş yeni bir an seçerse yeniden görünebilir. Anahtar: "<arkadaş>|<anın başlangıcı>"
const DONE_KEY = 'friends_row_done_v1';
let doneCache: string[] | null = null;
async function loadDone(): Promise<string[]> {
  if (doneCache) return doneCache;
  try {
    const raw = await AsyncStorage.getItem(DONE_KEY);
    doneCache = raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    doneCache = [];
  }
  return doneCache;
}
function addDone(k: string): void {
  const next = [...(doneCache ?? []).filter((x) => x !== k), k].slice(-200);
  doneCache = next;
  AsyncStorage.setItem(DONE_KEY, JSON.stringify(next)).catch(() => {});
}
const doneKey = (f: Friend) => `${f.id}|${f.startedAt ?? ''}`;

// 164e: sohbeti kapatmış arkadaş satırda gösterilmez (tepki zaten gidemez). 7 gün hatırlanır;
// sohbet yeniden açılırsa bir hafta sonra tekrar denenir. Anahtar: arkadaş id -> kapanmayı gördüğümüz zaman
const CLOSED_KEY = 'friends_row_closed_v1';
const CLOSED_MS = 7 * 24 * 3600 * 1000;
let closedCache: Record<string, number> | null = null;
async function loadClosed(): Promise<Record<string, number>> {
  if (closedCache) return closedCache;
  try {
    const raw = await AsyncStorage.getItem(CLOSED_KEY);
    const v = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    closedCache = {};
    for (const [k, t] of Object.entries(v && typeof v === 'object' ? v : {})) if (typeof t === 'number' && now - t < CLOSED_MS) closedCache[k] = t;
  } catch {
    closedCache = {};
  }
  return closedCache;
}
function addClosed(id: string): void {
  closedCache = { ...(closedCache ?? {}), [id]: Date.now() };
  AsyncStorage.setItem(CLOSED_KEY, JSON.stringify(closedCache)).catch(() => {});
}

// 164i: hediye tanıtımı bir kez
const GIFT_INTRO_KEY = 'gift_intro_v1';

// Tepki sonrası davet satırı günde en fazla bir kez
const INV_DAY_KEY = 'friends_row_inv_day_v1';
const todayKey = () => new Date().toISOString().slice(0, 10);


function minsAgo(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(1, Math.floor((Date.now() - t) / 60000));
}

// O ana uygun hazır mesaj (önce ana özel olanlar), yoksa genel selam.
// 164c: satırda aynı mesaj iki kez çıkmaz (iki arkadaşa birden "Dinlen, hak ettin" gibi); ikinciye sıradaki gelir.
function pickMsg(cat: FmsgDef[], activityId: string, used: Set<string>): FmsgDef | null {
  const avail = fmsgAvailable(cat, activityId).filter((d) => !isLibMsg(d) && (d.kind === 'support' || d.kind === 'hello' || d.kind === 'check'));
  const specials = avail.filter((d) => d.forActs && d.forActs.includes(activityId));
  const hi = fmsgDef('h_hi');
  const generic = avail.filter((d) => !d.forActs);
  const order = [...specials, ...(hi ? [hi] : []), ...generic];
  return order.find((d) => !used.has(d.key)) ?? order[0] ?? null;
}

export function FriendsNowRow({
  lang,
  myActivityId,
  onFindFriends,
  onOpenFriends,
  style,
}: {
  lang: Lang;
  myActivityId: string | null;
  onFindFriends: () => void;
  onOpenFriends: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const tr = (lang as string) === 'tr';
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [cat, setCat] = useState<FmsgDef[]>([]);
  const [sent, setSent] = useState<Record<string, SendState>>({});
  const [closedIds, setClosedIds] = useState<string[]>([]); // 164e
  const [doneAtOpen, setDoneAtOpen] = useState<string[] | null>(null); // açılışta okunan liste (bu oturumda gönderilenler ✓ olarak kalır)
  const lastAt = useRef(0);
  const logged = useRef<string | null>(null);
  const [showInv, setShowInv] = useState(false); // tepki gittikten sonra davet satırı
  const [inviting, setInviting] = useState(false);
  const [giftLeft, setGiftLeft] = useState<number | null>(null); // 164f
  const [giftFor, setGiftFor] = useState<Friend | null>(null);
  const [giftIntro, setGiftIntro] = useState<boolean | null>(null); // 164i: null = henüz okunmadı
  const introLogged = useRef(false);

  async function invite(src: InviteSrc) {
    if (inviting) return;
    Haptics.selectionAsync().catch(() => {});
    setInviting(true);
    try {
      await inviteViaWhatsApp(src, lang as string);
    } finally {
      setInviting(false);
    }
  }

  const load = useCallback(async () => {
    lastAt.current = Date.now();
    try {
      const [fs, c] = await Promise.all([getFriends(), loadFmsgCatalog()]);
      setFriends(fs.filter((f) => !f.official));
      setCat(c);
      getGiftLeft().then((l) => setGiftLeft(l)).catch(() => {});
    } catch {
      setFriends((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => {
    loadDone()
      .then((d) => setDoneAtOpen([...d]))
      .catch(() => setDoneAtOpen([]));
    loadClosed()
      .then((c) => setClosedIds(Object.keys(c)))
      .catch(() => {});
    AsyncStorage.getItem(GIFT_INTRO_KEY)
      .then((v) => setGiftIntro(!v))
      .catch(() => setGiftIntro(false));
  }, []);

  function closeGiftIntro(act: 'ok' | 'gift') {
    if (!giftIntro) return;
    setGiftIntro(false);
    AsyncStorage.setItem(GIFT_INTRO_KEY, '1').catch(() => {});
    track('gift_intro', { act });
  }

  useEffect(() => {
    load();
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      // Uygulama yeniden açılınca: tepki verilenler satırdan çıkar, yerine sıradaki arkadaşlar gelir
      loadDone()
        .then((d) => {
          setDoneAtOpen([...d]);
          setSent({});
          setShowInv(false);
        })
        .catch(() => {});
      if (Date.now() - lastAt.current > 30 * 1000) load();
    });
    const t = setInterval(() => load(), REFRESH_MS);
    return () => {
      sub.remove();
      clearInterval(t);
    };
  }, [load]);

  if (friends === null || doneAtOpen === null) return null;

  const now = Date.now();
  const active = friends
    .filter((f) => f.activityId && f.startedAt && now - Date.parse(f.startedAt) < ACTIVE_MS)
    .filter((f) => !doneAtOpen.includes(doneKey(f))) // önceki açılışlarda tepki verilenler yerini yenilere bırakır
    .filter((f) => !closedIds.includes(f.id) || !!sent[f.id]) // 164e: sohbeti kapalı olanlar (bu oturumda denenmişse yazısı kalır)
    .sort((a, b) => {
      const sa = a.activityId === myActivityId ? 1 : 0;
      const sb = b.activityId === myActivityId ? 1 : 0;
      if (sa !== sb) return sb - sa; // aynı anı yaşayan arkadaş en üstte
      return Date.parse(b.startedAt!) - Date.parse(a.startedAt!);
    })
    .slice(0, 2);
  const anyActive = friends.some((f) => f.activityId && f.startedAt && now - Date.parse(f.startedAt) < ACTIVE_MS);
  const state = friends.length === 0 ? 'none' : active.length === 0 ? 'quiet' : 'active';
  const allAnswered = state === 'quiet' && anyActive; // hepsine zaten tepki verilmiş
  const usedKeys = new Set<string>();
  const picks = active.map((f) => {
    const d = pickMsg(cat, f.activityId!, usedKeys);
    if (d) usedKeys.add(d.key);
    return d;
  });
  const showGiftIntro = !!giftIntro && friends.length > 0 && cat.some((d) => d.kind === 'gift');
  if (showGiftIntro && !introLogged.current) {
    introLogged.current = true;
    track('gift_intro', { act: 'show' });
  }
  if (logged.current !== state) {
    logged.current = state;
    track('friends_row', { state, n: active.length, friends: friends.length });
  }

  async function react(f: Friend, d: FmsgDef) {
    if (sent[f.id]) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSent((p) => ({ ...p, [f.id]: 'sending' }));
    let r = await sendFriendMsg(f.id, d.key);
    if (!r.ok && r.error === 'not_now' && d.key !== 'h_hi') r = await sendFriendMsg(f.id, 'h_hi');
    const st: SendState = r.ok
      ? 'done'
      : r.error === 'need_moment'
        ? 'need_moment'
        : r.error === 'limit'
          ? 'limit'
          : r.error === 'closed' || r.error === 'you_closed'
            ? 'closed'
            : 'error';
    setSent((p) => ({ ...p, [f.id]: st }));
    if (r.ok) addDone(doneKey(f));
    if (st === 'closed') {
      addClosed(f.id);
      setClosedIds((c) => (c.includes(f.id) ? c : [...c, f.id]));
    }
    track('friends_row_send', { ok: r.ok, error: r.ok ? null : r.error, a: f.activityId, same: f.activityId === myActivityId });
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      maybeShowInvite();
    }
  }

  async function maybeShowInvite() {
    try {
      const d = todayKey();
      if ((await AsyncStorage.getItem(INV_DAY_KEY)) === d) return;
      await AsyncStorage.setItem(INV_DAY_KEY, d);
      setShowInv(true);
      track('invite_cta_shown', { src: 'after_react' });
    } catch {}
  }

  return (
    <View style={style}>
      <View style={s.head}>
        <Text style={s.title}>{tr ? 'Arkadaşların şu an' : 'Your friends right now'}</Text>
        {friends.length ? (
          <Pressable onPress={onOpenFriends} hitSlop={8} accessibilityRole="button">
            <Text style={s.all}>{tr ? 'tümü ›' : 'all ›'}</Text>
          </Pressable>
        ) : null}
      </View>

      {showGiftIntro ? (
        <View style={s.intro}>
          <Text style={s.introIcon}>🎁</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.introTitle}>{tr ? 'Yeni: Hediye et' : 'New: Send a gift'}</Text>
            <Text style={s.introText}>
              {tr
                ? 'Arkadaşın kitap okuyorsa kitap, müzik dinliyorsa albüm gönder. Arkadaşının yanındaki 🎁 düğmesine dokun.'
                : "If a friend is reading, send a book; if they're listening to music, an album. Tap the 🎁 next to your friend."}
            </Text>
          </View>
          <Pressable onPress={() => closeGiftIntro('ok')} hitSlop={8} style={({ pressed }) => [s.introOk, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Text style={s.introOkText}>{tr ? 'Tamam' : 'OK'}</Text>
          </Pressable>
        </View>
      ) : null}

      {state === 'none' ? (
        <View style={[s.empty, s.emptyCol]}>
          <View style={s.emptyTop}>
            <Text style={s.emptyIcon}>👥</Text>
            <Text style={s.emptyText} numberOfLines={2}>
              <Text style={s.emptyStrong}>{tr ? 'Arkadaşların burada görünür.' : 'Your friends show up here.'}</Text>
              {tr ? '\nGerçek arkadaşını çağır ya da aynı anı yaşayanlarla tanış.' : '\nInvite a real friend or meet people in the same moments.'}
            </Text>
          </View>
          <View style={s.btnRow}>
            <Pressable
              onPress={() => invite('row_empty')}
              disabled={inviting}
              hitSlop={4}
              style={({ pressed }) => [s.wa, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              {inviting ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={s.waText} numberOfLines={1}>
                  {tr ? "WhatsApp'tan davet et" : 'Invite on WhatsApp'}
                </Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                track('friends_row', { state: 'none', act: 'find' });
                onFindFriends();
              }}
              hitSlop={4}
              style={({ pressed }) => [s.go, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
            >
              <Text style={s.goText}>{tr ? 'Arkadaş bul' : 'Find friends'}</Text>
            </Pressable>
          </View>
        </View>
      ) : state === 'quiet' ? (
        <View style={s.empty}>
          <Text style={s.emptyIcon}>🌙</Text>
          <Text style={s.emptyText} numberOfLines={2}>
            <Text style={s.emptyStrong}>
              {allAnswered ? (tr ? 'Hepsine karşılık verdin 👍' : "You've replied to everyone 👍") : tr ? 'Henüz yeni durum yok.' : 'No new updates yet.'}
            </Text>
            {tr ? '\nArkadaşların yeni an seçince burada görünür.' : '\nFriends appear here when they pick a new moment.'}
          </Text>
        </View>
      ) : (
        active.map((f, idx) => {
          const d = picks[idx];
          const st = sent[f.id];
          const same = f.activityId === myActivityId;
          const gift = st !== 'closed' && st !== 'gift' && st !== 'done' ? giftsFor(cat, f.activityId!)[0] ?? null : null;
          return (
            <View key={f.id} style={s.row}>
              {/* 164j: arkadaşa (foto + ad) dokununca sohbeti açılır */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  track('friends_row', { state: 'active', act: 'open_chat' });
                  openChatFromNotification(f.id, null);
                  openTabFromNotification('inbox');
                }}
                style={({ pressed }) => [s.who, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel={tr ? `${f.name} ile sohbeti aç` : `Open chat with ${f.name}`}
              >
              <Avatar name={f.name} size={34} uid={f.id} />
              <View style={{ flex: 1 }}>
                <Text style={s.name} numberOfLines={1}>
                  {f.name}
                </Text>
                {/* 164c: yalnızca an (dakika yazılmaz; satırda zaten son 60 dk var) */}
                <Text style={s.when} numberOfLines={1}>
                  <Text style={s.act}>{activityName(f.activityId!, lang)}</Text>
                  {same ? (tr ? ' · sen de' : ' · you too') : ''}
                </Text>
              </View>
              </Pressable>
              {gift ? (
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    closeGiftIntro('gift');
                    setGiftFor(f);
                  }}
                  hitSlop={6}
                  style={({ pressed }) => [s.gift, giftLeft === 0 && s.giftUsed, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={tr ? `${f.name} kişisine hediye et` : `Send ${f.name} a gift`}
                >
                  <Text style={s.giftEmoji}>{gift.emoji}</Text>
                </Pressable>
              ) : null}
              {st === 'done' || st === 'gift' ? (
                <View style={[s.re, s.reDone]}>
                  <Text style={[s.reText, { color: '#166534' }]} numberOfLines={1}>
                    {st === 'gift' ? (tr ? '🎁 Gitti' : '🎁 Sent') : tr ? '✓ Gitti' : '✓ Sent'}
                  </Text>
                </View>
              ) : st === 'need_moment' || st === 'limit' || st === 'closed' || st === 'error' ? (
                <Text style={s.err} numberOfLines={2}>
                  {st === 'need_moment'
                    ? tr
                      ? 'Önce kendi anını seç'
                      : 'Pick your moment first'
                    : st === 'limit'
                      ? tr
                        ? 'Bugünkü hakkın doldu'
                        : 'Daily limit reached'
                      : st === 'closed'
                        ? tr
                          ? 'Sohbet kapalı'
                          : 'Chat is closed'
                        : tr
                        ? 'Gönderilemedi'
                        : "Couldn't send"}
                </Text>
              ) : d ? (
                <Pressable
                  onPress={() => react(f, d)}
                  disabled={st === 'sending'}
                  hitSlop={6}
                  style={({ pressed }) => [s.re, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={tr ? `${f.name} kişisine gönder: ${d.tr}` : `Send to ${f.name}: ${d.en}`}
                >
                  {st === 'sending' ? (
                    <ActivityIndicator size="small" color={NAVY} />
                  ) : (
                    <Text style={s.reText} numberOfLines={2}>
                      {d.emoji} {tr ? d.tr : d.en}
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}

      {giftFor ? (
        <GiftSheet
          visible
          lang={lang}
          friendId={giftFor.id}
          friendName={giftFor.name}
          activityId={giftFor.activityId}
          activityLabel={giftFor.activityId ? activityName(giftFor.activityId, lang) : null}
          src="row"
          onClose={() => {
            setGiftFor(null);
            getGiftLeft().then((l) => setGiftLeft(l)).catch(() => {});
          }}
          onSent={() => {
            // 164f: hediye de bir karşılıktır: arkadaş satırda "🎁 Gitti" olur, sonraki açılışta yerini yenisine bırakır
            const g = giftFor;
            setGiftLeft((l) => (l === null || l > 1 ? l : 0));
            setSent((p) => ({ ...p, [g.id]: 'gift' }));
            addDone(doneKey(g));
            maybeShowInvite();
          }}
          onFail={(e) => {
            const g = giftFor;
            if (e === 'closed' || e === 'you_closed') {
              setSent((p) => ({ ...p, [g.id]: 'closed' }));
              addClosed(g.id);
              setClosedIds((c) => (c.includes(g.id) ? c : [...c, g.id]));
            }
          }}
        />
      ) : null}

      {showInv && state !== 'none' ? (
        <Pressable
          onPress={() => invite('after_react')}
          disabled={inviting}
          style={({ pressed }) => [s.invLine, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <Text style={s.invText} numberOfLines={2}>
            {tr ? 'Gerçek hayattaki arkadaşların da burada olsun mu? ' : 'Want your real-life friends here too? '}
            <Text style={s.invGo}>{tr ? "WhatsApp'tan çağır ›" : 'Invite on WhatsApp ›'}</Text>
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  title: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  all: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#E6E8EF',
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 6,
  },
  name: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  act: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  when: { fontFamily: F.regular, fontSize: 12, color: MUTED, marginTop: 1 },
  // 164c: tepki düğmesi sakin (beyaz, ince çerçeve); satırda öne çıkan arkadaşın kendisi
  re: {
    maxWidth: 128,
    minHeight: 30,
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#D9DEE7',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  // 164f: hediye düğmesi (anın ilk hediyesi); hak bittiyse soluk ama basılabilir (ekranda "yarın yine" yazar)
  gift: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FFF4E5',
    borderWidth: 1,
    borderColor: '#F4C98A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftUsed: { opacity: 0.45 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF8E6', borderWidth: 1, borderColor: '#F4C98A', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 },
  introIcon: { fontSize: 22 },
  introTitle: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  introText: { fontFamily: F.regular, fontSize: 12.5, color: '#5B4A1E', lineHeight: 17, marginTop: 1 },
  introOk: { backgroundColor: NAVY, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  introOkText: { fontFamily: F.bold, fontSize: 12.5, color: '#ffffff' },
  giftEmoji: { fontSize: 16 },
  reDone: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  reText: { fontFamily: F.medium, fontSize: 12.5, color: NAVY, textAlign: 'center', lineHeight: 16 },
  err: { fontFamily: F.medium, fontSize: 11.5, color: '#B45309', maxWidth: 110, textAlign: 'right' },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  emptyIcon: { fontSize: 18 },
  emptyText: { flex: 1, fontFamily: F.regular, fontSize: 12.5, color: MUTED, lineHeight: 17 },
  emptyStrong: { fontFamily: F.bold, color: NAVY },
  go: { backgroundColor: '#FFE3CF', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, justifyContent: 'center' },
  emptyCol: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  emptyTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btnRow: { flexDirection: 'row', gap: 8 },
  wa: { flex: 1, backgroundColor: '#25D366', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center', justifyContent: 'center', minHeight: 36 },
  waText: { fontFamily: F.bold, fontSize: 13, color: '#ffffff' },
  invLine: { backgroundColor: '#F0FDF4', borderWidth: 1, borderColor: '#BBF7D0', borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, marginTop: 2 },
  invText: { fontFamily: F.medium, fontSize: 12.5, color: NAVY, lineHeight: 17 },
  invGo: { fontFamily: F.bold, color: '#15803D' },
  goText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
});
