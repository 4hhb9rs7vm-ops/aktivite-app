// 1.6.4: Arkadaşla sohbet: yalnızca hazır mesajlar, tek dokunuşla cevap, emoji tepkisi.
// Kurallar sunucuda (günde 3 mesaj, saat/an uygunluğu, mesaj kapatma). Mesajlar 30 gün görünür.
import { ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, AppState, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import type { Friend } from '@/lib/friends';
import { Avatar } from '@/components/QrSheet';
import { NotifNudge } from '@/components/NotifNudge';
import { getFriendsMedia, mediaLine, type FriendsMedia } from '@/lib/media';
import { GameCard, GameMenu } from '@/components/GameCard';
import { ImpressionPrompt } from '@/components/Belonging';
import { FriendMetaLine, ShareCityPrompt } from '@/components/ShareProfile';
import { openIdeaSheet, submitIdea } from '@/lib/ideas';
import { MsgSuggestBox, SentenceBuilder } from '@/components/SentenceBuilder';
import { FriendCard } from '@/components/FriendCard';
import { GiftSheet, type GiftSrc } from '@/components/GiftSheet';
import { MediaLinks, MediaPicker } from '@/components/MediaPicker';
import { track } from '@/lib/analytics';
import { onChatPush, setOpenChatFriend } from '@/lib/notifications';
import { GAME_COLORS, GAME_META, LEVELS, getGames, inviteGame, levelOf, type GameKind, type GamesState } from '@/lib/games';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notifyInboxChanged } from '@/lib/inbox';
import {
  closeSupport,
  getSupportState,
  setReturnChatAfterPick,
  openSupport,
  sendSupportMsg,
  type SupportState,
  deleteFriendMsg,
  fmsgAvailable,
  fmsgDef,
  FMSG_EMOJIS,
  getFriendThread,
  loadFmsgCatalog,
  loadFmsgLib,
  logSearchMiss,
  searchFmsg,
  giftsFor,
  giftName,
  isLibMsg,
  MEDIA_Q_MUSIC,
  MEDIA_Q_WATCH,
  mediaInfo,
  onFmsgDefsChanged,
  reactFriendMsg,
  replyFriendMsg,
  sendFriendMsg,
  markThreadSeen,
  setFriendMsgsOpen,
  type FmsgDef,
  type FmsgItem,
  type FmsgKind,
  type FmsgSendError,
  type FmsgThread,
} from '@/lib/friendMsgs';

type ActivityInfo = { name: string; Icon: ComponentType<{ size?: number; color?: string; weight?: any }>; fg: string };

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const BG = '#F4F5F7';
const INK = '#16161A';
const MUTED = '#6B6F7B';
const DANGER = '#B3261E';
const GREEN = '#1E8E5A';

const TEXT = {
  tr: {
    noMoment: 'Şu an anı yok',
    today: 'BUGÜN',
    yesterday: 'DÜN',
    you: 'Sen',
    tabs: { together: 'Birlikte', check: 'Hal hatır', support: 'Destek', hello: 'Selam', faq: 'Sık sorulanlar', faq_a: '' } as Record<FmsgKind, string>,
    left: (n: number) => (n > 0 ? `Bugün bu arkadaşına ${n} mesaj daha gönderebilirsin` : 'Bugünlük mesaj hakkın doldu, yarın yine yazabilirsin'),
    noneNow: 'Şu an bu türde gönderebileceğin mesaj yok.',
    empty: (n: string) => `${n} ile henüz mesajınız yok. Aşağıdan bir mesaj seç.`,
    closedByMe: (_n: string) => 'Bu kişiden mesaj almayı kapattın. Yazmak için önce mesajları aç.',
    closedByThem: (n: string) => `${n} şu an mesaj almıyor. Sadece ne yaptığını sorabilirsin.`,
    openMsgs: 'Mesajları aç',
    askBtn: 'Ne yaptığını sor 👀',
    together: (a: string) => `${a} · ikiniz de şu an bu anı seçtiniz`,
    youToo: (a: string) => `Sen de seç: ${a}`,
    askBack: (m: string) => `↩︎ Sen de sor: ${m}`,
    sugKick: 'ŞU AN İÇİN',
    sugSend: 'Gönder',
    forNow: (n: string) => `${n.toLocaleUpperCase('tr-TR')} İÇİN ŞU AN`,
    more: 'Diğer mesajlar',
    leftShort: (n: number) => (n > 0 ? `Bugün ${n} mesaj hakkın var` : 'Bugünlük hakkın doldu'),
    answer: 'CEVAPLA',
    waiting: 'Cevap bekleniyor',
    askBackShort: 'Sen de sor:',
    menuClose: (_n: string) => 'Bu kişiden mesaj alma',
    menuOpen: (_n: string) => 'Bu kişiden mesajları aç',
    menuRemove: 'Arkadaşlıktan çıkar',
    menuReport: 'Şikâyet et',
    del: 'Mesajı sil',
    cancel: 'Vazgeç',
    note: 'Arkadaşlıktan çıkarsan sohbet iki tarafta da silinir.',
    err: {
      not_friend: 'Artık arkadaş değilsiniz.',
      you_closed: 'Bu kişiden mesaj almayı kapattın. Önce mesajları aç.',
      closed: 'Bu kişi şu an mesaj almıyor.',
      not_now: '🔄 Arkadaşının anı değişmiş, bu mesaj artık uymuyor. Mesajlar yenilendi.',
      limit: 'Bugünlük mesaj hakkın doldu.',
      need_moment: '⚡ Yeni sohbet için önce anını seç.',
      network: 'Bağlantı yok, biraz sonra tekrar dene.',
    } as Record<FmsgSendError, string>,
  },
  en: {
    noMoment: 'No moment right now',
    today: 'TODAY',
    yesterday: 'YESTERDAY',
    you: 'You',
    tabs: { together: 'Together', check: 'Check in', support: 'Support', hello: 'Hello', faq: 'FAQ', faq_a: '' } as Record<FmsgKind, string>,
    left: (n: number) => (n > 0 ? `You can send this friend ${n} more today` : "You've used today's messages, write again tomorrow"),
    noneNow: 'Nothing of this kind to send right now.',
    empty: (n: string) => `No messages with ${n} yet. Pick one below.`,
    closedByMe: (n: string) => `You turned off messages from ${n}. Turn them on to write.`,
    closedByThem: (n: string) => `${n} isn't taking messages right now. You can only ask what they're doing.`,
    openMsgs: 'Turn on messages',
    askBtn: 'Ask what they’re doing 👀',
    together: (a: string) => `${a} · you both picked this moment`,
    youToo: (a: string) => `Pick it too: ${a}`,
    askBack: (m: string) => `↩︎ Ask back: ${m}`,
    sugKick: 'FOR RIGHT NOW',
    sugSend: 'Send',
    forNow: (n: string) => `FOR ${n.toUpperCase()} RIGHT NOW`,
    more: 'More messages',
    leftShort: (n: number) => (n > 0 ? `${n} messages left today` : "Today's messages used"),
    answer: 'REPLY',
    waiting: 'Waiting for a reply',
    askBackShort: 'Ask back:',
    menuClose: (n: string) => `Turn off messages from ${n}`,
    menuOpen: (n: string) => `Turn on messages from ${n}`,
    menuRemove: 'Remove friend',
    menuReport: 'Report',
    del: 'Delete message',
    cancel: 'Cancel',
    note: 'If you remove this friend, the chat is deleted on both sides.',
    err: {
      not_friend: "You're no longer friends.",
      you_closed: 'You turned off messages from this person. Turn them on first.',
      closed: "This person isn't taking messages right now.",
      not_now: "🔄 Your friend's moment changed, so this message no longer fits. Messages refreshed.",
      limit: "You've used today's messages.",
      need_moment: '⚡ Pick your moment first to start a chat.',
      network: 'No connection, try again a bit later.',
    } as Record<FmsgSendError, string>,
  },
};

type Props = {
  visible: boolean;
  lang: Lang;
  friend: Friend | null;
  topInset: number;
  bottomInset: number;
  myActivityId: string | null;
  activityInfo: (id: string) => ActivityInfo | null;
  onClose: () => void;
  onPickActivity: (id: string) => void;
  onAsk: (f: Friend) => void;
  onRemove: (f: Friend) => void;
  onReport: (f: Friend) => void;
  suggestKey?: string | null; // 1.6.4n: "Arkadaşın şu an …" bildiriminden gelen hazır mesaj
  openGames?: boolean; // 1.6.5l: Arkadaşlar'daki 🎮 ile açılınca oyun seçenekleri açık gelir
  onGoNow?: () => void; // 1.6.5o: "Önce anını seç" → Şu An sekmesi
};

function istanbulDay(iso: string): string {
  return new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(0, 10);
}
function clockOf(iso: string): string {
  return new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(11, 16);
}

// 1.6.6i: "Daha fazla" ekranının kategorileri (emoji klavyesi gibi). kind: katalogdaki tür, lib: depo kategorisi (friend_msg_catalog.cat)
const CATS: { id: string; emoji: string; tr: string; en: string; kind?: FmsgKind; lib?: string }[] = [
  { id: 'meet', emoji: '🙋', tr: 'Tanışma', en: 'Get to know', lib: 'Tanışma' }, // 164k: tanışma kutusu (en başta)
  { id: 'together', emoji: '🤝', tr: 'Birlikte', en: 'Together', kind: 'together' },
  { id: 'hello', emoji: '👋', tr: 'Selam', en: 'Hello', kind: 'hello', lib: 'Selam ve veda' },
  { id: 'check', emoji: '😊', tr: 'Hal hatır', en: 'Check in', kind: 'check', lib: 'Hal hatır' },
  { id: 'cong', emoji: '🎉', tr: 'Tebrik', en: 'Congrats', lib: 'Tebrik ve kutlama' },
  { id: 'support', emoji: '🫂', tr: 'Destek', en: 'Support', kind: 'support', lib: 'Destek ve teselli' },
  { id: 'fun', emoji: '😂', tr: 'Şaka', en: 'Fun', lib: 'Şaka ve takılma' },
  { id: 'poll', emoji: '🗳️', tr: 'Anket', en: 'Polls', lib: 'Mini anketler' },
  { id: 'react', emoji: '😮', tr: 'Tepki', en: 'Reactions', lib: 'Tepkiler' },
  { id: 'feel', emoji: '💭', tr: 'Duygu', en: 'Feelings', lib: 'Duygular' },
  { id: 'school', emoji: '📚', tr: 'Okul', en: 'School', lib: 'Okul ve sınav' },
  { id: 'work', emoji: '💼', tr: 'İş', en: 'Work', lib: 'İş' },
  { id: 'food', emoji: '🍕', tr: 'Yemek', en: 'Food', lib: 'Yemek ve içecek' },
  { id: 'sport', emoji: '🏃', tr: 'Spor', en: 'Sports', lib: 'Spor ve sağlık' },
  { id: 'media', emoji: '🎬', tr: 'Dizi/film', en: 'Shows', lib: 'Dizi, film, müzik, oyun' },
  { id: 'game', emoji: '🎮', tr: 'Oyun', en: 'Games', lib: 'Şu An ve oyunlar' },
  { id: 'time', emoji: '⏰', tr: 'Müsaitlik', en: 'Free?', lib: 'Zaman ve müsaitlik' },
  { id: 'thanks', emoji: '🙏', tr: 'Teşekkür', en: 'Thanks', lib: 'Teşekkür ve özür' },
  { id: 'friend', emoji: '🤗', tr: 'Arkadaşlık', en: 'Friendship', lib: 'Arkadaşlık' },
  { id: 'motiv', emoji: '🚀', tr: 'Motivasyon', en: 'Motivation', lib: 'Motivasyon' },
  { id: 'weekend', emoji: '🛋️', tr: 'Hafta sonu', en: 'Weekend', lib: 'Hafta sonu' },
  { id: 'routine', emoji: '⏳', tr: 'Rutin', en: 'Routine', lib: 'Günlük rutin' },
  { id: 'hobby', emoji: '🎨', tr: 'Hobi', en: 'Hobbies', lib: 'Hobiler' },
  { id: 'pets', emoji: '🐾', tr: 'Hayvan', en: 'Pets', lib: 'Evcil hayvanlar' },
  { id: 'tech', emoji: '📱', tr: 'Teknoloji', en: 'Tech', lib: 'Teknoloji' },
  { id: 'days', emoji: '🎊', tr: 'Özel gün', en: 'Occasions', lib: 'Özel günler' },
  { id: 'weather', emoji: '🌦️', tr: 'Hava', en: 'Weather', lib: 'Hava ve mevsim' },
];

export function FriendChat(p: Props) {
  const { visible, lang, friend } = p;
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const tr = (lang as string) === 'tr';
  const [cat, setCat] = useState<FmsgDef[]>([]);
  const [media, setMedia] = useState<FriendsMedia | null>(null); // 1.6.8f
  const [th, setTh] = useState<FmsgThread | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [momentNudge, setMomentNudge] = useState(false); // 1.6.6w
  const [tab, setTab] = useState<string>('now'); // 1.6.6i: 'now' | kategori id | 'search'
  const [moreOpen, setMoreOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState(false); // 1.6.9z: Arkadaş kartı
  const [picker, setPicker] = useState<{ mode: 'music' | 'watch'; replyTo: number | null } | null>(null); // 1.7.0a
  const [, setDefTick] = useState(0);
  useEffect(() => onFmsgDefsChanged(() => setDefTick((x) => x + 1)), []);
  // 1.6.6h: mesaj deposu araması
  const [q, setQ] = useState('');
  const missLogged = useRef(new Set<string>());
  // 1.6.6e: "Aradığın mesajı bulamadın mı?" ipucu (seçiciyi mesajsız kapatmak 7 günde 2. kez olunca, haftada en fazla 1)
  const pickerSent = useRef(false);
  const matchLogged = useRef(false);
  const [showMiss, setShowMiss] = useState(false);
  const [matchHidden, setMatchHidden] = useState(true); // 1.6.6f: an eşleşmesi kartı (çift başına günde 1)
  const [missDone, setMissDone] = useState(false);
  async function pickerClosedNoSend() {
    track('chat_picker_close', { sent: false });
    try {
      const raw = await AsyncStorage.getItem('chat_miss_v1');
      const st = raw ? JSON.parse(raw) : { ts: [], shown: 0, answered: 0 };
      const now = Date.now();
      st.ts = [...(st.ts || []).filter((x: number) => now - x < 7 * 86400000), now];
      const can = st.ts.length >= 2 && now - (st.shown || 0) > 7 * 86400000 && now - (st.answered || 0) > 30 * 86400000;
      if (can) {
        st.shown = now;
        setMissDone(false);
        setShowMiss(true);
      }
      await AsyncStorage.setItem('chat_miss_v1', JSON.stringify(st));
    } catch {}
  }
  async function answerMiss(topic: string) {
    track('chat_missing', { topic });
    setMissDone(true);
    setTimeout(() => setShowMiss(false), 1800);
    try {
      const raw = await AsyncStorage.getItem('chat_miss_v1');
      const st = raw ? JSON.parse(raw) : { ts: [] };
      st.answered = Date.now();
      await AsyncStorage.setItem('chat_miss_v1', JSON.stringify(st));
    } catch {}
  } // 1.6.4v: tüm mesajlar alt alanda açılır (kaydırmadan görülsün diye çip çip)
  const winH = useWindowDimensions().height;
  const [sugUsed, setSugUsed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0); // 1.6.4b: mesaj gönderince bildirim sorusu
  const [menu, setMenu] = useState(false);
  const [sheetFor, setSheetFor] = useState<FmsgItem | null>(null);
  const [giftOpen, setGiftOpen] = useState<GiftSrc | null>(null); // 164f: Hediye et
  const scroll = useRef<ScrollView>(null);
  const alive = useRef(true);
  // 1.6.5h: oyunlar
  const [games, setGames] = useState<GamesState | null>(null);
  const [gameMenu, setGameMenu] = useState(false);
  const [gameBusy, setGameBusy] = useState<GameKind | null>(null);
  const [gameMsg, setGameMsg] = useState<string | null>(null);
  const [levelUp, setLevelUp] = useState<string | null>(null);
  const [gameNudge, setGameNudge] = useState(false); // 1.6.5r: davet gidince bildirim sorusu
  // 1.6.9f: biten oyunlar "Kapat" ile sohbetten kalkar (yalnız bu cihazda)
  const [closedGames, setClosedGames] = useState<number[]>([]);
  useEffect(() => {
    AsyncStorage.getItem('games_closed_v1')
      .then((raw) => {
        const v = raw ? JSON.parse(raw) : [];
        if (Array.isArray(v)) setClosedGames(v.filter((x) => typeof x === 'number'));
      })
      .catch(() => {});
  }, []);
  const closeGame = useCallback((id: number) => {
    setClosedGames((prev) => {
      const next = [...prev.filter((x) => x !== id), id].slice(-200);
      AsyncStorage.setItem('games_closed_v1', JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);
  // 1.6.5n: destek sohbeti
  const [sup, setSup] = useState<SupportState | null>(null);
  const [supText, setSupText] = useState('');
  const [supBusy, setSupBusy] = useState(false);
  const loadSupport = useCallback(async () => {
    if (!friend) return;
    const s = await getSupportState(friend.id);
    if (alive.current) setSup(s);
  }, [friend]);
  const loadGames = useCallback(async () => {
    if (!friend || friend.official) return;
    const g = await getGames(friend.id);
    if (alive.current && g) {
      setGames(g);
      // 1.6.5h: seviye atladıysa bir kez kutla (sadece kendisi görür)
      try {
        const raw = await AsyncStorage.getItem('game_levels_v1');
        const prev: Record<string, number> = raw ? JSON.parse(raw) : {};
        let msg: string | null = null;
        (['rps', 'xox', 'num'] as GameKind[]).forEach((k) => {
          const now = levelOf(Number(g.levels[k]) || 0).idx;
          const before = typeof prev[k] === 'number' ? prev[k] : now;
          if (now > before && now >= 0) {
            const L = LEVELS[now];
            msg = (lang as string) === 'tr' ? `🎉 ${GAME_META[k].tr} ${L.emoji} ${L.tr} oldun!` : `🎉 You're now ${GAME_META[k].en} ${L.emoji} ${L.en}!`;
          }
          prev[k] = now;
        });
        await AsyncStorage.setItem('game_levels_v1', JSON.stringify(prev));
        if (msg && alive.current) setLevelUp(msg);
      } catch {}
    }
  }, [friend, lang]);

  const reload = useCallback(async () => {
    if (!friend) return;
    const t = await getFriendThread(friend.id);
    if (!alive.current) return;
    if (t) setTh(t);
  }, [friend]);

  useEffect(() => {
    alive.current = true;
    if (!visible || !friend) return;
    setTh(null);
    setErr(null);
    setMenu(false);
    setSugUsed(false);
    setSheetFor(null);
    setMoreOpen(false);
    setShowMiss(false);
    setMomentNudge(false);
    setMatchHidden(true);
    {
      const mk = `match_${friend.id}_${new Date().toISOString().slice(0, 10)}`;
      AsyncStorage.getItem(mk)
        .then((v) => {
          if (alive.current && v !== '1') setMatchHidden(false);
        })
        .catch(() => {});
    }
    setGames(null);
    setGameMenu(!!p.openGames && !friend.official);
    setGameMsg(null);
    setSup(null);
    setSupText('');
    setGameNudge(false);
    setLoading(true);
    loadGames();
    loadSupport();
    Promise.all([loadFmsgCatalog(), getFriendThread(friend.id)]).then(([c, t]) => {
      if (!alive.current) return;
      setCat(c);
      setTh(t);
      setLoading(false);
      // 1.6.6j: mesaj deposu arkada (önbellekten hızlı) gelir
      loadFmsgLib().then((all) => {
        if (alive.current && all.length) setCat([...all]);
      });
    });
    // 1.6.4c: sohbet açıldı, okunmadı sayısı sıfırlansın
    const fid = friend.id;
    markThreadSeen(fid).then(() => notifyInboxChanged());
    // 1.6.6u: bu kişiden bildirim gelince banner yerine sohbet anında yenilenir
    setOpenChatFriend(fid);
    const offPush = onChatPush((id) => {
      if (id !== fid) return;
      reload().then(() => markThreadSeen(fid));
      loadGames();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        reload().then(() => markThreadSeen(fid));
        loadGames();
        loadSupport();
      }
    });
    return () => {
      alive.current = false;
      sub.remove();
      offPush();
      setOpenChatFriend(null);
      markThreadSeen(fid).then(() => notifyInboxChanged()); // açıkken gelenler de okunmuş sayılsın
    };
  }, [visible, friend, reload, loadGames, loadSupport]);

  // 1.6.5n: destek sohbeti açıkken yazışma canlı kalsın (6 sn)
  const supOpen = !!sup?.open;
  useEffect(() => {
    if (!visible || !friend || !supOpen) return;
    const fid = friend.id;
    const t = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      reload().then(() => markThreadSeen(fid));
      loadSupport();
    }, 6000);
    return () => clearInterval(t);
  }, [visible, friend, supOpen, reload, loadSupport]);

  // 164n: sohbet açık dururken arkadaşın anı ve saat değişebilir; mesaj listesi 45 sn'de bir tazelenir
  useEffect(() => {
    if (!visible || !friend || friend.official || supOpen) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') reload();
    }, 45000);
    return () => clearInterval(t);
  }, [visible, friend, supOpen, reload]);

  // 1.6.5h: açık oyun varken tahta canlı kalsın (4 sn), yoksa seyrek (20 sn)
  const liveGame = !!games?.games.some((g) => g.status === 'invited' || g.status === 'active');
  useEffect(() => {
    if (!visible || !friend || friend.official) return;
    const t = setInterval(() => {
      if (AppState.currentState === 'active') loadGames();
    }, liveGame ? 4000 : 20000);
    return () => clearInterval(t);
  }, [visible, friend, liveGame, loadGames]);

  async function startGame(k: GameKind) {
    if (!friend || gameBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setGameBusy(k);
    setGameMsg(null);
    const r = await inviteGame(friend.id, k);
    setGameBusy(null);
    track('game_invite', { kind: k, ok: r.ok, error: r.ok ? null : r.error });
    if (!r.ok) {
      setGameMsg(
        r.error === 'no_moment'
          ? tr
            ? '⚡ Oyun daveti için önce bugün bir an seçmelisin.'
            : '⚡ Pick a moment today first.'
          : r.error === 'daily'
            ? tr
              ? 'Bugünkü 6 oyun davetini kullandın. Yarın yine!'
              : "You've used today's 6 invites."
            : tr
              ? 'Bağlantı yok, tekrar dene.'
              : 'No connection, try again.'
      );
      return;
    }
    setGameMenu(false);
    setGameNudge(true);
    await loadGames();
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250);
  }

  // 1.6.6h: arama sonucu sayısı (metin yok) ve sonuçsuz kelime (kişiye bağlanmadan) — yazmayı bitirince bir kez
  useEffect(() => {
    const v = q.trim();
    if (v.length < 2 || !moreOpen) return;
    const t = setTimeout(() => {
      const fAct = th ? th.activity : friend?.activityId ?? null;
      const n = searchFmsg(cat, fmsgAvailable(cat, fAct), v).length;
      track('chat_search', { hits: n });
      if (!n && !missLogged.current.has(v.toLocaleLowerCase('tr-TR'))) {
        missLogged.current.add(v.toLocaleLowerCase('tr-TR'));
        logSearchMiss(v);
      }
    }, 1400);
    return () => clearTimeout(t);
  }, [q, moreOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // 1.6.8f: arkadaşın izlediği / dinlediği (açtıysa)
  useEffect(() => {
    if (!friend) return;
    let alive = true;
    getFriendsMedia()
      .then((m) => alive && setMedia(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [friend?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!friend) return null;
  const f = friend;
  const name = th?.name || f.name;
  const actId = th ? th.activity : f.activityId;
  const info = actId ? p.activityInfo(actId) : null;
  const label = (o: { tr: string; en: string }) => (tr ? o.tr : o.en);
  const left = th ? Math.max(0, th.limit - th.sentToday) : 0;
  const avail = fmsgAvailable(cat, actId);
  // 1.6.4n: bildirimden gelen hazır mesaj (gönderilebiliyorsa)
  const sugDef =
    p.suggestKey && th && left > 0 && !th.closedByMe && !th.closedByThem
      ? avail.find((d) => d.key === p.suggestKey) ?? (p.suggestKey === 'c_how' ? null : avail.find((d) => d.key === 'c_how') ?? null)
      : null;
  const kinds = (['check', 'together', 'support', 'hello'] as FmsgKind[]).filter((k) => cat.some((d) => d.kind === k));
  const qOn = q.trim().length >= 2;
  const found = qOn ? searchFmsg(cat, avail, q) : [];

  // 1.6.4s: alt alandaki en fazla 3 öneri: bildirimden gelen, cevaba tepki, arkadaşın anına uyan, saate uyan, genel
  const todayKey = istanbulDay(new Date().toISOString());
  const sentToday = new Set((th?.msgs ?? []).filter((x) => x.mine && istanbulDay(x.at) === todayKey).map((x) => x.key));
  // 1.6.4w: genel sorular (nasılsın, günün nasıl geçti…) bu arkadaşa son 2 günde sorulduysa öneride geri plana düşer
  const GENERIC = new Set(['c_how', 'c_day', 'h_hi', 'c_what', 'c_mood', 'c_morning', 'h_gm', 'h_evening', 'h_noon']);
  const since48 = Date.now() - 48 * 3600 * 1000;
  const recentMine = new Set((th?.msgs ?? []).filter((x) => x.mine && Date.parse(x.at) > since48).map((x) => x.key));
  const pool = avail.filter((d) => !sentToday.has(d.key) && !(GENERIC.has(d.key) && recentMine.has(d.key)));
  const poolAll = avail.filter((d) => !sentToday.has(d.key));
  const quick: FmsgDef[] = [];
  const addQ = (d: FmsgDef | null | undefined) => {
    if (d && quick.length < 3 && !quick.some((q) => q.key === d.key)) quick.push(d);
  };
  if (sugDef && !sugUsed) addQ(sugDef);
  const lastMsg = th?.msgs.length ? th.msgs[th.msgs.length - 1] : null;
  if (lastMsg && lastMsg.mine && lastMsg.reply) {
    // 1.6.4w: cevabın havasına göre devam: kötü gidiyorsa destek, iyiyse sevinç, değilse "ben de"
    const rdef = fmsgDef(lastMsg.key)?.replies.find((r) => r.key === lastMsg.reply);
    const tone = rdef?.tone ?? null;
    // 1.6.6f: dallanan akış: cevaba özel devam mesajları önce
    // 164n: devam mesajı da şu an gönderilebilir olmalı (arkadaşın anı / saat); değilse sunucu "şu an gönderilemiyor" der
    (rdef?.next ?? []).forEach((k) =>
      addQ(cat.find((d) => d.key === k && !sentToday.has(k) && (isLibMsg(d) || avail.some((x) => x.key === k))))
    );
    if (tone === 'neg') {
      addQ(pool.find((d) => d.key === 'r_ok'));
      addQ(pool.find((d) => d.key === 'r_distract'));
    } else if (tone === 'pos') addQ(pool.find((d) => d.key === 'r_glad'));
    else addQ(pool.find((d) => d.key === 'r_same'));
  }
  if (actId) {
    // 1.6.4v: arkadaşın anına uyanlardan her türden birer tane: önce hal hatır, sonra destek, sonra aynı anda
    const fit = pool.filter((d) => !!d.forActs && d.forActs.includes(actId));
    for (const k of ['check', 'support', 'together'] as FmsgKind[]) addQ(fit.find((d) => d.kind === k));
    fit.forEach(addQ);
  }
  else addQ(pool.find((d) => d.key === 'c_what'));
  pool.filter((d) => d.fromH !== null || !!d.dows).forEach(addQ);
  addQ(pool.find((d) => d.key === 'c_how'));
  addQ(pool.find((d) => d.key === 'h_hi'));
  // hiçbir şey kalmadıysa genel sorular yine de çıksın
  if (!quick.length) {
    addQ(poolAll.find((d) => d.key === 'c_how'));
    addQ(poolAll.find((d) => d.key === 'h_hi'));
  }

  // 1.6.6i: kategori sekmeleri. Katalogdaki şu an gönderilebilenler (tür) + depo mesajları (kategori) birleşir.
  const libAll = cat.filter(isLibMsg);
  const catTabs = CATS.map((c) => ({
    ...c,
    items: [...(c.kind ? avail.filter((d) => d.kind === c.kind && !isLibMsg(d)) : []), ...(c.lib ? libAll.filter((d) => d.cat === c.lib) : [])],
  })).filter((c) => c.items.length > 0);
  const nowItems: FmsgDef[] = [];
  const addNow = (d: FmsgDef | null | undefined) => {
    if (d && nowItems.length < 10 && !sentToday.has(d.key) && !nowItems.some((x) => x.key === d.key)) nowItems.push(d);
  };
  quick.forEach(addNow);
  if (actId) avail.filter((d) => !!d.forActs && d.forActs.includes(actId)).forEach(addNow);
  avail.filter((d) => d.fromH !== null || !!d.dows).forEach(addNow);
  avail.filter((d) => d.kind === 'check' || d.kind === 'support').forEach(addNow);
  avail.forEach(addNow);
  const tabItems = tab === 'now' ? nowItems : tab === 'search' ? found : catTabs.find((c) => c.id === tab)?.items ?? [];

  async function send(d: FmsgDef) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setErr(null);
    setBusy(`s${d.key}`);
    const r = await sendFriendMsg(f.id, d.key);
    pickerSent.current = true;
    setBusy(null);
    if (!alive.current) return;
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setErr(tx.err[r.error]);
      reload();
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setNudge((n) => (n ? n : 1));
    await reload();
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  }

  // 1.6.5n: destek sohbeti
  async function supSend() {
    const txt = supText.trim();
    if (!txt || supBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSupBusy(true);
    setErr(null);
    const r = await sendSupportMsg(f.id, txt);
    setSupBusy(false);
    if (!alive.current) return;
    if (!r.ok) {
      setErr(
        r.error === 'closed'
          ? tr
            ? 'Destek sohbeti kapandı.'
            : 'The support chat is closed.'
          : r.error === 'limit'
            ? tr
              ? 'Bu destek sohbetinde mesaj hakkın doldu.'
              : "You've used your messages in this support chat."
            : r.error === 'long'
              ? tr
                ? 'Mesaj en fazla 500 karakter olabilir.'
                : 'Messages can be up to 500 characters.'
              : tx.err.network
      );
      loadSupport();
      return;
    }
    setSupText('');
    await Promise.all([reload(), loadSupport()]);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  }
  async function supToggle(open: boolean) {
    if (supBusy) return;
    Haptics.selectionAsync().catch(() => {});
    setSupBusy(true);
    const ok = open ? await openSupport(f.id) : await closeSupport(f.id);
    setSupBusy(false);
    if (!ok) setErr(tx.err.network);
    loadSupport();
  }
  function askCloseSupport() {
    Alert.alert(tr ? 'Destek sohbeti kapatılsın mı?' : 'Close the support chat?', tr ? `${name} artık serbest yazamayacak.` : `${name} won't be able to write freely anymore.`, [
      { text: tr ? 'Vazgeç' : 'Cancel', style: 'cancel' },
      { text: tr ? 'Kapat' : 'Close', style: 'destructive', onPress: () => supToggle(false) },
    ]);
  }
  // 1.6.5o: bugün an seçmeden YENİ sohbet başlatılmaz. Bugün yazışma olduysa (devam eden sohbet) serbest;
  // gelen mesajlara cevap ve tepki her zaman serbest (mesaj listesinde).
  const ongoingToday = (th?.msgs ?? []).some(
    (x) => istanbulDay(x.at) === todayKey || (!!x.repliedAt && istanbulDay(x.repliedAt) === todayKey)
  );
  const needMoment = !!th && !th.pickedToday && !f.official && !sup?.open && !ongoingToday && !!p.onGoNow && !th.closedByMe && !th.closedByThem;
  function goPickMoment() {
    Haptics.selectionAsync().catch(() => {});
    track('chat_gate', { action: 'pick' });
    setReturnChatAfterPick(f.id);
    p.onClose();
    setTimeout(() => p.onGoNow?.(), 350);
  }
  const supHours = sup?.expiresAt ? Math.max(1, Math.ceil((Date.parse(sup.expiresAt) - Date.now()) / 3600000)) : 0;

  async function reply(m: FmsgItem, key: string) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(`r${m.id}`);
    const r = await replyFriendMsg(m.id, key);
    setBusy(null);
    if (!alive.current) return;
    if (!r.ok) {
      setErr(tx.err.network);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // 164f: hediyeye "Sıra bende" → karşı tarafın anına uygun hediye ekranı açılır
    if (key === 'turn' && fmsgDef(m.key)?.kind === 'gift' && !f.official) {
      await reload();
      if (alive.current) setGiftOpen('turn');
      return;
    }
    // 1.6.6w: cevap serbest; bugün an seçmediyse nazik hatırlatma (tek dokunuşla Şu An'a)
    if (th && !th.pickedToday && !f.official && p.onGoNow && !r.pick) setMomentNudge(true);
    if (r.pick) {
      // "Birlikte yapalım"a evet: senin anın seçilir
      p.onClose();
      setTimeout(() => p.onPickActivity(r.pick!), 350);
      return;
    }
    await reload();
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80); // "Sen de sor" görünsün
  }

  // Hangi mesajla karşılık verilir: hal hatır soruları aynısıyla, "Selam" → "Bugün nasılsın?"
  function askBackFor(d: FmsgDef): FmsgDef | null {
    if (d.kind === 'check') return d;
    if (d.kind === 'hello') return fmsgDef('c_how');
    return null;
  }

  async function react(m: FmsgItem, emoji: string) {
    setSheetFor(null);
    Haptics.selectionAsync().catch(() => {});
    const cur = m.mine ? m.reactOnReply : m.reactOnMsg;
    const ok = await reactFriendMsg(m.id, cur === emoji ? null : emoji);
    if (ok) reload();
  }

  async function del(m: FmsgItem) {
    setSheetFor(null);
    const ok = await deleteFriendMsg(m.id);
    if (ok) reload();
  }

  async function toggleOpen(open: boolean) {
    setMenu(false);
    Haptics.selectionAsync().catch(() => {});
    const ok = await setFriendMsgsOpen(f.id, open);
    if (ok) reload();
    else setErr(tx.err.network);
  }

  // Günlere göre
  const today = istanbulDay(new Date().toISOString());
  const yest = istanbulDay(new Date(Date.now() - 86400000).toISOString());
  const dayName = (d: string) => (d === today ? tx.today : d === yest ? tx.yesterday : d.split('-').reverse().join('.'));
  let lastDay = '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent>
      {/* 1.6.5h: Sayı Tut'ta klavye açılınca kart görünür kalsın */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, { paddingTop: p.topInset }]}>
        <View style={styles.head}>
          <Pressable onPress={p.onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri">
            <Ionicons name="chevron-back" size={26} color={NAVY} />
          </Pressable>
          {/* 1.6.9z: başlığa dokununca Arkadaş kartı */}
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setCardOpen(true);
            }}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 }}
            accessibilityRole="button"
            accessibilityLabel={tr ? `${name} kartı` : `${name} card`}
          >
          <Avatar name={name} uid={f.id} />
          <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
              {f.official ? <Text style={styles.official}>{tr ? '  ✓ resmi' : '  ✓ official'}</Text> : null}
              <Text style={styles.nameArrow}>{'  ›'}</Text>
            </Text>
            {info ? (
              <View style={styles.statusRow}>
                <View style={styles.dot} />
                <info.Icon size={14} color={info.fg} weight="duotone" />
                <Text style={[styles.status, { flexShrink: 1 }]} numberOfLines={2}>
                  {info.name}
                </Text>
              </View>
            ) : (
              <Text style={styles.statusMuted}>{tx.noMoment}</Text>
            )}
            {(() => {
              const ml = mediaLine(media, f.id, tr);
              return ml ? (
                <Text style={styles.status} numberOfLines={1}>
                  {ml.text}
                  {ml.same ? `  ${ml.same}` : ''}
                </Text>
              ) : null;
            })()}
            {/* 1.6.9q: arkadaş açtıysa şehir / durum */}
            {!f.official ? <FriendMetaLine friendId={f.id} lang={lang} /> : null}
          </View>
          </Pressable>
          {/* 164f: arkadaşın anına uygun hediye varsa hediye butonu */}
          {!f.official && !th?.closedByMe && !th?.closedByThem && giftsFor(cat, actId).length > 0 ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setGiftOpen('chat');
              }}
              style={({ pressed }) => [styles.playRound, styles.giftRound, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={tr ? 'Hediye et' : 'Send a gift'}
            >
              <Text style={styles.playRoundText}>🎁</Text>
            </Pressable>
          ) : null}
          {/* 1.6.5l: her zaman görünen oyun butonu */}
          {!f.official ? (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setMoreOpen(false);
                setGameMsg(null);
                setGameMenu((v) => !v);
                loadGames();
              }}
              style={({ pressed }) => [styles.playRound, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityLabel={tr ? 'Oyna' : 'Play'}
            >
              <Text style={styles.playRoundText}>🎮</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setMenu(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Menü">
            <Ionicons name="ellipsis-horizontal" size={22} color={NAVY} />
          </Pressable>
        </View>

        {giftOpen ? (
          <GiftSheet
            visible
            lang={lang}
            friendId={f.id}
            friendName={f.name}
            activityId={actId}
            activityLabel={info ? info.name : null}
            src={giftOpen}
            onClose={() => setGiftOpen(null)}
            onSent={() => {
              reload();
              setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 300);
            }}
          />
        ) : null}
        <MediaPicker
          visible={!!picker}
          lang={lang}
          initial={picker?.mode ?? 'music'}
          onClose={() => setPicker(null)}
          onPick={async (key) => {
            const replyTo = picker?.replyTo ?? null;
            setPicker(null);
            setMoreOpen(false);
            const d = fmsgDef(key);
            if (!d) return;
            track('chat_media_send', { kind: key.startsWith('m:a:') ? 'artist' : 'title', reply: !!replyTo });
            await send(d);
            if (replyTo) {
              await replyFriendMsg(replyTo, 'u_media');
              reload();
            }
          }}
        />
        {cardOpen ? (
          <FriendCard
            friend={f}
            lang={lang}
            activityInfo={p.activityInfo}
            onClose={() => setCardOpen(false)}
            onMessage={() => setCardOpen(false)}
            onPlay={() => {
              setCardOpen(false);
              setMoreOpen(false);
              setGameMsg(null);
              setGameMenu(true);
              loadGames();
            }}
          />
        ) : null}
        {(() => {
          // 1.6.6f: An eşleşmesi: ikiniz de şu an aynı andaysanız (ruh hali anları hariç; eşleşme yoksa hiçbir şey görünmez)
          const MOOD = new Set(['happy', 'calm', 'hurt', 'angry', 'bored', 'procrastinating', 'nothing', 'sick', 'money', 'sleep']);
          const match = !matchHidden && !!actId && actId === p.myActivityId && !MOOD.has(actId) && !f.official && !!th && !th.closedByMe && !th.closedByThem;
          if (!match || !info) return null;
          const hide = () => {
            setMatchHidden(true);
            AsyncStorage.setItem(`match_${f.id}_${new Date().toISOString().slice(0, 10)}`, '1').catch(() => {});
          };
          const sugg = left > 0 ? avail.filter((d) => d.forActs && d.forActs.includes(actId) && !sentToday.has(d.key)).slice(0, 3) : [];
          if (!matchLogged.current) {
            matchLogged.current = true;
            track('moment_match_show', { act: actId });
          }
          return (
            <View style={styles.matchCard}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <info.Icon size={18} color={info.fg} weight="duotone" />
                <Text style={styles.matchTitle} numberOfLines={2}>
                  {tr ? `İkiniz de şu an: ${info.name}` : `You're both: ${info.name}`}
                </Text>
                <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
                  <Ionicons name="close" size={16} color="#7A7F94" />
                </Pressable>
              </View>
              <View style={styles.matchRow}>
                {sugg.map((d) => (
                  <Pressable
                    key={d.key}
                    onPress={() => {
                      track('moment_match_act', { kind: 'msg' });
                      hide();
                      send(d);
                    }}
                    disabled={busy !== null}
                    style={styles.matchChip}
                    accessibilityRole="button"
                  >
                    <Text style={styles.matchChipText} numberOfLines={1}>{`${d.emoji} ${label(d)}`}</Text>
                  </Pressable>
                ))}
                <Pressable
                  onPress={() => {
                    track('moment_match_act', { kind: 'game' });
                    hide();
                    setMoreOpen(false);
                    setGameMenu(true);
                  }}
                  style={[styles.matchChip, { backgroundColor: '#EEF2FF' }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.matchChipText}>{tr ? '🎮 Oyun' : '🎮 Play'}</Text>
                </Pressable>
              </View>
            </View>
          );
        })()}
        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.msgs}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          {loading ? <ActivityIndicator color={NAVY} style={{ marginTop: 40 }} /> : null}
          {!loading && th && th.msgs.length === 0 ? <Text style={styles.empty}>{tx.empty(name)}</Text> : null}
          {(th?.msgs ?? []).map((m) => {
            // 1.6.5n: destek sohbetinde serbest yazılan mesaj
            if (m.key === 'free') {
              const fday = istanbulDay(m.at);
              const fsep = fday !== lastDay ? <Text style={styles.day}>{dayName(fday)}</Text> : null;
              lastDay = fday;
              return (
                <View key={m.id}>
                  {fsep}
                  <View style={[styles.row, m.mine ? styles.rowMe : styles.rowThem]}>
                    <View style={[styles.bubble, m.mine ? styles.me : styles.them]}>
                      <Text style={[styles.bText, m.mine && { color: '#ffffff' }]} selectable>
                        {m.body ?? ''}
                      </Text>
                      <Text style={[styles.time, m.mine && { color: '#AFC0DA' }]}>{clockOf(m.at)}</Text>
                    </View>
                  </View>
                </View>
              );
            }
            const d = fmsgDef(m.key);
            if (!d) return null;
            const day = istanbulDay(m.at);
            const sep = day !== lastDay ? <Text style={styles.day}>{dayName(day)}</Text> : null;
            lastDay = day;
            const rep = m.reply && m.reply !== 'u_media' ? d.replies.find((x) => x.key === m.reply) : null;
            const pickInfo = d.kind === 'together' && m.reply === 'yes' && d.pick ? p.activityInfo(d.pick) : null;
            const bothNow = !!pickInfo && actId === d.pick && p.myActivityId === d.pick && day === today;
            const iCanJoin = !!pickInfo && m.mine && actId === d.pick && p.myActivityId !== d.pick && day === today;
            // 1.6.4j: hal hatır sorusuna cevap verdiysen "Sen de sor" (aynı soru ona gider)
            const back = !m.mine && m.reply && day === today ? askBackFor(d) : null;
            const backShown =
              !!back &&
              left > 0 &&
              !th?.closedByMe &&
              !th?.closedByThem &&
              (avail.some((x) => x.key === back.key) || (isLibMsg(back) && back.cat === 'Tanışma')) && // 164k: tanışma sorularında "Sen de sor"

              !(th?.msgs ?? []).some((x) => x.mine && x.key === back.key && x.id > m.id);
            // 1.6.4s: soru kimin yazdığı tarafta, cevap karşı tarafta ayrı balon (üstünde hangi soruya cevap olduğu)
            return (
              <View key={m.id}>
                {sep}
                <View style={[styles.row, m.mine ? styles.rowMe : styles.rowThem, !!m.reactOnMsg && { marginBottom: 14 }]}>
                  <Pressable
                    onLongPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSheetFor(m);
                    }}
                    delayLongPress={300}
                    style={[styles.bubble, m.mine ? styles.me : styles.them, d.kind === 'gift' && !m.mine && styles.giftBubble]}
                    accessibilityRole="button"
                  >
                    {d.kind === 'gift' ? (
                      <GiftCardBody
                        emoji={d.emoji}
                        title={giftName(d, tr)}
                        media={m.body && m.body.startsWith('m:') ? mediaInfo(m.body)?.name ?? null : null}
                        text={label(d)}
                        mine={m.mine}
                        fresh={Date.now() - Date.parse(m.at) < 10 * 60 * 1000}
                      />
                    ) : (
                      <Text style={[styles.bText, m.mine && { color: '#ffffff' }]}>{`${d.emoji} ${label(d)}`}</Text>
                    )}
                    <Text style={[styles.time, m.mine && { color: '#AFC0DA' }]}>
                      {clockOf(m.at)}
                      {m.auto && m.mine ? (tr ? '  ·  🤖 otomatik' : '  ·  🤖 automatic') : ''}
                    </Text>
                    {m.reactOnMsg ? (
                      <View style={[styles.rx, m.mine ? { right: 10 } : { left: 10 }]}>
                        <PopEmoji e={m.reactOnMsg} />
                      </View>
                    ) : null}
                  </Pressable>
                </View>
                {m.key.startsWith('m:') && mediaInfo(m.key) ? (
                  <MediaLinks name={mediaInfo(m.key)!.name} kind={mediaInfo(m.key)!.kind} mine={m.mine} lang={lang} />
                ) : null}
                {rep ? (
                  <View style={[styles.row, m.mine ? styles.rowThem : styles.rowMe, !!m.reactOnReply && { marginBottom: 14 }]}>
                    <Pressable
                      onLongPress={
                        m.mine
                          ? () => {
                              Haptics.selectionAsync().catch(() => {});
                              setSheetFor(m);
                            }
                          : undefined
                      }
                      delayLongPress={300}
                      style={[styles.bubble, m.mine ? styles.them : styles.me]}
                      accessibilityRole="button"
                    >
                      <View style={[styles.quote, !m.mine && styles.quoteMe]}>
                        <Text style={[styles.quoteText, !m.mine && { color: '#F4D2B5' }]} numberOfLines={1}>
                          {label(d)}
                        </Text>
                      </View>
                      <Text style={[styles.bText, !m.mine && { color: '#ffffff' }]}>{label(rep)}</Text>
                      <Text style={[styles.time, !m.mine && { color: '#AFC0DA' }]}>{m.repliedAt ? clockOf(m.repliedAt) : ''}</Text>
                      {m.reactOnReply ? (
                        <View style={[styles.rx, m.mine ? { left: 10 } : { right: 10 }]}>
                          <PopEmoji e={m.reactOnReply} />
                        </View>
                      ) : null}
                    </Pressable>
                  </View>
                ) : null}
                {/* 1.6.4y: sık sorulan soruya sistem zaten cevap verdi; CEVAPLA çıkmaz */}
                {!m.mine && !m.reply && d.kind !== 'faq' ? (
                  <View style={styles.ansWrap}>
                    <Text style={styles.ansKick}>{tx.answer}</Text>
                    <View style={styles.ansChips}>
                      {MEDIA_Q_MUSIC.has(m.key) || MEDIA_Q_WATCH.has(m.key) ? (
                        <Pressable
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            setPicker({ mode: MEDIA_Q_MUSIC.has(m.key) ? 'music' : 'watch', replyTo: m.id });
                          }}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.ansChip, styles.ansChipHot, pressed && { opacity: 0.8 }]}
                          accessibilityRole="button"
                        >
                          <Text style={styles.chipText}>{MEDIA_Q_MUSIC.has(m.key) ? (tr ? '🎧 Sanatçı seç' : '🎧 Pick artist') : tr ? '📺 Dizi / film seç' : '📺 Pick a show'}</Text>
                        </Pressable>
                      ) : null}
                      {/* 164o: ekip hesabına hediye gönderilemez; ekip hediyesinde "Sıra bende" yok */}
                      {d.replies.filter((o) => o.key !== 'u_media' && !(f.official && d.kind === 'gift' && o.key === 'turn')).map((o) => (
                        <Pressable
                          key={o.key}
                          onPress={() => reply(m, o.key)}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.ansChip, pressed && { opacity: 0.8 }]}
                          accessibilityRole="button"
                        >
                          {busy === `r${m.id}` ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={styles.chipText}>{label(o)}</Text>}
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
                {m.mine && !m.reply && !m.auto && d.kind !== 'faq' && day === today ? <Text style={styles.waiting}>{tx.waiting}</Text> : null}
                {backShown && back ? (
                  <Pressable
                    onPress={() => send(back)}
                    disabled={busy !== null}
                    style={({ pressed }) => [styles.backLink, pressed && { opacity: 0.6 }]}
                    hitSlop={6}
                    accessibilityRole="button"
                  >
                    {busy === `s${back.key}` ? (
                      <ActivityIndicator size="small" color={NAVY} />
                    ) : (
                      <Text style={styles.backText}>
                        {'↩︎ '}
                        <Text style={styles.backKick}>{tx.askBackShort}</Text>
                        {` ${back.emoji} ${label(back)}`}
                      </Text>
                    )}
                  </Pressable>
                ) : null}
                {bothNow && pickInfo ? <Text style={styles.together}>{tx.together(pickInfo.name)}</Text> : null}
                {iCanJoin && pickInfo ? (
                  <Pressable
                    onPress={() => {
                      p.onClose();
                      setTimeout(() => p.onPickActivity(d.pick!), 350);
                    }}
                    style={({ pressed }) => [styles.join, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.joinText}>{tx.youToo(pickInfo.name)}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
          {/* 1.6.5h: oyunlar (açık olanlar ve son 6 saatte bitenler) */}
          {levelUp ? (
            <Pressable onPress={() => setLevelUp(null)} style={styles.levelUp} accessibilityRole="button">
              <Text style={styles.levelUpText}>{levelUp}</Text>
            </Pressable>
          ) : null}
          {/* 1.6.9n: arkadaşa izlenim bırak (beğenilme açığı) */}
          {!f.official ? <ImpressionPrompt friendId={f.id} name={name} lang={lang} /> : null}
          {/* 1.6.9q: sohbet eden kişiye tek seferlik "şehrini göster" */}
          {!f.official ? <ShareCityPrompt lang={lang} active={!!th?.msgs.some((m) => m.mine && !m.auto)} /> : null}
          {games?.games
            .filter((g) => !(g.status === 'done' && closedGames.includes(g.id)))
            .map((g) => (
              <GameCard
                key={g.id}
                game={g}
                friendId={f.id}
                name={name}
                lang={lang}
                onChanged={loadGames}
                onClose={g.status === 'done' ? () => closeGame(g.id) : undefined}
              />
            ))}
        </ScrollView>

        <View style={[styles.comp, { paddingBottom: 12 + p.bottomInset }]}>
          {err ? <Text style={styles.err}>{err}</Text> : null}
          {gameNudge ? (
            <NotifNudge
              id={`game:${f.id}`}
              source="game"
              title={tr ? `🔔 ${name} kabul edince ve hamle yapınca haber verelim mi?` : `🔔 Want us to tell you when ${name} accepts and moves?`}
              okText={tr ? `✓ Tamam, ${name} oynayınca haber vereceğiz.` : `✓ Done, we'll let you know when ${name} plays.`}
              lang={lang}
              style={{ marginBottom: 10 }}
            />
          ) : null}
          {nudge && !gameNudge ? (
            <NotifNudge
              id={`chat:${f.id}`}
              source="chat"
              title={tr ? `🔔 ${name} cevap verince haber verelim mi?` : `🔔 Want us to tell you when ${name} replies?`}
              okText={tr ? `✓ Tamam, ${name} cevap verince haber vereceğiz.` : `✓ Done, we'll let you know when ${name} replies.`}
              lang={lang}
              style={{ marginBottom: 10 }}
            />
          ) : null}
          {/* 1.6.5n: destek sohbeti: ekip açar/kapatır, açıkken iki taraf serbest yazar */}
          {sup?.team && !sup.open ? (
            <Pressable
              onPress={() => supToggle(true)}
              disabled={supBusy}
              style={({ pressed }) => [styles.supOpenBtn, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              {supBusy ? <ActivityIndicator size="small" color="#0F766E" /> : <Text style={styles.supOpenText}>{tr ? '💬 Destek sohbeti aç' : '💬 Open support chat'}</Text>}
            </Pressable>
          ) : null}
          {sup?.open ? (
            <View style={styles.supBox}>
              <View style={styles.supHead}>
                <Text style={styles.supTitle} numberOfLines={2}>
                  {sup.team
                    ? tr
                      ? `💬 Destek sohbeti açık · ${supHours} sa kaldı`
                      : `💬 Support chat open · ${supHours}h left`
                    : tr
                      ? '✓ Şu An Ekibi seninle destek sohbeti açtı. Sorunu yazabilirsin.'
                      : '✓ The Şu An Team opened a support chat with you. You can write your question.'}
                </Text>
                {sup.team ? (
                  <Pressable onPress={askCloseSupport} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.supClose}>{tr ? 'Kapat' : 'Close'}</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.supRow}>
                <TextInput
                  value={supText}
                  onChangeText={(v) => setSupText(v.slice(0, 500))}
                  placeholder={tr ? 'Mesajını yaz…' : 'Write your message…'}
                  placeholderTextColor="#8A93A6"
                  multiline
                  maxLength={500}
                  style={styles.supInput}
                />
                <Pressable
                  onPress={supSend}
                  disabled={supBusy || !supText.trim()}
                  style={({ pressed }) => [styles.supSend, (!supText.trim() || supBusy) && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                  accessibilityLabel={tr ? 'Gönder' : 'Send'}
                >
                  {supBusy ? <ActivityIndicator size="small" color="#ffffff" /> : <Ionicons name="send" size={18} color="#ffffff" />}
                </Pressable>
              </View>
              {!sup.team && typeof sup.left === 'number' ? (
                <Text style={styles.supLeft}>{tr ? `${sup.left} mesaj hakkın var · en fazla 500 karakter` : `${sup.left} messages left · up to 500 characters`}</Text>
              ) : null}
            </View>
          ) : null}
          {momentNudge && !needMoment && th && !th.pickedToday ? (
            <Pressable
              onPress={() => {
                setMomentNudge(false);
                track('chat_moment_nudge', { action: 'pick' });
                goPickMoment();
              }}
              style={styles.momentNudge}
              accessibilityRole="button"
            >
              <Text style={styles.momentNudgeText} numberOfLines={2}>
                {tr ? `⚡ Sen şu an ne yapıyorsun? Anını seç, ${name} da görsün ›` : `⚡ What are you doing now? Pick your moment so ${name} sees it ›`}
              </Text>
            </Pressable>
          ) : null}
          {needMoment ? (
            <View style={styles.gate}>
              <Text style={styles.gateTitle}>{tr ? '⚡ Önce anını seç' : '⚡ Pick your moment first'}</Text>
              <Text style={styles.gateSub}>
                {tr
                  ? `${name} şu an ne yaptığını paylaşıyor. Sen de anını seç, sohbeti başlat.`
                  : `${name} shares what they're doing. Pick your moment and start the chat.`}
              </Text>
              <Pressable onPress={goPickMoment} style={({ pressed }) => [styles.gateBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.gateBtnText}>{tr ? 'An seç ›' : 'Pick a moment ›'}</Text>
              </Pressable>
              <Text style={styles.gateNote}>{tr ? 'Gelen mesajlara her zaman cevap verebilirsin' : 'You can always reply to messages you get'}</Text>
            </View>
          ) : null}
          {!th || sup?.open || needMoment ? null : th.closedByMe ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.notice}>{tx.closedByMe(name)}</Text>
              <Pressable onPress={() => toggleOpen(true)} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.btnText}>{tx.openMsgs}</Text>
              </Pressable>
            </View>
          ) : th.closedByThem ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.notice}>{tx.closedByThem(name)}</Text>
              {!actId ? (
                <Pressable
                  onPress={() => {
                    p.onClose();
                    setTimeout(() => p.onAsk(f), 350);
                  }}
                  style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>{tx.askBtn}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <>
              {/* 1.6.4v: "Diğer mesajlar" açıkken alt alan büyür: sekmeler + çipler yan yana (kaydırma az) */}
              {/* 1.6.4x: Şu An Ekibi sohbetinde sık sorulanlar (cevap otomatik gelir, mesaj hakkından düşmez) */}
              {f.official && !moreOpen ? (
                <>
                  <Text style={styles.forNow}>{tr ? 'SIK SORULANLAR' : 'FREQUENTLY ASKED'}</Text>
                  <View style={[styles.quick, { marginBottom: 4 }]}>
                    {cat
                      .filter((d) => d.kind === 'faq')
                      .map((d) => (
                        <Pressable
                          key={d.key}
                          onPress={() => (d.key === 'q_oneri' ? openIdeaSheet('team_chat') : send(d))}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.quickChip, styles.quickHot, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          {busy === `s${d.key}` ? (
                            <ActivityIndicator size="small" color={NAVY} />
                          ) : (
                            <Text style={styles.chipText} numberOfLines={1}>{`${d.emoji} ${label(d)}`}</Text>
                          )}
                        </Pressable>
                      ))}
                  </View>
                </>
              ) : null}
              {showMiss && !moreOpen && !gameMenu ? (
                <View style={styles.missBox}>
                  {missDone ? (
                    <Text style={styles.missTitle}>{tr ? 'Teşekkürler! Yeni mesajlar ekleyeceğiz 🙌' : "Thanks! We'll add new messages 🙌"}</Text>
                  ) : (
                    <>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={styles.missTitle}>{tr ? 'Aradığın mesajı bulamadın mı?' : "Couldn't find the message you wanted?"}</Text>
                        <Pressable onPress={() => setShowMiss(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
                          <Ionicons name="close" size={16} color="#7A7F94" />
                        </Pressable>
                      </View>
                      <View style={styles.missChips}>
                        {(
                          [
                            ['plan', 'Plan yapmak', 'Making plans'],
                            ['feel', 'Duygularımı anlatmak', 'Sharing feelings'],
                            ['fun', 'Eğlenmek ve şakalaşmak', 'Fun and jokes'],
                            ['ask', 'Daha çok soru', 'More questions'],
                            ['reply', 'Daha çok cevap seçeneği', 'More reply options'],
                          ] as const
                        ).map(([k, a, b]) => (
                          <Pressable key={k} onPress={() => answerMiss(k)} style={styles.missChip} accessibilityRole="button">
                            <Text style={styles.missChipText}>{tr ? a : b}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </>
                  )}
                </View>
              ) : null}
              {gameMenu && !f.official ? (
                <GameMenu lang={lang} state={games} name={name} onInvite={startGame} busyKind={gameBusy} msg={gameMsg} onClose={() => setGameMenu(false)} />
              ) : moreOpen && left > 0 ? (
                <>
                  {/* 1.6.6i: emoji klavyesi gibi kategoriler; ilk sekme "Şimdi" (arkadaşın anına ve saate uyanlar), arama en sağda */}
                  <View style={styles.moreHead}>
                    <Text style={styles.catTitle} numberOfLines={1}>
                      {tab === 'now'
                        ? info
                          ? tr
                            ? `⭐ ${name} şu an: ${info.name}`
                            : `⭐ ${name} now: ${info.name}`
                          : tr
                            ? '⭐ Şimdi için seçtiklerimiz'
                            : '⭐ Picked for now'
                        : tab === 'search'
                          ? tr
                            ? 'Mesaj ara'
                            : 'Search messages'
                          : tab === 'build'
                            ? tr
                              ? '✏️ Kendi cümleni kur'
                              : '✏️ Build your own message'
                          : (() => {
                              const c = catTabs.find((x) => x.id === tab);
                              return c ? `${c.emoji} ${tr ? c.tr : c.en} · ${c.items.length}` : '';
                            })()}
                    </Text>
                    <Pressable
                      onPress={() => {
                        setMoreOpen(false);
                        setQ('');
                        if (!pickerSent.current) pickerClosedNoSend();
                      }}
                      hitSlop={10}
                      accessibilityRole="button"
                    >
                      <Text style={styles.moreBtn}>{tr ? 'Kapat ▾' : 'Close ▾'}</Text>
                    </Pressable>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catBar} contentContainerStyle={styles.catBarIn} keyboardShouldPersistTaps="handled">
                    {[...catTabs.filter((x) => x.id === 'meet'), { id: 'build', emoji: '✏️', tr: 'Cümle kur', en: 'Build' }, { id: 'now', emoji: '⭐', tr: 'Şimdi', en: 'Now' }, { id: 'music', emoji: '🎧', tr: 'Ne dinliyorum', en: 'Listening' }, { id: 'watch', emoji: '📺', tr: 'Ne izliyorum', en: 'Watching' }, ...catTabs.filter((x) => x.id !== 'meet'), { id: 'search', emoji: '🔍', tr: 'Ara', en: 'Search' }].map((c) => {
                      const on = tab === c.id;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => {
                            Haptics.selectionAsync().catch(() => {});
                            track('chat_cat', { cat: c.id });
                            if (c.id === 'music' || c.id === 'watch') {
                              setPicker({ mode: c.id as 'music' | 'watch', replyTo: null }); // 1.7.0a
                              return;
                            }
                            setTab(c.id);
                          }}
                          style={[styles.catTab, on && styles.catTabOn]}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={tr ? c.tr : c.en}
                        >
                          <Text style={styles.catEmoji}>{c.emoji}</Text>
                          <Text style={[styles.catLabel, on && styles.catLabelOn]} numberOfLines={1}>
                            {tr ? c.tr : c.en}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  {tab === 'search' ? (
                    <View style={styles.searchBox}>
                      <Ionicons name="search" size={16} color="#7A7F94" />
                      <TextInput
                        value={q}
                        onChangeText={(v) => setQ(v.slice(0, 30))}
                        placeholder={tr ? 'sınav, yorgun, tebrik…' : 'exam, tired, congrats…'}
                        placeholderTextColor="#8A93A6"
                        style={styles.searchInput}
                        autoCorrect={false}
                        autoCapitalize="none"
                        returnKeyType="search"
                        maxLength={30}
                        autoFocus
                      />
                      {q ? (
                        <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Temizle' : 'Clear'}>
                          <Ionicons name="close-circle" size={17} color="#9AA0B4" />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                  {tab === 'build' ? (
                    <SentenceBuilder
                      lang={lang}
                      friendAct={actId}
                      friendName={name}
                      busy={busy !== null}
                      maxH={Math.round(winH * 0.42)}
                      onSend={(key, meta) => {
                        const d = fmsgDef(key);
                        if (!d) return;
                        track('chat_build_send', { s: meta.s, e: meta.e, friend_act: meta.fromFriend });
                        track('chat_cat_send', { cat: 'build', lib: false });
                        setMoreOpen(false);
                        setQ('');
                        send(d);
                      }}
                    />
                  ) : (
                  <ScrollView style={{ maxHeight: Math.round(winH * 0.34), marginTop: 8 }} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
                    {tabItems.length ? (
                      tabItems.map((d) => (
                        <Pressable
                          key={d.key}
                          onPress={() => {
                            if (tab === 'search') track('chat_search_send', { lib: d.key.startsWith('o_d_') });
                            track('chat_cat_send', { cat: tab, lib: d.key.startsWith('o_d_') });
                            setMoreOpen(false);
                            setQ('');
                            send(d);
                          }}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.quickChip, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          {busy === `s${d.key}` ? (
                            <ActivityIndicator size="small" color={NAVY} />
                          ) : (
                            <Text style={styles.chipText} numberOfLines={1}>{`${d.emoji} ${label(d)}`}</Text>
                          )}
                        </Pressable>
                      ))
                    ) : tab === 'search' ? (
                      qOn ? (
                        <View style={{ width: '100%' }}>
                          <Text style={styles.noneNow}>{tr ? 'Tam bu mesaj yok 🙈 "✏️ Cümle kur" ile kendin kurabilirsin.' : 'No exact match 🙈 Try "✏️ Build".'}</Text>
                          <MsgSuggestBox
                            lang={lang}
                            q={q.trim()}
                            friendName={name}
                            onSubmit={async (text) => {
                              const r = await submitIdea('message', text);
                              track('chat_msg_suggest', { result: r });
                              return r === 'ok'
                                ? 'ok'
                                : r === 'limit'
                                  ? tr
                                    ? 'Bugünlük 3 öneri hakkını kullandın, yarın yine yaz.'
                                    : "You've used today's 3 suggestions."
                                  : r === 'need_moment'
                                    ? tr
                                      ? 'Öneri göndermek için önce bir an seç.'
                                      : 'Pick a moment first.'
                                    : tr
                                      ? 'Bağlantı yok, biraz sonra tekrar dene.'
                                      : 'No connection, try again later.';
                            }}
                          />
                        </View>
                      ) : (
                        <Text style={styles.noneNow}>{tr ? 'Bir kelime yaz, 600 mesaj içinden bulalım.' : 'Type a word to search 600 messages.'}</Text>
                      )
                    ) : (
                      <Text style={styles.noneNow}>{tx.noneNow}</Text>
                    )}
                  </ScrollView>
                  )}
                </>
              ) : !f.official && left > 0 && quick.length ? (
                <>
                  {/* 1.6.5l: renkli oyun şeridi (tek dokunuşla davet) */}
                  {!liveGame ? (
                    <>
                      <Text style={styles.forNow} numberOfLines={1}>
                        {tr ? `🎮 ${name.toLocaleUpperCase('tr-TR')}'E MEYDAN OKU · KAZANAN +5` : `🎮 CHALLENGE ${name.toUpperCase()} · WINNER +5`}
                      </Text>
                      <View style={styles.gstrip}>
                        {(['rps', 'xox', 'num'] as GameKind[]).map((k) => (
                          <Pressable
                            key={k}
                            onPress={() => {
                              if (games && !games.meMoment) {
                                setGameMenu(true);
                                setGameMsg(tr ? '⚡ Oyun daveti için önce bugün bir an seçmelisin.' : '⚡ Pick a moment today first.');
                                return;
                              }
                              startGame(k);
                            }}
                            disabled={gameBusy !== null}
                            style={({ pressed }) => [styles.gbtn, { backgroundColor: GAME_COLORS[k] }, pressed && { opacity: 0.85 }]}
                            accessibilityRole="button"
                          >
                            {gameBusy === k ? (
                              <ActivityIndicator color="#ffffff" />
                            ) : (
                              <>
                                <Text style={styles.gbtnEmoji}>{GAME_META[k].emoji}</Text>
                                <Text style={styles.gbtnText} numberOfLines={1}>
                                  {tr ? GAME_META[k].tr : GAME_META[k].en}
                                </Text>
                              </>
                            )}
                          </Pressable>
                        ))}
                      </View>
                      {gameMsg && !gameMenu ? <Text style={styles.err}>{gameMsg}</Text> : null}
                    </>
                  ) : null}
                  <Text style={styles.forNow} numberOfLines={1}>
                    {tx.forNow(name)}
                  </Text>
                  <View style={styles.quick}>
                    {quick.map((d) => {
                      const hot = !!sugDef && !sugUsed && d.key === sugDef.key;
                      return (
                        <Pressable
                          key={d.key}
                          onPress={() => {
                            if (hot) setSugUsed(true);
                            send(d);
                          }}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.quickChip, hot && styles.quickHot, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          {busy === `s${d.key}` ? (
                            <ActivityIndicator size="small" color={NAVY} />
                          ) : (
                            <Text style={styles.chipText} numberOfLines={1}>{`${d.emoji} ${label(d)}`}</Text>
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
              <View style={styles.footRow}>
                {/* 1.6.9t: Şu An Ekibi sohbeti kısıtlı: sadece sık sorulanlar, öneri ve destek (mesaj hakkı ve "Diğer mesajlar" yok) */}
                <Text style={styles.left}>{f.official ? (tr ? 'Ekibe sık sorulanlardan ya da destekten ulaşabilirsin' : 'Reach the team via FAQs or support') : tx.leftShort(left)}</Text>

                {left > 0 && !moreOpen && !gameMenu && !f.official ? (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      // 164k: yeni arkadaşlıkta (sohbette 3'ten az mesaj) Tanışma sekmesiyle açılır
                      setTab((th?.msgs.length ?? 0) < 3 && catTabs.some((x) => x.id === 'meet') ? 'meet' : 'now');
                      setQ('');
                      setGameMenu(false);
                      pickerSent.current = false;
                      setShowMiss(false);
                      setMoreOpen(true);
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={styles.moreBtn}>{`${tx.more} ▴`}</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
        </View>

        {/* Mesaja uzun basınca */}
        {sheetFor ? (
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheetFor(null)} />
            <View style={[styles.sheet, { paddingBottom: 18 + p.bottomInset }]}>
              {!sheetFor.mine || sheetFor.reply ? (
                <View style={styles.emoRow}>
                  {FMSG_EMOJIS.map((e) => (
                    <Pressable key={e} onPress={() => react(sheetFor, e)} hitSlop={6} accessibilityRole="button">
                      <Text style={styles.emo}>{e}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {sheetFor.mine ? (
                <Pressable onPress={() => del(sheetFor)} style={styles.opt} accessibilityRole="button">
                  <Text style={[styles.optText, { color: DANGER }]}>{tx.del}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setSheetFor(null)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{tx.cancel}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* ⋯ menüsü */}
        {menu ? (
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(false)} />
            <View style={[styles.sheet, { paddingBottom: 18 + p.bottomInset }]}>
              <Pressable onPress={() => toggleOpen(!!th?.closedByMe)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{th?.closedByMe ? tx.menuOpen(name) : tx.menuClose(name)}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenu(false);
                  p.onClose();
                  setTimeout(() => p.onRemove(f), 350);
                }}
                style={styles.opt}
                accessibilityRole="button"
              >
                <Text style={[styles.optText, { color: DANGER }]}>{tx.menuRemove}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenu(false);
                  p.onClose();
                  setTimeout(() => p.onReport(f), 350);
                }}
                style={styles.opt}
                accessibilityRole="button"
              >
                <Text style={[styles.optText, { color: DANGER }]}>{tx.menuReport}</Text>
              </Pressable>
              <Pressable onPress={() => setMenu(false)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{tx.cancel}</Text>
              </Pressable>
              <Text style={styles.note}>{tx.note}</Text>
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

// 164f: sohbette hediye kartı. Büyük emoji; yeni gelen hediyede (10 dk) zıplayıp hafifçe sallanır.
// 164h: bir tık küçük; hediyenin adı ve (varsa) seçilen sanatçı / film adı üstünde yazar. Uzun basınca emoji bırakılır (balon).
function GiftCardBody({ emoji, title, media, text, mine, fresh }: { emoji: string; title: string; media: string | null; text: string; mine: boolean; fresh: boolean }) {
  const v = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  const w = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!fresh) return;
    Animated.sequence([
      Animated.spring(v, { toValue: 1, friction: 3.5, tension: 120, useNativeDriver: true }),
      Animated.loop(
        Animated.sequence([
          Animated.timing(w, { toValue: 1, duration: 180, useNativeDriver: true }),
          Animated.timing(w, { toValue: -1, duration: 360, useNativeDriver: true }),
          Animated.timing(w, { toValue: 0, duration: 180, useNativeDriver: true }),
          Animated.delay(900),
        ]),
        { iterations: 2 },
      ),
    ]).start();
  }, [fresh, v, w]);
  return (
    <View style={[styles.giftCard, mine && styles.giftCardMe]}>
      <Animated.Text
        style={[
          styles.giftEmoji,
          {
            transform: [
              { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
              { rotate: w.interpolate({ inputRange: [-1, 1], outputRange: ['-10deg', '10deg'] }) },
            ],
          },
        ]}
      >
        {emoji}
      </Animated.Text>
      <Text style={[styles.giftTitle, mine && { color: '#ffffff' }]} numberOfLines={2}>
        {media ? `${title} · ${media}` : title}
      </Text>
      <Text style={[styles.giftText, mine && { color: '#DCE4F2' }]}>{text}</Text>
    </View>
  );
}

// 1.6.6g: tepki emojisi eklenince / değişince kısa bir "zıplama" animasyonu
function PopEmoji({ e }: { e: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.spring(v, { toValue: 1, friction: 3.5, tension: 140, useNativeDriver: true }).start();
  }, [e, v]);
  return (
    <Animated.Text style={{ fontSize: 13, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }}>{e}</Animated.Text>
  );
}

const styles = StyleSheet.create({
  giftRound: { backgroundColor: '#FFF4E5', borderWidth: 1, borderColor: '#F4C98A' },
  giftCard: { alignItems: 'center', paddingVertical: 4, paddingHorizontal: 8, minWidth: 150, maxWidth: 230 },
  giftCardMe: {},
  giftBubble: { backgroundColor: '#FFF4E5', borderColor: '#F4C98A', borderWidth: 1 },
  giftEmoji: { fontSize: 40, lineHeight: 48 },
  giftTitle: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#7C5A12', textAlign: 'center', marginTop: 2 },
  giftText: { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#9A6B1F', textAlign: 'center', marginTop: 2 },
  momentNudge: { backgroundColor: '#EEF0FF', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 },
  momentNudgeText: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#3730A3' },
  matchCard: { marginHorizontal: 12, marginTop: 8, backgroundColor: '#FFF7ED', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#FED7AA' },
  matchTitle: { flex: 1, fontFamily: F.bold, fontSize: 13.5, color: '#9A3412' },
  matchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  matchChip: { backgroundColor: '#FFFFFF', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#FED7AA', maxWidth: '100%' },
  matchChipText: { fontFamily: F.medium, fontSize: 12.5, color: '#7C2D12' },
  missBox: { backgroundColor: '#F5F3FF', borderRadius: 14, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#E4DEFF' },
  missTitle: { fontFamily: F.bold, fontSize: 13, color: '#4C1D95' },
  missChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  missChip: { backgroundColor: '#FFFFFF', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#DDD6FE' },
  missChipText: { fontFamily: F.medium, fontSize: 12.5, color: '#5B21B6' },
  // 1.6.5o: önce an kartı
  gate: { backgroundColor: '#FFF4E8', borderWidth: 1.5, borderColor: '#F8C99B', borderRadius: 18, padding: 14 },
  gateTitle: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#9A4A12' },
  gateSub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, lineHeight: 17, color: '#8A5A33', marginTop: 4 },
  gateBtn: { marginTop: 12, backgroundColor: '#F0602F', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  gateBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#ffffff' },
  gateNote: { fontFamily: 'DMSans_500Medium', fontSize: 11.5, color: '#9A7A5E', textAlign: 'center', marginTop: 9 },
  // 1.6.5n: destek sohbeti
  supOpenBtn: { alignSelf: 'flex-start', backgroundColor: '#E6F7F4', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 10, minHeight: 34, justifyContent: 'center' },
  supOpenText: { fontFamily: 'DMSans_700Bold', fontSize: 13.5, color: '#0F766E' },
  supBox: { backgroundColor: '#E6F7F4', borderRadius: 18, padding: 12, gap: 10 },
  supHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  supTitle: { flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 13, lineHeight: 18, color: '#0F766E' },
  supClose: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#B42318' },
  supRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  supInput: { flex: 1, minHeight: 42, maxHeight: 120, backgroundColor: '#ffffff', borderRadius: 14, paddingHorizontal: 12, paddingTop: 11, paddingBottom: 11, fontFamily: 'DMSans_500Medium', fontSize: 14.5, color: '#0F2A52' },
  supSend: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0F766E', alignItems: 'center', justifyContent: 'center' },
  supLeft: { fontFamily: 'DMSans_500Medium', fontSize: 11.5, color: '#4B6B66' },
  root: { flex: 1, backgroundColor: BG },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#ECEDF3',
  },
  name: { fontFamily: F.bold, fontSize: 16, color: INK },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#3BB273' },
  status: { fontFamily: F.medium, fontSize: 12.5, color: MUTED, flexShrink: 1 },
  statusMuted: { fontFamily: F.medium, fontSize: 12.5, color: MUTED },
  msgs: { padding: 12, gap: 8, paddingBottom: 18 },
  empty: { fontFamily: F.medium, fontSize: 14, color: MUTED, textAlign: 'center', marginTop: 40, paddingHorizontal: 30, lineHeight: 20 },
  day: { alignSelf: 'center', fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#8C96B8', marginVertical: 6 },
  row: { flexDirection: 'row' },
  rowMe: { justifyContent: 'flex-end' },
  rowThem: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '78%', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, marginBottom: 2 },
  me: { backgroundColor: NAVY, borderBottomRightRadius: 5 },
  them: { backgroundColor: '#ffffff', borderBottomLeftRadius: 5, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  quote: { borderLeftWidth: 3, borderLeftColor: PEACH, paddingLeft: 7, marginBottom: 4 },
  quoteMe: {},
  quoteText: { fontFamily: F.bold, fontSize: 11.5, color: '#8C96B8' },
  ansWrap: { marginTop: 2, marginLeft: 2 },
  ansKick: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.6, color: '#B5651D', marginBottom: 5, marginLeft: 2 },
  ansChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ansChip: { borderWidth: 1.5, borderColor: PEACH, backgroundColor: '#FFF8F2', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, minHeight: 32, justifyContent: 'center' },
  waiting: { alignSelf: 'flex-end', fontFamily: F.medium, fontSize: 11, color: '#9AA0B4', marginRight: 4 },
  backLink: { alignSelf: 'center', paddingVertical: 4, paddingHorizontal: 8 },
  backText: { fontFamily: F.medium, fontSize: 12.5, color: MUTED },
  backKick: { fontFamily: F.bold, color: '#B5651D' },
  forNow: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.7, color: '#B5651D' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  quickChip: { backgroundColor: '#F1F2F7', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', maxWidth: '100%' },
  quickHot: { backgroundColor: '#FFF4EA', borderWidth: 1.5, borderColor: PEACH },
  ansChipHot: { backgroundColor: '#FFE3CF', borderColor: '#F4B88A', borderWidth: 1.5 },
  playRound: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#7C3AED', alignItems: 'center', justifyContent: 'center', marginRight: 4 },
  playRoundText: { fontSize: 19 },
  nameArrow: { fontFamily: F.bold, fontSize: 15, color: '#9AA0B4' },
  playPill: { backgroundColor: '#7C3AED', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginRight: 4,
    shadowColor: '#7C3AED', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  playPillText: { fontFamily: 'DMSans_700Bold', fontSize: 13.5, color: '#ffffff' },
  gstrip: { flexDirection: 'row', gap: 7, marginBottom: 10 },
  gbtn: { flex: 1, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', minHeight: 54 },
  gbtnEmoji: { fontSize: 18 },
  gbtnText: { fontFamily: 'DMSans_700Bold', fontSize: 11.5, color: '#ffffff', marginTop: 2 },
  levelUp: { backgroundColor: '#FFF4EA', borderColor: '#F4B88A', borderWidth: 2, borderRadius: 16, padding: 12, marginHorizontal: 12, marginVertical: 6 },
  levelUpText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: NAVY, textAlign: 'center' },
  footRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 9 },
  moreBtn: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  official: { fontFamily: F.bold, fontSize: 12, color: '#4F46E5' },
  catTitle: { flex: 1, fontFamily: F.bold, fontSize: 13, color: NAVY },
  catBar: { marginTop: 8, flexGrow: 0 },
  catBarIn: { gap: 4, paddingRight: 6 },
  catTab: { width: 52, alignItems: 'center', paddingVertical: 5, borderRadius: 12 },
  catTabOn: { backgroundColor: NAVY },
  catEmoji: { fontSize: 21 },
  catLabel: { fontFamily: F.medium, fontSize: 10, color: '#6B7280', marginTop: 1 },
  catLabelOn: { color: '#FFFFFF' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1.5, borderColor: '#DDD6FE', paddingHorizontal: 10 },
  searchInput: { flex: 1, fontFamily: F.medium, fontSize: 16, color: NAVY, paddingVertical: Platform.OS === 'ios' ? 9 : 6 },
  moreHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#D5D8E3', alignSelf: 'center', marginBottom: 10 },
  moreItem: { borderWidth: 1.5, borderColor: '#E3E6EE', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12 },
  bText: { fontFamily: F.medium, fontSize: 14.5, color: INK, lineHeight: 20 },
  rep: { fontFamily: F.medium, fontSize: 12.5, color: '#4A4E5A', marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#ECEDF3' },
  repMe: { color: '#DDE3F2', borderTopColor: 'rgba(255,255,255,0.18)' },
  time: { fontFamily: F.medium, fontSize: 10.5, color: '#9AA0B4', marginTop: 3 },
  rx: {
    position: 'absolute',
    bottom: -11,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#ECEDF3',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  together: {
    alignSelf: 'center',
    backgroundColor: '#E8F6EE',
    color: GREEN,
    fontFamily: F.bold,
    fontSize: 12.5,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  join: { alignSelf: 'flex-end', backgroundColor: PEACH, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, marginTop: 4 },
  back: { alignSelf: 'flex-start' },
  sug: { borderWidth: 2, borderColor: PEACH, backgroundColor: '#FFF4EA', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 10 },
  sugKick: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, color: '#B5651D' },
  sugMsg: { fontFamily: F.bold, fontSize: 15, color: NAVY, marginTop: 4 },
  sugBtn: { backgroundColor: PEACH, borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginTop: 8 },
  sugBtnText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  joinText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { backgroundColor: '#F1F2F7', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, minHeight: 32, justifyContent: 'center' },
  chipText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  comp: { backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#ECEDF3', paddingHorizontal: 14, paddingTop: 10 },
  tabs: { flexDirection: 'row', gap: 16 },
  tab: { fontFamily: F.bold, fontSize: 13, color: '#8C96B8', paddingBottom: 3 },
  tabOn: { color: NAVY, borderBottomWidth: 2, borderBottomColor: PEACH },
  sendChip: {
    borderWidth: 1.5,
    borderColor: '#D9DCE8',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    minHeight: 34,
    justifyContent: 'center',
  },
  noneNow: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  left: { fontFamily: F.medium, fontSize: 11.5, color: '#8C96B8' },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#C2410C', marginBottom: 8 },
  notice: { fontFamily: F.medium, fontSize: 13.5, color: INK, lineHeight: 19 },
  btn: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: '#ffffff' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,20,43,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 14 },
  emoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#ECEDF3' },
  emo: { fontSize: 28 },
  opt: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#F1F2F7' },
  optText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  note: { fontFamily: F.medium, fontSize: 11.5, color: '#8C96B8', textAlign: 'center', marginTop: 10 },
});
