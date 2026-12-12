// 1.6.0b: Mesaj kutusu v2. Her şey bir an: saat + o an ne yaptığın.
// Karşıda kimliği olmayan ama karakteri olan "biri" var (kendi seçtiği durum ve alt cevap).
// Bana bırakılan her tepki ayrı kart, tek dokunuşla karşılık alır; karşılık gönderene geri düşer.
// Aynı soru birden fazla geldiyse tek kart (üst üste binmiş görünür, sayı yazmaz), tek cevap hepsine gider.
// Bugün açık; eski günler katlı. "İlk günden beri" özeti en altta. Kişi sayısı gösterilmez.
// 1.6.0c: Şu An'dan hoş geldin mesajı, karşılığa kapanış, cevapladığın soruya diğer cevaplar, akşam özeti.
// 1.6.1: Karşılıklı tepkileşmeden sonra "arkadaş olmak ister misin?" (iki taraf da habersiz evet derse arkadaş olunur)
//        ve dünkü planın sonucu ("Planın").
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';

import { activityName as _activityName, type Lang } from '@/lib/i18n';
import { dayLabel, istanbulToday, istanbulYesterday } from '@/lib/dailyQuestion';
import { BADGE_BY_ID, badgeName, checkBadges, getEarnedBadges, onBadgesChanged, type BadgeId } from '@/lib/badges';
import { fetchSelamLive, fmtSelam, hasSentSelam, receivedSelamTotal, sendSelam } from '@/lib/selam';
import { track } from '@/lib/analytics';
import { findReaction, repliesNow, type CatOption, type CatReaction } from '@/lib/catalog';
import { replyReaction } from '@/lib/reactions';
import {
  clockOf,
  fetchInbox2,
  fetchTotals,
  inboxSeenAt,
  markInboxSeen,
  markInboxSeenAt,
  momentLabel,
  replyGroup,
  tagLabels,
  getNotifyMode,
  setNotifyMode,
  closeReaction,
  CLOSE_EMOJI,
  inboxEverOpened,
  markWelcomeDone,
  welcomeDone,
  type CloseKey,
  type InboxSummary,
  type Tags,
  type NotifyMode,
  type InboxDay2,
  type InboxPlan,
  type InboxItem,
  type Totals,
  onMomentsSegRequest,
  takeMomentsSeg,
} from '@/lib/inbox';
import { Avatar } from '@/components/QrSheet';
import { BadgesTab } from '@/components/BadgesTab';
import { requestNotificationPermission } from '@/lib/notifications';
import { registerPushToken } from '@/lib/ask';
import { friendOfferStates, getFriends, getIncomingOffers, offerFriend, offerFriendGroup, type Friend, type IncomingOffer, type OfferState } from '@/lib/friends';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';
import { FriendChatHost, type ActivityInfo } from '@/components/FriendsTab';
import { GAME_META, getMyGameTurns, openRandomGames, type GameTurn } from '@/lib/games';
import { ProfileButton } from '@/components/ProfileButton';
import { getFriendThreads, loadFmsgCatalog, onOpenChat, threadLine, threadNew, threadTime, type FmsgThreadRow } from '@/lib/friendMsgs';
import { planByKey } from '@/lib/plan';
import { ClubsTab } from '@/components/ClubsTab';
import { onClubsSegRequest, takeClubsSeg } from '@/lib/clubs';
import { TeamDesk } from '@/components/Ideas';
import { getTeamDesk, onDeskSegRequest, takeDeskSeg } from '@/lib/ideas';
import { askNameIfNeeded } from '@/lib/nameAsk';
import { SearchBox, SEARCH_MIN, nameMatches } from '@/components/SearchBox';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const BRAND = '#4F46E5';
const PINK = '#E5487A';
const GREEN = '#1E8E5A';
const BG = '#F6F7FB';

const TEXT = {
  tr: {
    title: 'Mesajlar',
    sub: 'Arkadaşlarından ve aynı anı yaşayanlardan',
    segChats: 'Sohbetler',
    segMoments: 'Anlardan',
    segClubs: 'Kulüpler',
    chatsKick: 'SOHBETLER',
    chatsEmptyTitle: 'Henüz sohbetin yok',
    chatsEmptyBody: 'Arkadaşlarından birine hazır bir mesajla yaz, sohbetin burada görünsün.',
    chatsEmptyBtn: 'Arkadaşlarıma git →',
    since: 'İLK GÜNDEN BERİ',
    days: (n: number) => (n <= 1 ? 'Bugün geldin' : `${n} gündür buradasın`),
    selam: 'selam',
    react: 'tepki',
    badges: 'rozet',
    today: 'BUGÜN',
    yesterday: 'DÜN',
    yesterdayShort: 'Dün',
    thKick: 'ARKADAŞLARIN',
    momentsKick: 'ANLARDAN',
    thMore: (n: number) => `${n} sohbet daha`,
    thYou: 'Sen',
    thSomeone: 'Bir arkadaşın',
    thWait: 'Cevap bekliyor',
    thStart: 'Bir arkadaşına yaz',
    thStartSub: (n: number, a: number) => `${n} arkadaşın var${a ? ` · ${a === 1 ? 'biri' : `${a} kişi`} şu an bir anda` : ''}`,
    thYaz: 'Yaz',
    incKick: 'ARKADAŞLIK TEKLİFLERİ',
    incTitle: '👀 Seninle arkadaş olmak istiyor',
    incNote: '2 gün içinde cevap verebilirsin. Hayır dersen ona bir şey söylenmez.',
    incSentPre: 'Sana ',
    incSentPost: ' bıraktı.',
    incSaidPre: 'Sana ',
    incSaidPost: ' dedi.',
    fmTitle: (n: number) => `Arkadaşlarından ${n} yeni mesaj`,
    fmSub: (names: string) => `${names} · Arkadaşlar'da aç ›`,
    thNew: (n: number) => (n === 1 ? '1 yeni mesaj' : `${n} yeni mesaj`),
    gotPre: 'Aynı anı seçen biri sana ',
    gotPost: ' bıraktı.',
    askOne: 'Aynı anı seçen biri soruyor: ',
    askMany: 'Aynı anı seçenler soruyor: ',
    backTag: 'KARŞILIK',
    backPre: 'Bıraktığın ',
    backMid: ' birine ulaştı. Sana ',
    backPost: ' dedi.',
    minePre: 'Sorduğun ',
    minePost: ' sorusuna cevaplar:',
    mineWait: ' sorusuna cevap bekleniyor…',
    someone: 'biri',
    andMore: 'Daha fazla cevap geldi',
    // 1.6.3: aynı cevap birden fazla kişiden
    gSame: 'başkaları da böyle dedi',
    gN: (n: number) => `${n}+ kişi`,
    gAll: '🤝 Hepsiyle arkadaş ol',
    gSent: '⏳ Hepsine teklif gitti',
    gNone: 'Hepsine zaten teklif gitmiş',
    doneGot: '✓ Karşılığın ona ulaştı',
    doneAsk: '✓ Cevabın soranlara gitti',
    selamGot: '👋 Aynı anı seçenlerden selam aldın',
    selamBack: '👋 Sen de selam ver',
    selamSent: '✓ Selamın gitti',
    newBadge: (n: string) => `🏅 Yeni rozet: ${n}`,
    fold: 'Dün ve öncesi',
    older: 'Daha eski günler',
    emptyTitle: 'Henüz bir şey gelmedi',
    emptyBody: 'Bir an seç, aynı şeyi yapanlara selam ya da tepki bırak. Gelenler ve sorularının cevapları buraya düşer.',
    emptyBtn: 'Ne yapıyorsun? →',
    error: 'Bağlantı yok, biraz sonra tekrar dene.',
    nAsk: 'Sana soru ya da tepki gelince haber verelim mi?',
    nSub: '23:00–08:00 arası sessiz. İstediğin zaman değiştirebilirsin.',
    nInstant: '🔔 Anlık',
    nLimited: 'Günde 2',
    nOff: 'Hayır',
    nDone: { instant: '✓ Tamam, bir şey gelince hemen haber vereceğiz.', limited: '✓ Tamam, günde en fazla 2 kez haber vereceğiz.', off: '✓ Tamam, bildirim göndermeyeceğiz.' } as Record<string, string>,
    nDenied: 'Bildirim izni kapalı. Telefonun ayarlarından Şu An bildirimlerini açınca gelmeye başlar.',
    nRow: (m: string) => `🔔 Bildirimler: ${m}`,
    nNames: { instant: 'Anlık', limited: 'Günde en fazla 2', off: 'Kapalı' } as Record<string, string>,
    nChange: 'Değiştir',
    // 1.6.0c
    othersKicker: 'BAŞKALARI NE DEDİ',
    othersWait: 'Başkaları cevap verince burada görünür.',
    closedGot: (e: string) => `O da sana ${e} gönderdi`,
    closedBack: (e: string) => `✓ Sen de ${e} gönderdin`,
    sumKicker: '🌙 GÜNÜN ÖZETİ',
    sumText: (a: string) => `"${a}" diyenler birbirine en çok `,
    sumPost: ' bıraktı.',
    sumSub: 'Yarın yine aynı anda buluşalım.',
    wFrom: "ŞU AN'DAN",
    wTitle: 'Hoş geldin! 👋 Anını seçtiğinde, seninle aynı anı seçenlerden gelenleri burada görürsün',
    wLines: ['👋 Selamlar', '💬 Tepkiler ve karşılıkları', '❓ Sorduğun soruların cevapları', "🔓 Yüzdeler her akşam 21:00'de açılır."],
    wPick: 'Anımı seç',
    wOk: 'Tamam, anladım',
    // 1.6.1
    fAsk: '🤝 Bu kişiyle arkadaş olmak ister misin?',
    fAskSub: 'Mesajlarında senin de istediğini görür. O da evet derse arkadaş olursunuz. Demezse sana bir şey söylenmez.',
    // 1.6.2: karşı taraf zaten evet dediyse
    fIn: '👀 Bu kişi seninle arkadaş olmak istiyor',
    fInSub: 'Sen de evet dersen hemen arkadaş olursunuz. Hayır dersen ona bir şey söylenmez.',
    fLinkIn: '👀 Arkadaş olmak istiyor',
    fYes: 'Evet, arkadaş olalım',
    fNo: 'Hayır',
    fWait: '⏳ Arkadaşlık teklifin hazır',
    nFriend: '🔔 Kabul edince haber verelim mi?',
    nFriendSub: 'Bildirim kapalıyken öğrenemezsin. 23:00–08:00 sessiz.',
    nFriendOk: '✓ Tamam, kabul edince haber vereceğiz.',
    fWaitSub: 'O da evet derse ikinize de haber vereceğiz. Demezse kimse bir şey öğrenmez.',
    fFriends: '🤝 Artık arkadaşsınız',
    fMatched: (n: string) => `🎉 ${n} ile artık arkadaşsınız. Arkadaşlar sekmesinde onu görebilirsin.`,
    fLimit: 'Bugünlük arkadaşlık teklifin doldu. Yarın yine sorabilirsin.',
    fLimitMe: 'Arkadaş listen dolu (50 kişi).',
    fErr: 'Bağlantı yok, biraz sonra tekrar dene.',
    fLink: '🤝 Arkadaş ol',
    pKicker: 'DÜN AKŞAM · PLANIN',
    pDid: (p: string) => `${p} planın vardı ve `,
    pDidB: 'yaptın 🎯',
    pNot: (p: string) => `${p} planın vardı, `,
    pNotB: 'bu sefer olmadı 😅',
    pPctDid: (pct: number) => `Bu planı yapanların %${pct}'i gerçekten yaptı.`,
    pPctNot: (pct: number) => `Bu planı yapanların %${pct}'i yaptı. Yalnız değilsin.`,
    pStreak: (n: number) => `🔥 ${n} gündür planına uyuyorsun`,
  },
  en: {
    title: 'Messages',
    segChats: 'Chats',
    segMoments: 'From moments',
    segClubs: 'Clubs',
    chatsKick: 'CHATS',
    chatsEmptyTitle: 'No chats yet',
    chatsEmptyBody: 'Send a friend a ready-made message and the chat shows up here.',
    chatsEmptyBtn: 'Go to my friends →',
    sub: 'From your friends and people in the same moment',
    since: 'SINCE DAY ONE',
    days: (n: number) => (n <= 1 ? 'You joined today' : `Here for ${n} days`),
    selam: 'hellos',
    react: 'reactions',
    badges: 'badges',
    today: 'TODAY',
    yesterday: 'YESTERDAY',
    yesterdayShort: 'Yesterday',
    thKick: 'YOUR FRIENDS',
    momentsKick: 'FROM MOMENTS',
    thMore: (n: number) => `${n} more chat${n === 1 ? '' : 's'}`,
    thYou: 'You',
    thSomeone: 'A friend',
    thWait: 'Waiting for you',
    thStart: 'Write to a friend',
    thStartSub: (n: number, a: number) => `${n} friend${n === 1 ? '' : 's'}${a ? ` · ${a} in a moment now` : ''}`,
    thYaz: 'Write',
    incKick: 'FRIEND REQUESTS',
    incTitle: '👀 Wants to be friends with you',
    incNote: "You have 2 days to answer. If you say no, they won't be told.",
    incSentPre: 'Left you ',
    incSentPost: '.',
    incSaidPre: 'Said ',
    incSaidPost: ' to you.',
    fmTitle: (n: number) => `${n} new message${n === 1 ? '' : 's'} from friends`,
    fmSub: (names: string) => `${names} · Open in Friends ›`,
    thNew: (n: number) => (n === 1 ? '1 new message' : `${n} new messages`),
    gotPre: 'Someone in the same moment left you ',
    gotPost: '.',
    askOne: 'Someone in the same moment asks: ',
    askMany: 'People in the same moment ask: ',
    backTag: 'REPLY',
    backPre: 'Your ',
    backMid: ' reached someone. They said ',
    backPost: '.',
    minePre: 'Your question ',
    minePost: ' got answers:',
    mineWait: ' is waiting for answers…',
    someone: 'someone',
    andMore: 'More answers came in',
    gSame: 'others said this too',
    gN: (n: number) => `${n}+ people`,
    gAll: '🤝 Be friends with all',
    gSent: '⏳ Offer sent to all',
    gNone: 'Already offered to everyone',
    doneGot: '✓ Your reply reached them',
    doneAsk: '✓ Your answer went to everyone who asked',
    selamGot: '👋 You got hellos from people in the same moment',
    selamBack: '👋 Say hello back',
    selamSent: '✓ Hello sent',
    newBadge: (n: string) => `🏅 New badge: ${n}`,
    fold: 'Yesterday and before',
    older: 'Older days',
    emptyTitle: 'Nothing here yet',
    emptyBody: 'Pick a moment and leave a hello or a reaction for people doing the same. What you get lands here.',
    emptyBtn: 'What are you doing? →',
    error: 'No connection, try again a bit later.',
    nAsk: 'Should we let you know when you get a question or a reaction?',
    nSub: 'Quiet 23:00–08:00. You can change it any time.',
    nInstant: '🔔 Right away',
    nLimited: '2 a day',
    nOff: 'No',
    nDone: { instant: '✓ Done, we\'ll let you know right away.', limited: '✓ Done, at most twice a day.', off: '✓ Done, no notifications.' } as Record<string, string>,
    nDenied: 'Notifications are off. Turn them on for Şu An in your phone settings.',
    nRow: (m: string) => `🔔 Notifications: ${m}`,
    nNames: { instant: 'Right away', limited: 'At most 2 a day', off: 'Off' } as Record<string, string>,
    nChange: 'Change',
    othersKicker: 'WHAT OTHERS SAID',
    othersWait: 'Other answers will show up here.',
    closedGot: (e: string) => `They sent you ${e} too`,
    closedBack: (e: string) => `✓ You sent ${e}`,
    sumKicker: '🌙 TODAY IN SHORT',
    sumText: (a: string) => `People "${a}" left each other `,
    sumPost: ' the most.',
    sumSub: 'See you in the same moment tomorrow.',
    wFrom: 'FROM ŞU AN',
    wTitle: 'Welcome! 👋 When you pick your moment, what people in the same moment send you lands here',
    wLines: ['👋 Hellos', '💬 Reactions and replies', '❓ Answers to your questions', '🔓 Percentages open every night at 9 PM.'],
    wPick: 'Pick my moment',
    wOk: 'Got it',
    fAsk: '🤝 Want to be friends with this person?',
    fAskSub: 'They’ll see in their messages that you want to be friends. If they say yes too, you become friends. If not, you won’t be told.',
    fIn: '👀 This person wants to be friends with you',
    fInSub: 'Say yes and you’re friends right away. If you say no, they won’t be told.',
    fLinkIn: '👀 Wants to be friends',
    fYes: 'Yes, let’s be friends',
    fNo: 'No',
    fWait: '⏳ Your friend offer is ready',
    nFriend: '🔔 Want us to tell you when they accept?',
    nFriendSub: "You won't find out with notifications off. Quiet 23:00–08:00.",
    nFriendOk: "✓ Done, we'll let you know when they accept.",
    fWaitSub: 'If they say yes too, we’ll tell you both. If they don’t, nobody finds out.',
    fFriends: '🤝 You’re friends now',
    fMatched: (n: string) => `🎉 You and ${n} are friends now. See them in Friends.`,
    fLimit: 'You’ve used today’s friend offers. Try again tomorrow.',
    fLimitMe: 'Your friend list is full (50).',
    fErr: 'No connection, try again a bit later.',
    fLink: '🤝 Be friends',
    pKicker: 'LAST NIGHT · YOUR PLAN',
    pDid: (p: string) => `You planned ${p} and `,
    pDidB: 'you did it 🎯',
    pNot: (p: string) => `You planned ${p}, `,
    pNotB: 'not this time 😅',
    pPctDid: (pct: number) => `${pct}% of people with this plan actually did it.`,
    pPctNot: (pct: number) => `${pct}% of people with this plan did it. You’re not alone.`,
    pStreak: (n: number) => `🔥 ${n} days in a row on plan`,
  },
};

const label = (o: { tr: string; en: string }, lang: Lang) => ((lang as string) === 'tr' ? o.tr : o.en);
const rx = (r: CatReaction, lang: Lang) => `${r.emoji} ${label(r, lang)}`;
// 1.6.4e: teklif gönderenin mesleği (arkadaş profilindeki seçim)
const OCC: Record<string, { tr: string; en: string }> = {
  student: { tr: 'Öğrenci', en: 'Student' },
  uni: { tr: 'Öğrenci', en: 'Student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğrenci', en: 'Working student' },
  home: { tr: 'Evdeki biri', en: 'At home' },
};

type Props = {
  lang: Lang;
  topInset: number;
  bottomSpace: number;
  bottomInset?: number;
  showBadges: boolean; // rozetler yalnızca anketlerin açık olduğu dillerde
  onOpenNow: () => void;
  onOpenPolls: () => void;
  // 1.6.4c: arkadaş sohbetleri
  myActivityId?: string | null;
  activityInfo?: (id: string) => ActivityInfo | null;
  onPickActivity?: (id: string) => void;
  onOpenFriends?: () => void;
  onOpenMe?: () => void; // 1.6.4u: sağ üstte profil
};

export function InboxTab({
  lang,
  topInset,
  bottomSpace,
  bottomInset = 0,
  showBadges,
  onOpenNow,
  onOpenPolls,
  myActivityId = null,
  activityInfo,
  onPickActivity,
  onOpenFriends,
  onOpenMe,
}: Props) {
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const tr = (lang as string) === 'tr';
  // 1.6.4c: arkadaş sohbetleri (en üstte)
  const [threads, setThreads] = useState<FmsgThreadRow[] | null>(null);
  // 1.6.4y: Ekip kutusundaki (sadece otomatik) sohbetler yeni sayısına girmez
  const newThreads = (threads ?? []).filter((x) => !x.box && threadNew(x) > 0);
  const [boxOpen, setBoxOpen] = useState(false);
  const newCount = newThreads.reduce((n, x) => n + threadNew(x), 0);
  // 1.6.4e: bana gelen arkadaşlık teklifleri (en üstte)
  const [incoming, setIncoming] = useState<IncomingOffer[]>([]);
  const incomingIds = new Set(incoming.map((x) => x.event));
  const [days, setDays] = useState<InboxDay2[] | null>(null);
  // 1.6.4u: Mesajlar iki bölüm: Sohbetler (arkadaşlar) / Anlardan (aynı anı yaşayanlar)
  const [seg, setSeg] = useState<'chats' | 'moments' | 'clubs' | 'desk' | null>(null);
  // 1.6.9u: Şu An Ekibi hesabına özel "Destek" bölümü (destek talepleri + öneriler). Sunucu başkasına boş döner.
  const [isTeam, setIsTeam] = useState(false);
  const [deskOpen, setDeskOpen] = useState(0);
  const [friendList, setFriendList] = useState<Friend[]>([]);
  const [chatFriend, setChatFriend] = useState<Friend | null>(null);
  const [gameTurns, setGameTurns] = useState<GameTurn[]>([]); // 1.6.5l
  const [chatSuggest, setChatSuggest] = useState<string | null>(null); // 1.6.5m
  const [daysLoaded, setDaysLoaded] = useState(0); // 1.6.5o
  const [threadsLoaded, setThreadsLoaded] = useState(false); // 1.6.6s: bölüm seçimi iki liste de gelince bir kez yapılır
  const [momentsViewed, setMomentsViewed] = useState(false); // 1.6.5p: Anlardan açıldıysa "yeni"ler sayılmaz
  const [incOpen, setIncOpen] = useState(false); // 1.6.5o: 2'den fazla arkadaşlık teklifi katlanır
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [localSelam, setLocalSelam] = useState(0);
  const [earned, setEarned] = useState<Record<string, string>>({});
  const [badgesOpen, setBadgesOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [unfolded, setUnfolded] = useState(false);
  const [seenAt, setSeenAt] = useState<string | null>(null);
  // 1.6.0b: isteğe bağlı bildirim. undefined: bilinmiyor (bağlantı yok), null: henüz seçmedi
  const [nMode, setNMode] = useState<NotifyMode | null | undefined>(undefined);
  const [nAsking, setNAsking] = useState(false);
  const [nDenied, setNDenied] = useState(false);
  const [nBusy, setNBusy] = useState(false);
  // 1.6.0b: bugün selam verenlere sen de selam ver (henüz selam göndermediğin anlara)
  const [selamPending, setSelamPending] = useState<string[]>([]);
  const [selamBusy, setSelamBusy] = useState(false);
  const [selamDone, setSelamDone] = useState(false);
  const [nJust, setNJust] = useState<NotifyMode | null>(null); // seçimden hemen sonra kısa onay
  // 1.6.0c: Şu An'dan hoş geldin mesajı. everOpened: bu açılıştan önce Mesaj kutusu hiç açılmış mı
  const [wDone, setWDone] = useState(true);
  const [everOpened, setEverOpened] = useState(true);
  // 1.6.1: arkadaşlık teklifi durumları (karşılıklı tepkileşilen kartlar için), profil adımı
  const [offers, setOffers] = useState<Record<number, OfferState>>({});
  const [offerMsg, setOfferMsg] = useState<Record<number, string>>({});
  const [profileFor, setProfileFor] = useState<number | null>(null);
  const [thQ, setThQ] = useState(''); // 1.6.7f: sohbet arama
  const [matched, setMatched] = useState<string | null>(null);
  const [nudgeAt, setNudgeAt] = useState<string | null>(null); // 1.6.4b: son teklifin altında bildirim sorusu
  // 1.6.3: toplu teklif durumu (anahtar: gün:an:soru:cevap) ve profil adımından sonra tekrar denenecek grup
  const [groupSt, setGroupSt] = useState<Record<string, 'sent' | 'none' | string>>({});
  const [groupProfile, setGroupProfile] = useState<{ day: string; activity: string; key: string; reply: string } | null>(null);
  const alive = useRef(true);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    const [page, t, sel, e, prevSeen, opened, wd] = await Promise.all([
      fetchInbox2(),
      fetchTotals(),
      receivedSelamTotal(),
      getEarnedBadges(),
      firstLoad.current ? inboxSeenAt() : Promise.resolve(undefined),
      firstLoad.current ? inboxEverOpened() : Promise.resolve(undefined),
      welcomeDone(),
    ]);
    if (!alive.current) return;
    if (opened !== undefined) setEverOpened(opened);
    setWDone(wd);
    if (prevSeen !== undefined) setSeenAt(prevSeen);
    setEarned(e);
    setLocalSelam(sel);
    if (t) setTotals(t);
    if (page) {
      firstLoad.current = false;
      setDays(page.days);
      loadOffers(page.days);
      setMore(page.more);
      setFailed(false);
      // 1.6.5o: "görüldü" artık Anlardan bölümü açılınca işaretlenir (aşağıdaki useEffect)
      setDaysLoaded((n) => n + 1);
    } else {
      setDays((d) => d ?? []);
      setFailed(true);
    }
  }, []);

  // 1.6.5m: arkadaş bildirimine dokununca TAM O kişinin sohbeti açılır.
  // Açık bir sohbet varsa önce kapanır, sonra (iOS'ta iki pencere çakışmasın diye) kısa bir beklemeyle yenisi açılır.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onOpenChat(async (id, suggest) => {
      setChatFriend(null);
      const fl = await getFriends().catch(() => null);
      if (!alive.current) return;
      if (fl) setFriendList(fl);
      const f = fl?.find((x) => x.id === id) ?? fallbackFriend(id, tr ? 'Bir arkadaşın' : 'A friend', null);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (!alive.current) return;
        setChatSuggest(suggest);
        setChatFriend(f);
      }, 450);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, []);

  const loadThreads = useCallback(async () => {
    // 1.6.5q: mesaj metinleri katalogdan gelir; Mesajlar doğrudan açılınca katalog yüklenmemiş olabiliyordu (satırlar boş görünüyordu)
    const [rows, inc, fl, gt] = await Promise.all([getFriendThreads(), getIncomingOffers(), getFriends().catch(() => null), getMyGameTurns(), loadFmsgCatalog().catch(() => [])]);
    if (!alive.current) return;
    setThreadsLoaded(true);
    setGameTurns(gt);
    if (rows) setThreads(rows);
    if (fl) setFriendList(fl);
    if (inc) {
      setIncoming(inc);
      // Kartlar bu teklifleri de "gelen teklif" olarak bilsin (cevaplanınca ikisi birlikte güncellenir)
      setOffers((o) => {
        const next = { ...o };
        for (const x of inc) if (!next[x.event]) next[x.event] = 'incoming';
        return next;
      });
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    loadThreads();
    getNotifyMode().then((m) => alive.current && setNMode(m)).catch(() => {});
    (async () => {
      const live = await fetchSelamLive().catch(() => null);
      if (!live) return;
      const pending: string[] = [];
      for (const r of live.byActivity) if (!(await hasSentSelam(r.id))) pending.push(r.id);
      if (alive.current) setSelamPending(pending);
    })();
    const off = onBadgesChanged(() => {
      getEarnedBadges()
        .then((e) => alive.current && setEarned(e))
        .catch(() => {});
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        load();
        loadThreads();
      }
    });
    return () => {
      alive.current = false;
      off();
      sub.remove();
    };
  }, [load, loadThreads]);

  // Son 2 günün karşılıklı kartları: bana gelene karşılık verdiklerim ve benimkine karşılık gelenler
  async function loadOffers(ds: InboxDay2[]) {
    const ids: number[] = [];
    for (const d of ds.slice(0, 3))
      for (const i of d.items) {
        if ((i.t === 'got' && i.reply) || i.t === 'back') ids.push(i.id);
        // 1.6.1: soru–cevap da karşılıklı etkileşim: cevapladığın soru ve sorduğun soruya gelen cevaplar
        else if (i.t === 'ask' && i.reply && i.id) ids.push(i.id);
        else if (i.t === 'mine') {
          for (const a of i.answers) if (a.id) ids.push(a.id);
          for (const g of i.groups) if (g.id && g.n === 1) ids.push(g.id);
        }
      }
    if (!ids.length) return;
    const st = await friendOfferStates(ids);
    if (alive.current) setOffers((o) => ({ ...o, ...st }));
  }

  async function answerOffer(id: number, yes: boolean) {
    const bid = `f${id}`;
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(bid);
    const r = await offerFriend(id, yes);
    setBusy(null);
    if (!alive.current) return;
    if (r.ok) {
      if (r.matched) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setMatched(r.name);
      }
      setOffers((o) => ({ ...o, [id]: !yes ? 'skipped' : r.matched ? 'friends' : 'waiting' }));
      if (yes && !r.matched) setNudgeAt(`f${id}`);
      return;
    }
    if (r.error === 'profile') {
      setProfileFor(id);
      return;
    }
    if (r.error === 'already') {
      setOffers((o) => ({ ...o, [id]: 'friends' }));
      return;
    }
    setOfferMsg((m) => ({ ...m, [id]: r.error === 'limit' ? tx.fLimit : r.error === 'limit_me' ? tx.fLimitMe : tx.fErr }));
  }

  // 1.6.3: aynı cevabı verenlerin hepsine teklif
  async function answerGroup(day: string, activity: string, key: string, reply: string) {
    const k = `${day}:${activity}:${key}:${reply}`;
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(`G${k}`);
    const r = await offerFriendGroup(day, activity, key, reply);
    setBusy(null);
    if (!alive.current) return;
    if (r.ok) {
      if (r.matched.length) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setMatched(r.matched.join(', '));
      }
      setGroupSt((g) => ({ ...g, [k]: 'sent' }));
      setNudgeAt(`G${k}`);
      return;
    }
    if (r.error === 'profile') {
      setGroupProfile({ day, activity, key, reply });
      return;
    }
    setGroupSt((g) => ({
      ...g,
      [k]: r.error === 'none' ? 'none' : r.error === 'limit' ? tx.fLimit : r.error === 'limit_me' ? tx.fLimitMe : tx.fErr,
    }));
  }

  async function loadOlder() {
    if (!days || !days.length || loadingMore) return;
    setLoadingMore(true);
    const page = await fetchInbox2(days[days.length - 1].day);
    setLoadingMore(false);
    if (!alive.current || !page) return;
    setDays([...days, ...page.days]);
    setMore(page.more);
  }

  // Tek tepkiye karşılık
  async function answerGot(day: string, id: number, reply: string) {
    const bid = `g${id}`;
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(bid);
    const act = days?.find((d) => d.day === day)?.items.find((i) => i.t === 'got' && i.id === id)?.activity ?? null;
    await askNameIfNeeded(act, 'reply'); // 1.6.7d: adı yoksa önce takma ad
    const ok = await replyReaction(id, reply);
    setBusy(null);
    if (!ok || !alive.current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    patch(day, (i) => (i.t === 'got' && i.id === id ? { ...i, reply } : i));
  }

  // Aynı soruya tek cevap: o gün o aktivitede gelen aynı sorunun hepsine
  async function answerAsk(day: string, activity: string, key: string, reply: string) {
    const bid = `a${day}:${activity}:${key}`;
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(bid);
    await askNameIfNeeded(activity, 'reply'); // 1.6.7d
    const ok = await replyGroup(day, activity, key, reply);
    setBusy(null);
    if (!ok || !alive.current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    patch(day, (i) => (i.t === 'ask' && i.activity === activity && i.key === key ? { ...i, reply, pending: false } : i));
    // Cevaplanan sorunun kimliği sunucudan gelsin, altına arkadaşlık sorusu çıksın
    fetchInbox2()
      .then((p) => {
        if (!p || !alive.current) return;
        setDays((cur) => cur.map((d) => p.days.find((x) => x.day === d.day) ?? d));
        loadOffers(p.days);
      })
      .catch(() => {});
  }

  // 1.6.0c: karşılığa kapanış (🙌 · 😄 · 🤝), bir kez
  async function sendClose(day: string, id: number, close: CloseKey) {
    const bid = `c${id}`;
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(bid);
    const ok = await closeReaction(id, close);
    setBusy(null);
    if (!ok || !alive.current) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    patch(day, (i) => (i.t === 'back' && i.id === id ? { ...i, close } : i));
  }

  function closeWelcome() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setWDone(true);
    markWelcomeDone().catch(() => {});
  }

  async function selamBack() {
    if (selamBusy || !selamPending.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setSelamBusy(true);
    let sent = false;
    for (const id of selamPending) {
      if (await sendSelam(id)) {
        sent = true;
        track('selam_sent', { id, reply: true });
      }
    }
    if (!alive.current) return;
    setSelamBusy(false);
    setSelamPending([]);
    if (sent) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSelamDone(true);
      checkBadges().catch(() => {});
    }
  }

  async function chooseNotify(mode: NotifyMode) {
    if (nBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setNBusy(true);
    let denied = false;
    if (mode !== 'off') {
      const ok = await requestNotificationPermission().catch(() => false);
      if (ok) await registerPushToken(true).catch(() => {});
      else denied = true;
    }
    const saved = await setNotifyMode(mode);
    if (!alive.current) return;
    setNBusy(false);
    if (!saved) return;
    setNMode(mode);
    setNAsking(false);
    setNDenied(denied);
    setNJust(mode);
    setTimeout(() => alive.current && setNJust(null), 5000);
  }

  function patch(day: string, fn: (i: InboxItem) => InboxItem) {
    setDays((ds) => (ds ?? []).map((d) => (d.day !== day ? d : { ...d, items: d.items.map(fn) })));
  }

  if (badgesOpen && showBadges) {
    return (
      <BadgesTab
        lang={lang}
        topInset={topInset}
        bottomSpace={bottomSpace}
        onOpenPolls={onOpenPolls}
        onBack={() => setBadgesOpen(false)}
      />
    );
  }

  const today = istanbulToday();
  const yesterday = istanbulYesterday();
  const dayName = (d: string) => (d === today ? tx.today : d === yesterday ? tx.yesterday : dayLabel(d, lang));

  // Rozetler: kazanıldığı gün akışa da düşer (yüklenen günlerin aralığında)
  const badgeDays: Record<string, BadgeId[]> = {};
  const oldest = days && days.length ? days[days.length - 1].day : today;
  const floor = more ? oldest : addDays(today, -29);
  for (const [id, d] of Object.entries(earned) as [string, string][]) {
    if (!BADGE_BY_ID[id as BadgeId] || d < floor || d > today) continue;
    (badgeDays[d] = badgeDays[d] ?? []).push(id as BadgeId);
  }
  const feed: InboxDay2[] = [...(days ?? [])];
  for (const d of Object.keys(badgeDays)) {
    if (!feed.find((x) => x.day === d)) feed.push({ day: d, selam: false, summary: null, plan: null, items: [] });
  }
  feed.sort((a, b) => (a.day < b.day ? 1 : -1));
  // İlk gün açık, gerisi "Dün ve öncesi" altında katlı
  const shown = unfolded ? feed : feed.slice(0, 1);
  const folded = !unfolded && feed.length > 1;

  const badgeCount = Object.keys(earned).filter((k) => BADGE_BY_ID[k as BadgeId]).length;
  const selamTotal = Math.max(localSelam, totals?.selamGot ?? 0);
  const firstDay = totals?.firstDay ?? null;
  const daysHere = firstDay ? Math.max(1, Math.round((Date.parse(today) - Date.parse(firstDay)) / 86400000) + 1) : 1;
  const boxes: { n: number; label: string; onPress?: () => void }[] = [];
  if (selamTotal > 0) boxes.push({ n: selamTotal, label: `👋 ${tx.selam}` });
  if ((totals?.reactGot ?? 0) > 0) boxes.push({ n: totals!.reactGot, label: `💬 ${tx.react}` });
  if (showBadges && badgeCount > 0) boxes.push({ n: badgeCount, label: `🏅 ${tx.badges} ›`, onPress: () => setBadgesOpen(true) });

  const isNew = (at: string) => !!seenAt && at > seenAt;
  const showWelcome = !wDone && ((!!firstDay && daysHere <= 3) || !everOpened);
  const activityLabel = (id: string) => _activityName(id, lang);

  function Tags({ list }: { list: string[] }) {
    if (!list.length) return null;
    return (
      <View style={styles.tags}>
        {list.map((t) => (
          <Text key={t} style={styles.tag}>
            {t}
          </Text>
        ))}
      </View>
    );
  }

  function Chips({ options, chosen, id, onPick }: { options: CatOption[]; chosen: string | null; id: string; onPick: (k: string) => void }) {
    const list = chosen ? options.filter((o) => o.key === chosen) : options;
    if (!list.length) return null;
    return (
      <View style={styles.chips}>
        {list.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => onPick(o.key)}
            disabled={!!chosen || busy !== null}
            style={({ pressed }) => [styles.chip, chosen ? styles.chipOn : null, pressed && !chosen ? { opacity: 0.8 } : null]}
            accessibilityRole="button"
          >
            {busy === id ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={styles.chipText}>{label(o, lang)}</Text>}
          </Pressable>
        ))}
      </View>
    );
  }

  // 1.6.0c: cevapladığın soruya başkalarının cevapları
  function Others({ list, r }: { list: { reply: string; tags: Tags }[]; r: CatReaction }) {
    const rows = list
      .map((a) => ({ o: r.replies?.find((x) => x.key === a.reply), who: tagLabels(a.tags, lang)[0] ?? tx.someone }))
      .filter((a) => !!a.o);
    return (
      <View style={styles.answers}>
        <Text style={styles.othersKicker}>{tx.othersKicker}</Text>
        {rows.length ? (
          rows.map((a, i) => (
            <View key={i} style={styles.ansRow}>
              <Text style={styles.ansText} numberOfLines={2}>
                {label(a.o!, lang)}
              </Text>
              <Text style={styles.ansWho} numberOfLines={1}>
                {a.who}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.ansMore}>{tx.othersWait}</Text>
        )}
      </View>
    );
  }

  // 1.6.0c: akşam özeti
  function Summary({ s }: { s: InboxSummary }) {
    const r = findReaction(s.activity, s.key);
    if (!r) return null;
    return (
      <View style={styles.sumCard}>
        <Text style={styles.sumCardKicker}>{tx.sumKicker}</Text>
        <Text style={styles.sumCardText}>
          {tx.sumText(activityLabel(s.activity))}
          <Text style={styles.b}>{rx(r, lang)}</Text>
          {tx.sumPost}
        </Text>
        <Text style={styles.sumCardSub}>{tx.sumSub}</Text>
      </View>
    );
  }

  // 1.6.4e: en üstteki teklif kartı
  function IncomingCard({ x }: { x: IncomingOffer }) {
    const r = findReaction(x.activity, x.key);
    const st = offers[x.event];
    const rep = r && x.reply ? r.replies?.find((o) => o.key === x.reply) : null;
    const occ = x.occ ? OCC[x.occ] : null;
    return (
      <View style={styles.incCard}>
        <Text style={styles.when}>
          {clockOf(x.at)}
          <Text style={styles.whenSoft}>{`  ·  ${momentLabel(x.activity, lang)}`}</Text>
        </Text>
        {r ? (
          <Text style={styles.incMsg}>
            {x.theySent ? tx.incSentPre : tx.incSaidPre}
            <Text style={styles.b}>{x.theySent ? rx(r, lang) : rep ? label(rep, lang) : rx(r, lang)}</Text>
            {x.theySent ? tx.incSentPost : tx.incSaidPost}
          </Text>
        ) : null}
        {occ ? <Tags list={[(lang as string) === 'tr' ? occ.tr : occ.en]} /> : null}
        {st === 'friends' ? (
          <Text style={styles.done}>{tx.fFriends}</Text>
        ) : (
          <>
            <Text style={styles.incTitle}>{tx.incTitle}</Text>
            {offerMsg[x.event] ? (
              <Text style={styles.fMsg}>{offerMsg[x.event]}</Text>
            ) : (
              <View style={styles.fBtns}>
                <Pressable
                  onPress={() => answerOffer(x.event, true)}
                  disabled={busy !== null}
                  style={({ pressed }) => [styles.fYes, styles.fYesIn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  {busy === `f${x.event}` ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={[styles.fYesText, { color: NAVY }]}>{tx.fYes}</Text>}
                </Pressable>
                <Pressable
                  onPress={() => answerOffer(x.event, false)}
                  disabled={busy !== null}
                  style={({ pressed }) => [styles.fNo, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.fNoText}>{tx.fNo}</Text>
                </Pressable>
              </View>
            )}
            <Text style={styles.incNote}>{tx.incNote}</Text>
          </>
        )}
      </View>
    );
  }

  // 1.6.1: karşılıklı kartın altında arkadaşlık sorusu
  function FriendAsk({ id }: { id: number }) {
    const st = offers[id];
    if (!st || st === 'skipped') return null;
    if (incomingIds.has(id)) return null; // 1.6.4e: en üstte gösteriliyor
    if (st === 'friends') return <Text style={styles.done}>{tx.fFriends}</Text>;
    if (st === 'waiting')
      return (
        <>
          <View style={styles.fWait}>
            <Text style={styles.fWaitTitle}>{tx.fWait}</Text>
            <Text style={styles.fWaitSub}>{tx.fWaitSub}</Text>
          </View>
          {nudgeAt === `f${id}` ? (
            <NotifNudge
          id={nudgeAt ?? ''}
          source="friend"
          title={tx.nFriend}
          sub={tx.nFriendSub}
          okText={tx.nFriendOk}
          lang={lang}
          style={{ marginTop: 10 }}
        />
          ) : null}
        </>
      );
    const incoming = st === 'incoming';
    return (
      <View style={[styles.fAsk, incoming && styles.fAskIn]}>
        <Text style={styles.fAskTitle}>{incoming ? tx.fIn : tx.fAsk}</Text>
        <Text style={styles.fAskSub}>{incoming ? tx.fInSub : tx.fAskSub}</Text>
        {offerMsg[id] ? (
          <Text style={styles.fMsg}>{offerMsg[id]}</Text>
        ) : (
          <View style={styles.fBtns}>
            <Pressable
              onPress={() => answerOffer(id, true)}
              disabled={busy !== null}
              style={({ pressed }) => [styles.fYes, incoming && styles.fYesIn, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              {busy === `f${id}` ? (
                <ActivityIndicator size="small" color={incoming ? NAVY : '#ffffff'} />
              ) : (
                <Text style={[styles.fYesText, incoming && { color: NAVY }]}>{tx.fYes}</Text>
              )}
            </Pressable>
            <Pressable
              onPress={() => answerOffer(id, false)}
              disabled={busy !== null}
              style={({ pressed }) => [styles.fNo, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={styles.fNoText}>{tx.fNo}</Text>
            </Pressable>
          </View>
        )}
      </View>
    );
  }

  // 1.6.1: sorduğun soruya gelen her cevabın yanında küçük "Arkadaş ol"
  function FriendLink({ id }: { id: number }) {
    const st = offers[id];
    if (!st || st === 'skipped') return null;
    if (st === 'friends') return <Text style={styles.fLinkDone}>🤝</Text>;
    if (st === 'waiting') return <Text style={styles.fLinkDone}>⏳</Text>;
    return (
      <Pressable onPress={() => answerOffer(id, true)} disabled={busy !== null} hitSlop={8} accessibilityRole="button">
        {busy === `f${id}` ? (
          <ActivityIndicator size="small" color={NAVY} />
        ) : (
          <Text style={[styles.fLink, st === 'incoming' && styles.fLinkIn]}>{st === 'incoming' ? tx.fLinkIn : tx.fLink}</Text>
        )}
      </Pressable>
    );
  }

  // 1.6.1: dünkü planın sonucu
  function PlanCard({ p }: { p: InboxPlan }) {
    const plan = planByKey(p.key);
    if (!plan) return null;
    const name = `${plan.emoji} ${label(plan, lang)}`;
    return (
      <View style={styles.card}>
        <Text style={styles.when}>{tx.pKicker}</Text>
        <Text style={styles.msg}>
          {p.did ? tx.pDid(name) : tx.pNot(name)}
          <Text style={styles.b}>{p.did ? tx.pDidB : tx.pNotB}</Text>
        </Text>
        {p.pct !== null ? <Text style={styles.planPct}>{p.did ? tx.pPctDid(p.pct) : tx.pPctNot(p.pct)}</Text> : null}
        {p.did && p.streak >= 2 ? <Text style={styles.done}>{tx.pStreak(p.streak)}</Text> : null}
      </View>
    );
  }

  function Item({ day, item }: { day: string; item: InboxItem }) {
    const r = findReaction(item.activity, item.key);
    if (!r) return null;
    const when = (
      <Text style={styles.when}>
        {clockOf(item.at)}
        <Text style={styles.whenSoft}>{`  ·  ${momentLabel(item.activity, lang)}`}</Text>
      </Text>
    );
    const dot = isNew(item.at) ? <View style={styles.dot} /> : null;

    if (item.t === 'got') {
      const id = `g${item.id}`;
      // 1.6.3: bugün cevap bekleyen tepki de şeftali çerçeveyle öne çıkar
      const waiting = !item.reply && day === today && !!r.replies?.length;
      return (
        <View style={[styles.card, waiting && styles.cardAsk]}>
          {dot}
          {when}
          <Text style={styles.msg}>
            {tx.gotPre}
            <Text style={styles.b}>{rx(r, lang)}</Text>
            {tx.gotPost}
          </Text>
          <Tags list={tagLabels(item.tags, lang)} />
          {r.replies?.length ? (
            <Chips options={item.reply ? r.replies : repliesNow(r) ?? r.replies} chosen={item.reply} id={id} onPick={(k) => answerGot(day, item.id, k)} />
          ) : null}
          {item.reply ? <Text style={styles.done}>{tx.doneGot}</Text> : null}
          {item.reply && item.close ? <Text style={styles.closeLine}>{tx.closedGot(CLOSE_EMOJI[item.close])}</Text> : null}
          {item.reply ? <FriendAsk id={item.id} /> : null}
        </View>
      );
    }

    if (item.t === 'ask') {
      const id = `a${day}:${item.activity}:${item.key}`;
      return (
        <View style={item.stack ? styles.stackWrap : null}>
          {item.stack ? (
            <>
              <View style={[styles.stackLayer, { left: 20, right: 20, bottom: 0, opacity: 0.6 }]} />
              <View style={[styles.stackLayer, { left: 10, right: 10, bottom: 5 }]} />
            </>
          ) : null}
          <View style={[styles.card, !item.reply && styles.cardAsk, item.stack && { marginBottom: 0 }]}>
            {dot}
            {when}
            <Text style={styles.msg}>
              {item.stack ? tx.askMany : tx.askOne}
              <Text style={styles.b}>{rx(r, lang)}</Text>
            </Text>
            {r.replies?.length ? (
              <Chips
                options={item.reply ? r.replies : repliesNow(r) ?? r.replies}
                chosen={item.reply}
                id={id}
                onPick={(k) => answerAsk(day, item.activity, item.key, k)}
              />
            ) : null}
            {item.reply ? <Text style={styles.done}>{tx.doneAsk}</Text> : null}
            {item.reply ? <Others list={item.others} r={r} /> : null}
            {item.reply && item.id ? <FriendAsk id={item.id} /> : null}
          </View>
        </View>
      );
    }

    if (item.t === 'back') {
      const o = r.replies?.find((x) => x.key === item.reply);
      if (!o) return null;
      return (
        <View style={styles.card}>
          {dot}
          <Text style={styles.backTag}>{tx.backTag}</Text>
          {when}
          <Text style={styles.msg}>
            {tx.backPre}
            <Text style={styles.b}>{rx(r, lang)}</Text>
            {tx.backMid}
            <Text style={styles.b}>{label(o, lang)}</Text>
            {tx.backPost}
          </Text>
          <Tags list={tagLabels(item.tags, lang)} />
          {item.close ? (
            <Text style={styles.done}>{tx.closedBack(CLOSE_EMOJI[item.close])}</Text>
          ) : (
            <View style={styles.chips}>
              {(Object.keys(CLOSE_EMOJI) as CloseKey[]).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => sendClose(day, item.id, k)}
                  disabled={busy !== null}
                  style={({ pressed }) => [styles.chip, styles.emojiChip, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                >
                  {busy === `c${item.id}` ? (
                    <ActivityIndicator size="small" color={NAVY} />
                  ) : (
                    <Text style={styles.emojiText}>{CLOSE_EMOJI[k]}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          )}
          <FriendAsk id={item.id} />
        </View>
      );
    }

    // mine
    const answers = item.answers
      .map((a) => ({ o: r.replies?.find((x) => x.key === a.reply), who: tagLabels(a.tags, lang)[0] ?? tx.someone, id: a.id }))
      .filter((a) => !!a.o);
    // 1.6.3: sunucu gruplu cevap gönderiyorsa aynı cevap tek satır; 5'in altında sayı yok
    const groups = item.groups
      .map((g) => ({ ...g, o: r.replies?.find((x) => x.key === g.reply), who: tagLabels(g.tags, lang)[0] ?? tx.someone }))
      .filter((g) => !!g.o);
    const useGroups = groups.length > 0;
    const offerable = !!item.oday && item.oday >= yesterday; // teklifler 48 saat geçerli
    const bucket = (n: number) => (n >= 20 ? tx.gN(20) : n >= 10 ? tx.gN(10) : n >= 5 ? tx.gN(5) : tx.gSame);
    const hasAny = useGroups ? groups.length > 0 : answers.length > 0;
    return (
      <View style={styles.card}>
        {hasAny ? dot : null}
        {when}
        <Text style={styles.msg}>
          {tx.minePre}
          <Text style={styles.b}>{rx(r, lang)}</Text>
          {hasAny ? tx.minePost : tx.mineWait}
        </Text>
        {useGroups ? (
          <View style={styles.answers}>
            {groups.map((g) => {
              const k = `${item.oday}:${item.activity}:${item.key}:${g.reply}`;
              const st = groupSt[k] ?? (g.offered ? 'sent' : undefined);
              return (
                <View key={g.reply} style={styles.gRow}>
                  <View style={styles.ansRow}>
                    <Text style={styles.ansText} numberOfLines={2}>
                      {label(g.o!, lang)}
                    </Text>
                    {g.n === 1 ? (
                      <>
                        <Text style={styles.ansWho} numberOfLines={1}>
                          {g.who}
                        </Text>
                        {g.id && offerable ? <FriendLink id={g.id} /> : null}
                      </>
                    ) : (
                      <Text style={styles.ansWho} numberOfLines={1}>
                        {bucket(g.n)}
                      </Text>
                    )}
                  </View>
                  {(nudgeAt === `G${k}` || (g.id && nudgeAt === `f${g.id}` && g.n === 1)) ? (
                    <NotifNudge
                      id={nudgeAt ?? ''}
          source="friend"
                      title={tx.nFriend}
                      sub={tx.nFriendSub}
                      okText={tx.nFriendOk}
                      lang={lang}
                      style={{ marginTop: 10 }}
                    />
                  ) : null}
                  {g.n > 1 && offerable ? (
                    st ? (
                      <Text style={styles.gDone}>{st === 'sent' ? tx.gSent : st === 'none' ? tx.gNone : st}</Text>
                    ) : (
                      <Pressable
                        onPress={() => answerGroup(item.oday!, item.activity, item.key, g.reply)}
                        disabled={busy !== null}
                        hitSlop={6}
                        style={({ pressed }) => [styles.gBtn, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                      >
                        {busy === `G${k}` ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={styles.gBtnText}>{tx.gAll}</Text>}
                      </Pressable>
                    )
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : answers.length ? (
          <View style={styles.answers}>
            {answers.map((a, i) => (
              <View key={i} style={styles.ansRow}>
                <Text style={styles.ansText} numberOfLines={2}>
                  {label(a.o!, lang)}
                </Text>
                <Text style={styles.ansWho} numberOfLines={1}>
                  {a.who}
                </Text>
                {a.id ? <FriendLink id={a.id} /> : null}
              </View>
            ))}
            {item.more ? <Text style={styles.ansMore}>{tx.andMore}</Text> : null}
          </View>
        ) : null}
      </View>
    );
  }

  // 1.6.3: bugün cevap bekleyenler (tepki ve sorular) günün en üstünde; cevaplanınca normal yerine döner
  const isWaiting = (it: InboxItem, day: string) => {
    if (day !== today) return false;
    if (it.t === 'ask') return !it.reply;
    if (it.t === 'got') return !it.reply && !!findReaction(it.activity, it.key)?.replies?.length;
    return false;
  };
  // 1.6.5q: arkadaş listesinde olmayan (profilsiz) kişi için sohbet açabilmek üzere asgari kayıt
  const fallbackFriend = (id: string, name: string, activityId: string | null): Friend => ({
    id,
    name,
    activityId,
    moodHidden: false,
    startedAt: null,
    occupation: null,
    via: null,
    since: null,
  });
  // 1.6.5o: aynı anın mesajları bir arada; bekleyen/yeni olan an önce
  const groupByMoment = (items: InboxItem[]) => {
    const out: { activity: string; items: InboxItem[] }[] = [];
    for (const it of items) {
      const g = out.find((x) => x.activity === it.activity);
      if (g) g.items.push(it);
      else out.push({ activity: it.activity, items: [it] });
    }
    const hot = (g: { items: InboxItem[] }) => g.items.some((it) => isWaiting(it, today) || isNew(it.at));
    return [...out.filter(hot), ...out.filter((g) => !hot(g))];
  };
  const ordered = (d: InboxDay2) =>
    d.day !== today ? d.items : [...d.items.filter((it) => isWaiting(it, d.day)), ...d.items.filter((it) => !isWaiting(it, d.day))];

  // Cevaplanmamış ya da az önce arkadaş olunan teklifler (hayır denenler kaybolur)
  const incomingOpen = incoming.filter((x) => offers[x.event] === 'incoming' || offers[x.event] === 'friends');
  // 1.6.4u: bölüm sayıları ve hangi bölümle açılacağı (yeni sohbet/teklif varsa Sohbetler)
  // 1.6.4x: Şu An Ekibi en üstte sabit
  const isOfficial = (id: string) => !!friendList.find((x) => x.id === id)?.official;
  const threadsAll = [...(threads ?? [])]
    .filter((x) => !x.box)
    // 1.6.5m: okunmamış mesajı olan sohbetler en üstte (Şu An Ekibi sabit kalır), sonra en yeni
    .sort(
      (a, b) =>
        Number(isOfficial(b.friend)) - Number(isOfficial(a.friend)) ||
        Number(threadNew(b) > 0) - Number(threadNew(a) > 0) ||
        Date.parse(b.at) - Date.parse(a.at)
    );
  // 1.6.4y: Ekip hesabında sadece otomatik mesajların geçtiği sohbetler tek satırda toplanır
  const boxRows = [...(threads ?? [])].filter((x) => x.box).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const boxToday = boxRows.filter((x) => {
    const t = Date.parse(x.at);
    return Number.isFinite(t) && new Date(t).toDateString() === new Date().toDateString();
  }).length;

  const renderThread = (th: FmsgThreadRow) => {
    const nm0 = friendList.find((x) => x.id === th.friend)?.name || th.name || tx.thSomeone;
    // 1.6.5q: profili olmayan kişi arkadaş listesinde dönmüyor; sohbet yine de açılabilsin
    const f = friendList.find((x) => x.id === th.friend) ?? fallbackFriend(th.friend, nm0, th.activity);
    const n = th.box ? 0 : threadNew(th);
    const nm = nm0;
    const act = th.activity && activityInfo ? activityInfo(th.activity) : null;
    return (
      <Pressable
        key={th.friend}
        disabled={!f}
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          if (f) setChatFriend(f);
        }}
        style={({ pressed }) => [styles.cvRow, th.box && styles.cvRowBox, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Avatar name={nm} size={42} uid={th.friend} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.cvTop}>
            <Text style={styles.cvName} numberOfLines={1}>
              {nm}
              {f?.official ? <Text style={styles.cvOfficial}>{tr ? '  ✓ resmi' : '  ✓ official'}</Text> : null}
            </Text>
            <Text style={styles.cvTime}>{threadTime(th.at, tr)}</Text>
          </View>
          {act ? (
            <Text style={styles.cvAct} numberOfLines={1}>
              {act.name}
            </Text>
          ) : null}
          <View style={styles.cvBottom}>
            <Text style={[styles.cvLine, n > 0 && styles.cvLineNew]} numberOfLines={1}>
              {threadLine({ ...th, name: nm }, tr)}
            </Text>
            {n > 0 ? (
              <View style={styles.segCnt}>
                <Text style={styles.segCntText}>{n > 9 ? '9+' : String(n)}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  const boxBlock = boxRows.length ? (
    <>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setBoxOpen((v) => !v);
        }}
        style={({ pressed }) => [styles.boxRow, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityState={{ expanded: boxOpen }}
      >
        <View style={styles.boxIcon}>
          <Text style={{ fontSize: 20 }}>🤖</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.cvName}>{tr ? 'Ekip kutusu' : 'Team inbox'}</Text>
          <Text style={styles.boxSub} numberOfLines={1}>
            {tr
              ? `${boxRows.length} kişi · bugün ${boxToday} yeni · cevaplar otomatik`
              : `${boxRows.length} people · ${boxToday} new today · auto-replied`}
          </Text>
        </View>
        <Text style={styles.boxChevron}>{boxOpen ? '▴' : '▾'}</Text>
      </Pressable>
      {boxOpen ? (
        <View style={styles.boxList}>
          <Text style={styles.boxNote}>
            {tr
              ? 'Bu kişilere sadece otomatik mesajlar gitti. Birine kendin yazarsan sohbet yukarıdaki listene geçer.'
              : 'Only automatic messages so far. Write to someone yourself and the chat moves to your list.'}
          </Text>
          {boxRows.map(renderThread)}
        </View>
      ) : null}
    </>
  ) : null;
  const chatsCount = newCount + incomingOpen.length;
  const todayDay = (days ?? []).find((d) => d.day === today);
  // 1.6.5o: Anlardan sayısı: cevap bekleyenler + son bakıştan beri gelen her şey
  // 1.6.5p: görüldükten sonra sadece cevap bekleyenler sayılır (cevaplanan/okunan sayıdan düşer)
  const hotItem = (it: InboxItem, day: string) => isWaiting(it, day) || (!momentsViewed && isNew(it.at));
  const momentsCount = todayDay ? todayDay.items.filter((it) => hotItem(it, today)).length : 0;
  // 1.6.6s: Önceden bölüm her çizimde yeniden hesaplanıyordu: anlar önce yüklenince "Anlardan" açılıyor,
  // sohbetler gelince (ya da yeni mesaj düşünce) kendiliğinden "Sohbetler"e atlıyordu. Üstelik o kısa anda
  // Anlardan "görüldü" sayılıp sayaç siliniyordu. Artık iki liste de gelince bir kez seçilir ve sabit kalır;
  // kişi dokunmadıkça değişmez. "Görüldü" yalnızca Anlardan gerçekten açıkken işaretlenir.
  const ready = daysLoaded > 0 && threadsLoaded;
  const autoSeg: 'chats' | 'moments' = chatsCount > 0 ? 'chats' : momentsCount > 0 ? 'moments' : threadsAll.length ? 'chats' : 'moments';
  useEffect(() => {
    if (seg === null && ready) setSeg(autoSeg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seg, ready]);
  // Biri yüklenemezse sonsuza kadar beklemesin: 3,5 sn sonra eldekiyle seç
  const autoRef = useRef(autoSeg);
  autoRef.current = autoSeg;
  useEffect(() => {
    if (seg !== null) return;
    const t = setTimeout(() => setSeg((cur) => cur ?? autoRef.current), 3500);
    return () => clearTimeout(t);
  }, [seg]);
  useEffect(() => {
    getTeamDesk().then((d) => {
      if (!d) return;
      setIsTeam(true);
      setDeskOpen(d.open);
      if (takeDeskSeg()) setSeg('desk');
    });
    return onDeskSegRequest(() => {
      if (takeDeskSeg()) setSeg('desk');
    });
  }, []);
  // 1.6.3u: ana ekrandaki "Sen yokken" kartından gelindiyse Anlardan açılır
  useEffect(() => {
    if (takeMomentsSeg()) setSeg('moments');
    return onMomentsSegRequest(() => {
      if (takeMomentsSeg()) setSeg('moments');
    });
  }, []);
  // 1.6.7: kulüp bildiriminden gelindiyse Kulüpler açılır
  useEffect(() => {
    if (takeClubsSeg()) setSeg('clubs');
    return onClubsSegRequest(() => {
      if (takeClubsSeg()) setSeg('clubs');
    });
  }, []);
  const segNow: 'chats' | 'moments' | 'clubs' | 'desk' | null = seg === 'desk' && !isTeam ? 'chats' : seg;
  // 1.6.5o: Anlardan bölümü görüldüyse işaretle (Sohbetler'deyken anlar "görüldü" sayılmasın)
  useEffect(() => {
    if (segNow !== 'moments' || !daysLoaded) return;
    setMomentsViewed(true);
    markInboxSeen().catch(() => {});
    markInboxSeenAt().catch(() => {});
  }, [segNow, daysLoaded]);

  return (
    <View style={{ flex: 1, backgroundColor: BG }}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={{ paddingTop: topInset + 12, paddingHorizontal: 16, paddingBottom: bottomSpace + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headRow}>
          <Text style={styles.title}>{tx.title}</Text>
          {onOpenMe ? <ProfileButton lang={lang} onPress={onOpenMe} /> : null}
        </View>
        <View style={styles.seg}>
          {((isTeam ? ['chats', 'moments', 'clubs', 'desk'] : ['chats', 'moments', 'clubs']) as ('chats' | 'moments' | 'clubs' | 'desk')[]).map((k) => {
            const on = segNow === k;
            const n = k === 'chats' ? chatsCount : k === 'moments' ? momentsCount : k === 'desk' ? deskOpen : 0;
            return (
              <Pressable
                key={k}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setSeg(k);
                }}
                style={[styles.segBtn, on && styles.segOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{k === 'chats' ? tx.segChats : k === 'moments' ? tx.segMoments : k === 'desk' ? 'Destek' : tx.segClubs}</Text>
                {n > 0 ? (
                  <View style={styles.segCnt}>
                    <Text style={styles.segCntText}>{n > 9 ? '9+' : String(n)}</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
        {matched ? (
          <Pressable onPress={() => setMatched(null)} style={styles.matched} accessibilityRole="button">
            <Text style={styles.matchedText}>{tx.fMatched(matched)}</Text>
          </Pressable>
        ) : null}

        {segNow === null ? (
          <ActivityIndicator color={NAVY} style={{ marginTop: 40 }} />
        ) : segNow === 'desk' ? (
          <TeamDesk onCount={setDeskOpen} />
        ) : segNow === 'clubs' ? (
          <ClubsTab lang={lang} onGoNow={onOpenNow} />
        ) : segNow === 'chats' ? (
          <>
            {/* 1.6.5o: SENİ BEKLİYOR: arkadaşlık teklifleri + oyun sırası, tek satırlık şeritler */}
            {incomingOpen.length || gameTurns.length ? <Text style={[styles.kick, { marginTop: 6 }]}>{tr ? 'SENİ BEKLİYOR' : 'WAITING FOR YOU'}</Text> : null}
            {incomingOpen.length > 2 && !incOpen ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIncOpen(true);
                }}
                style={({ pressed }) => [styles.reqRow, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <View style={styles.reqAvs}>
                  {incomingOpen.slice(0, 3).map((x, i) => (
                    <View key={x.event} style={[styles.reqAv, i > 0 && { marginLeft: -8 }]}>
                      <Text style={{ fontSize: 12 }}>👋</Text>
                    </View>
                  ))}
                </View>
                <Text style={styles.reqText}>{tr ? `${incomingOpen.length} arkadaşlık teklifi` : `${incomingOpen.length} friend requests`}</Text>
                <Text style={styles.reqGo}>›</Text>
              </Pressable>
            ) : incomingOpen.length ? (
              <>
                {incomingOpen.map((x) => (
                  <IncomingCard key={x.event} x={x} />
                ))}
                {incomingOpen.length > 2 ? (
                  <Pressable onPress={() => setIncOpen(false)} hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 6 }} accessibilityRole="button">
                    <Text style={styles.reqFold}>{tr ? 'Topla ▴' : 'Collapse ▴'}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
            {gameTurns.length ? (
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  // 1.6.5r: rastgele (isimsiz) oyunda sıra sendeyse oyun ekranı açılır
                  const g0 = gameTurns[0];
                  if (g0.random) {
                    openRandomGames(null);
                    return;
                  }
                  const f = friendList.find((x) => x.id === g0.friend);
                  if (f) setChatFriend(f);
                }}
                style={({ pressed }) => [styles.gameRow, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
              >
                <Text style={styles.gameRowText} numberOfLines={1}>
                  {gameTurns.length === 1 && gameTurns[0].random
                    ? tr
                      ? `🎲 Rastgele ${GAME_META[gameTurns[0].kind].tr} · sıra sende`
                      : `🎲 Random ${GAME_META[gameTurns[0].kind].en} · your turn`
                    : tr
                      ? `🎮 ${gameTurns.length} oyunda sıra sende`
                      : `🎮 Your turn in ${gameTurns.length} game${gameTurns.length > 1 ? 's' : ''}`}
                </Text>
                <View style={styles.gameRowBtn}>
                  <Text style={styles.gameRowBtnText}>{tr ? 'Oyna ›' : 'Play ›'}</Text>
                </View>
              </Pressable>
            ) : null}

            {threadsAll.length || boxRows.length ? (
              <>
                <Text style={[styles.kick, incomingOpen.length || gameTurns.length ? null : { marginTop: 6 }]}>{tx.chatsKick}</Text>
                {threadsAll.length > SEARCH_MIN ? (
                  <SearchBox value={thQ} onChange={setThQ} placeholder={tr ? 'Sohbetlerde ara' : 'Search chats'} />
                ) : null}
                {thQ ? null : boxBlock}
                {(thQ
                  ? threadsAll.filter((th) => nameMatches(friendList.find((x) => x.id === th.friend)?.name || th.name, thQ))
                  : threadsAll
                ).map(renderThread)}
                {thQ && !threadsAll.some((th) => nameMatches(friendList.find((x) => x.id === th.friend)?.name || th.name, thQ)) ? (
                  <Text style={styles.cvEmpty}>{tr ? `“${thQ}” adında sohbet yok.` : `No chat named “${thQ}”.`}</Text>
                ) : null}
              </>
            ) : threads !== null && !incomingOpen.length ? (
              <View style={styles.empty}>
                <Text style={{ fontSize: 44 }}>💬</Text>
                <Text style={styles.emptyTitle}>{tx.chatsEmptyTitle}</Text>
                <Text style={styles.emptyBody}>{tx.chatsEmptyBody}</Text>
                {onOpenFriends ? (
                  <Pressable onPress={onOpenFriends} style={styles.emptyBtn} accessibilityRole="button">
                    <Text style={styles.emptyBtnText}>{tx.chatsEmptyBtn}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </>
        ) : (
          <>
            {/* 1.6.0b: bildirim seçimi (bir kez sorulur, en alttan değiştirilebilir) */}
            {days !== null && (nMode === null || nAsking) ? (
              <View style={styles.nCard}>
                <Text style={styles.nTitle}>{tx.nAsk}</Text>
                <Text style={styles.nSub}>{tx.nSub}</Text>
                <View style={styles.nChips}>
                  {(['instant', 'limited', 'off'] as NotifyMode[]).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => chooseNotify(m)}
                      disabled={nBusy}
                      style={({ pressed }) => [styles.chip, styles.nChip, pressed && { opacity: 0.8 }]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.chipText} numberOfLines={1}>
                        {m === 'instant' ? tx.nInstant : m === 'limited' ? tx.nLimited : tx.nOff}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            {nJust && !nDenied ? <Text style={styles.nDone}>{tx.nDone[nJust]}</Text> : null}
            {nDenied ? <Text style={styles.nDenied}>{tx.nDenied}</Text> : null}

            {days !== null && showWelcome ? (
              <View style={styles.wCard}>
                <View style={styles.wFromRow}>
                  <View style={styles.wLogo}>
                    <Text style={styles.wLogoText}>Ş</Text>
                  </View>
                  <Text style={styles.wFrom}>{tx.wFrom}</Text>
                </View>
                <Text style={styles.wTitle}>{tx.wTitle}</Text>
                {tx.wLines.map((l) => (
                  <Text key={l} style={styles.wLine}>
                    {l}
                  </Text>
                ))}
                <View style={styles.wBtns}>
                  <Pressable
                    onPress={() => {
                      closeWelcome();
                      onOpenNow();
                    }}
                    style={({ pressed }) => [styles.wPick, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.wPickText}>{tx.wPick}</Text>
                  </Pressable>
                  <Pressable onPress={closeWelcome} hitSlop={8} accessibilityRole="button">
                    <Text style={styles.wOk}>{tx.wOk}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            {days === null ? (
              <ActivityIndicator style={{ marginTop: 40 }} color={BRAND} />
            ) : feed.length === 0 && showWelcome ? null : feed.length === 0 ? (
              <View style={styles.empty}>
                <Text style={{ fontSize: 48 }}>📭</Text>
                <Text style={styles.emptyTitle}>{tx.emptyTitle}</Text>
                <Text style={styles.emptyBody}>{failed ? tx.error : tx.emptyBody}</Text>
                {!failed ? (
                  <Pressable onPress={onOpenNow} style={styles.emptyBtn} accessibilityRole="button">
                    <Text style={styles.emptyBtnText}>{tx.emptyBtn}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <>
                {shown.map((d) => (
                  <View key={d.day}>
                    <Text style={styles.day}>{dayName(d.day)}</Text>
                    {d.plan ? <PlanCard p={d.plan} /> : null}
                    {d.summary ? <Summary s={d.summary} /> : null}
                    {d.day === today
                      ? groupByMoment(ordered(d)).map((g) => {
                          // 1.6.5o: bugünün anları gruplu, her anın yanında kırmızı sayı
                          const n = g.items.filter((it) => hotItem(it, d.day)).length;
                          return (
                            <View key={`g:${g.activity}`}>
                              <View style={styles.grpHead}>
                                <Text style={[styles.grpTitle, !n && { color: '#8A93A6' }]} numberOfLines={1}>
                                  {momentLabel(g.activity, lang)}
                                </Text>
                                {n > 0 ? (
                                  <View style={styles.segCnt}>
                                    <Text style={styles.segCntText}>{n > 9 ? '9+' : String(n)}</Text>
                                  </View>
                                ) : null}
                              </View>
                              {g.items.map((it, i) => (
                                <Item key={`${it.t}:${it.activity}:${it.key}:${'id' in it ? it.id : i}`} day={d.day} item={it} />
                              ))}
                            </View>
                          );
                        })
                      : ordered(d).map((it, i) => (
                          <Item key={`${it.t}:${it.activity}:${it.key}:${'id' in it ? it.id : i}`} day={d.day} item={it} />
                        ))}
                    {d.selam || badgeDays[d.day]?.length ? (
                      <View style={styles.card}>
                        {d.selam ? <Text style={styles.line}>{tx.selamGot}</Text> : null}
                        {d.selam && d.day === today && (selamPending.length > 0 || selamDone) ? (
                          selamDone ? (
                            <Text style={styles.done}>{tx.selamSent}</Text>
                          ) : (
                            <Pressable
                              onPress={selamBack}
                              disabled={selamBusy}
                              style={({ pressed }) => [styles.chip, styles.selamBtn, pressed && { opacity: 0.8 }]}
                              accessibilityRole="button"
                            >
                              {selamBusy ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={styles.chipText}>{tx.selamBack}</Text>}
                            </Pressable>
                          )
                        ) : null}
                        {(badgeDays[d.day] ?? []).map((id) => (
                          <Pressable key={id} onPress={showBadges ? () => setBadgesOpen(true) : undefined} accessibilityRole="button">
                            <Text style={[styles.line, d.selam && { marginTop: 4 }]}>{tx.newBadge(badgeName(id, lang))}</Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))}
                {folded ? (
                  <Pressable onPress={() => setUnfolded(true)} style={styles.fold} accessibilityRole="button">
                    <Text style={styles.foldText}>{tx.fold}</Text>
                    <Text style={styles.foldText}>›</Text>
                  </Pressable>
                ) : more ? (
                  <Pressable onPress={loadOlder} style={styles.olderBtn} accessibilityRole="button">
                    {loadingMore ? <ActivityIndicator color={BRAND} /> : <Text style={styles.olderText}>{tx.older}</Text>}
                  </Pressable>
                ) : null}
              </>
            )}

            {nMode && !nAsking ? (
              <Pressable onPress={() => setNAsking(true)} style={styles.nRow} accessibilityRole="button">
                <Text style={styles.nRowText}>{tx.nRow(tx.nNames[nMode] ?? '')}</Text>
                <Text style={styles.nRowLink}>{tx.nChange}</Text>
              </Pressable>
            ) : null}

            {/* İlk günden beri: en altta, küçük */}
            <View style={styles.sum}>
              <View style={styles.sumHead}>
                <Text style={styles.sumKicker}>{tx.since}</Text>
                <Text style={styles.sumDays}>{tx.days(daysHere)}</Text>
              </View>
              {boxes.length ? (
                <View style={styles.boxes}>
                  {boxes.map((b) => (
                    <Pressable
                      key={b.label}
                      onPress={b.onPress}
                      disabled={!b.onPress}
                      style={({ pressed }) => [styles.box, pressed && b.onPress ? { opacity: 0.8 } : null]}
                      accessibilityRole={b.onPress ? 'button' : undefined}
                    >
                      <Text style={styles.boxN}>
                        {b.label.startsWith('👋') ? fmtSelam(b.n, lang as string) : b.n.toLocaleString((lang as string) === 'tr' ? 'tr-TR' : 'en-US')}
                      </Text>
                      <Text style={styles.boxL} numberOfLines={1}>
                        {b.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : showBadges ? (
                <Pressable onPress={() => setBadgesOpen(true)} style={[styles.box, { marginTop: 10 }]} accessibilityRole="button">
                  <Text style={styles.boxL}>🏅 {tx.badges} ›</Text>
                </Pressable>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
      {/* 1.6.4u: sohbet Mesajlar'ın içinde açılır */}
      <FriendChatHost
        key={chatFriend?.id ?? 'none'}
        lang={lang}
        friend={chatFriend}
        suggestKey={chatSuggest}
        topInset={topInset}
        bottomInset={bottomInset}
        myActivityId={myActivityId}
        activityInfo={activityInfo ?? (() => null)}
        onClose={() => {
          setChatFriend(null);
          setChatSuggest(null);
          loadThreads();
        }}
        onPickActivity={(id) => {
          setChatFriend(null);
          onPickActivity?.(id);
        }}
        onGoNow={onOpenNow}
        onGone={() => {
          setChatFriend(null);
          loadThreads();
        }}
      />
      <FriendProfileSheet
        visible={profileFor !== null || groupProfile !== null}
        lang={lang}
        onClose={(saved) => {
          const id = profileFor;
          const g = groupProfile;
          setProfileFor(null);
          setGroupProfile(null);
          if (saved && id !== null) setTimeout(() => answerOffer(id, true), 250);
          else if (saved && g) setTimeout(() => answerGroup(g.day, g.activity, g.key, g.reply), 250);
        }}
      />
    </View>
  );
}

function addDays(day: string, n: number): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const styles = StyleSheet.create({
  title: { fontFamily: F.bold, fontSize: 28, letterSpacing: -0.6, color: NAVY },
  // 1.6.4c: sohbetler
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#7A7F94', marginTop: 16, marginBottom: 8, marginLeft: 2 },
  thBox: { backgroundColor: '#ffffff', borderRadius: 20, overflow: 'hidden' },
  thBoxNew: { borderWidth: 1.5, borderColor: PINK },
  incCard: { backgroundColor: '#ffffff', borderRadius: 20, borderWidth: 1.5, borderColor: PEACH, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 9 },
  incMsg: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: NAVY, marginTop: 4 },
  incTitle: { fontFamily: F.bold, fontSize: 14.5, color: NAVY, marginTop: 10 },
  incNote: { fontFamily: F.medium, fontSize: 11.5, color: '#9AA0B4', marginTop: 8, lineHeight: 16 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  seg: { flexDirection: 'row', backgroundColor: '#E8EAF2', borderRadius: 12, padding: 3, marginTop: 12, marginBottom: 6 },
  // 164e: rozet köşede (yazıyı sıkıştırmaz); ekip hesabında 4 bölüm de sığar
  segBtn: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 4, borderRadius: 10 },
  segOn: { backgroundColor: '#ffffff', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { flexShrink: 1, fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94' },
  segTextOn: { color: NAVY },
  segCnt: { position: 'absolute', top: -5, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: '#E5484D', paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#E8EAF2' },
  segCntText: { fontFamily: F.bold, fontSize: 10, color: '#ffffff' },
  cvEmpty: { fontFamily: F.medium, fontSize: 13.5, color: '#7A7F94', textAlign: 'center', marginVertical: 12 },
  cvRow: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#ffffff', borderRadius: 16, padding: 12, marginBottom: 8 },
  // 1.6.5o
  grpHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 2, paddingHorizontal: 2 },
  grpTitle: { flexShrink: 1, fontFamily: 'DMSans_700Bold', fontSize: 14, color: NAVY },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF4E8', borderWidth: 1.5, borderColor: '#F8C99B', borderRadius: 16, paddingVertical: 11, paddingHorizontal: 12, marginBottom: 8 },
  reqAvs: { flexDirection: 'row' },
  reqAv: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#F8C99B', borderWidth: 2, borderColor: '#FFF4E8', alignItems: 'center', justifyContent: 'center' },
  reqText: { flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#9A4A12' },
  reqGo: { fontFamily: 'DMSans_700Bold', fontSize: 20, color: '#9A4A12' },
  reqFold: { fontFamily: 'DMSans_700Bold', fontSize: 12.5, color: '#9A4A12' },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#7C3AED', borderRadius: 16, paddingVertical: 10, paddingLeft: 14, paddingRight: 10, marginBottom: 8 },
  gameRowText: { flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#ffffff' },
  gameRowBtn: { backgroundColor: '#ffffff', borderRadius: 10, paddingVertical: 6, paddingHorizontal: 10 },
  gameRowBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 12.5, color: '#7C3AED' },
  gameBanner: { backgroundColor: '#7C3AED', borderRadius: 20, padding: 14, marginTop: 8, marginBottom: 6 },
  gameBannerTitle: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#ffffff' },
  gameBannerSub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  gameBannerBtn: { backgroundColor: '#ffffff', borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginTop: 10 },
  gameBannerBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 13.5, color: '#7C3AED' },
  cvRowBox: { marginBottom: 6, paddingVertical: 10 },
  boxRow: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#EEF0FF', borderRadius: 16, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: '#D9DCFA' },
  boxIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  boxSub: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#5B5FC7', marginTop: 2 },
  boxChevron: { fontSize: 16, color: '#5B5FC7', paddingHorizontal: 4 },
  boxList: { marginLeft: 12, paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: '#D9DCFA', marginBottom: 8 },
  boxNote: { fontFamily: 'DMSans_500Medium', fontSize: 12, lineHeight: 17, color: '#7A7F94', marginBottom: 8 },
  cvAv: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#E8ECF6', alignItems: 'center', justifyContent: 'center' },
  cvAvText: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  cvTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cvName: { fontFamily: F.bold, fontSize: 15, color: NAVY, flexShrink: 1 },
  cvOfficial: { fontFamily: F.bold, fontSize: 11.5, color: BRAND },
  cvTime: { fontFamily: F.medium, fontSize: 11.5, color: '#9AA0B4' },
  cvAct: { fontFamily: F.bold, fontSize: 12, color: GREEN, marginTop: 1 },
  cvBottom: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  cvLine: { flex: 1, fontFamily: F.medium, fontSize: 13.5, color: '#5D6478' },
  cvLineNew: { fontFamily: F.bold, color: NAVY },
  fmCard: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#ffffff', borderRadius: 20, borderWidth: 1.5, borderColor: PINK, padding: 12, marginTop: 14 },
  fmIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FDE8EF', alignItems: 'center', justifyContent: 'center' },
  fmTitle: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  fmSub: { fontFamily: F.medium, fontSize: 13, color: '#5B6178', marginTop: 2 },
  fmCnt: { backgroundColor: PINK, borderRadius: 11, minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  fmCntText: { fontFamily: F.bold, fontSize: 12, color: '#ffffff' },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 8, marginLeft: 2 },
  kickNew: { backgroundColor: PINK, borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  kickNewText: { fontFamily: F.bold, fontSize: 11, color: '#ffffff' },
  thRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#F0F1F5' },
  thLast: { borderBottomWidth: 0 },
  thAct: { position: 'absolute', right: -3, bottom: -3, width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#ffffff' },
  thName: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  thLine: { fontFamily: F.medium, fontSize: 13, color: '#5B6178', marginTop: 2 },
  thLineB: { fontFamily: F.bold, color: NAVY },
  thRight: { alignItems: 'flex-end', gap: 5 },
  thTime: { fontFamily: F.medium, fontSize: 11.5, color: '#9AA0B4' },
  thPill: { backgroundColor: PINK, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 8 },
  thPillText: { fontFamily: F.bold, fontSize: 11, color: '#ffffff' },
  thDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: PINK },
  thMore: { paddingVertical: 11, alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F0F1F5' },
  thMoreText: { fontFamily: F.bold, fontSize: 13, color: BRAND },
  thStart: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFF4EA', alignItems: 'center', justifyContent: 'center' },
  thYaz: { backgroundColor: PEACH, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13 },
  thYazText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  subtitle: { fontFamily: F.medium, fontSize: 13, color: '#7A7F94', marginTop: 2, marginBottom: 4 },
  day: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#7A7F94', marginTop: 16, marginBottom: 8, marginLeft: 2 },
  card: { backgroundColor: '#ffffff', borderRadius: 20, paddingVertical: 13, paddingHorizontal: 14, marginBottom: 9 },
  cardAsk: { borderWidth: 1.5, borderColor: PEACH },
  dot: { position: 'absolute', left: -3, top: 18, width: 7, height: 7, borderRadius: 4, backgroundColor: PINK },
  when: { fontFamily: F.bold, fontSize: 11.5, color: '#9A5A2C', letterSpacing: 0.3 },
  whenSoft: { fontFamily: F.medium, color: '#7A7F94' },
  msg: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: NAVY, marginTop: 5 },
  b: { fontFamily: F.bold },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7 },
  tag: {
    fontFamily: F.bold,
    fontSize: 11.5,
    color: BRAND,
    backgroundColor: '#F1F0FE',
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 9,
    overflow: 'hidden',
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  chip: {
    borderWidth: 1.5,
    borderColor: '#D9DCE8',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    minHeight: 34,
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  chipOn: { backgroundColor: PEACH, borderColor: PEACH },
  chipText: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  done: { fontFamily: F.bold, fontSize: 12.5, color: GREEN, marginTop: 8 },
  stackWrap: { paddingBottom: 10, marginBottom: 9 },
  stackLayer: { position: 'absolute', height: 20, backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 1, borderColor: '#E3E6EF' },
  backTag: {
    alignSelf: 'flex-start',
    fontFamily: F.bold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: '#ffffff',
    backgroundColor: PINK,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 9,
    overflow: 'hidden',
    marginBottom: 6,
  },
  answers: { borderTopWidth: 1, borderTopColor: '#EEF0F6', marginTop: 9, paddingTop: 3 },
  ansRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 6 },
  ansText: { flex: 1, fontFamily: F.bold, fontSize: 14, color: NAVY },
  ansWho: { fontFamily: F.medium, fontSize: 12, color: '#7A7F94', maxWidth: 130 },
  ansMore: { fontFamily: F.medium, fontSize: 12.5, color: '#7A7F94', marginTop: 7 },
  gRow: { marginTop: 2 },
  gBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFF1E6',
    borderWidth: 1.5,
    borderColor: PEACH,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 11,
    marginTop: 6,
    minHeight: 32,
    justifyContent: 'center',
  },
  gBtnText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  gDone: { fontFamily: F.bold, fontSize: 12.5, color: '#7A7F94', marginTop: 6 },
  line: { fontFamily: F.medium, fontSize: 14.5, color: NAVY, lineHeight: 20 },
  fold: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  foldText: { fontFamily: F.bold, fontSize: 14, color: BRAND },
  sum: { backgroundColor: NAVY, borderRadius: 20, padding: 13, marginTop: 14 },
  sumHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumKicker: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8, color: PEACH },
  sumDays: { fontFamily: F.medium, fontSize: 12.5, color: '#B8C0D8' },
  boxes: { flexDirection: 'row', gap: 8, marginTop: 10 },
  box: { flex: 1, backgroundColor: 'rgba(255,255,255,0.09)', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 11 },
  boxN: { fontFamily: F.bold, fontSize: 18, color: '#ffffff' },
  boxL: { fontFamily: F.medium, fontSize: 12, color: '#C9D0E4', marginTop: 2 },
  empty: { alignItems: 'center', marginTop: 40, marginBottom: 10, paddingHorizontal: 12 },
  emptyTitle: { fontFamily: F.bold, fontSize: 18, color: NAVY, marginTop: 8 },
  emptyBody: { fontFamily: F.medium, fontSize: 14, color: '#7A7F94', textAlign: 'center', lineHeight: 20, marginTop: 6 },
  emptyBtn: { backgroundColor: BRAND, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 18, marginTop: 14 },
  emptyBtnText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  nCard: { backgroundColor: '#ffffff', borderRadius: 20, padding: 14, marginTop: 12, borderWidth: 1.5, borderColor: '#E5E3FD' },
  nTitle: { fontFamily: F.bold, fontSize: 15, lineHeight: 21, color: NAVY },
  nSub: { fontFamily: F.medium, fontSize: 12.5, color: '#7A7F94', marginTop: 3 },
  selamBtn: { alignSelf: 'flex-start', marginTop: 10, backgroundColor: PEACH, borderColor: PEACH },
  nChips: { flexDirection: 'row', gap: 7, marginTop: 10 },
  nChip: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  nDone: { fontFamily: F.bold, fontSize: 13, color: GREEN, marginTop: 10, marginLeft: 2 },
  nDenied: { fontFamily: F.medium, fontSize: 12.5, color: '#9A5A2C', marginTop: 8, lineHeight: 18 },
  nRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingHorizontal: 4 },
  nRowText: { fontFamily: F.medium, fontSize: 13, color: '#7A7F94' },
  nRowLink: { fontFamily: F.bold, fontSize: 13, color: BRAND },
  closeLine: {
    fontFamily: F.bold,
    fontSize: 13.5,
    color: NAVY,
    backgroundColor: '#FFF4EA',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginTop: 9,
    overflow: 'hidden',
  },
  emojiChip: { paddingHorizontal: 14, minWidth: 52, alignItems: 'center' },
  emojiText: { fontSize: 19 },
  othersKicker: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.8, color: '#7A7F94', marginTop: 7 },
  sumCard: { backgroundColor: NAVY, borderRadius: 20, padding: 14, marginBottom: 9 },
  sumCardKicker: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.9, color: PEACH },
  sumCardText: { fontFamily: F.medium, fontSize: 15, lineHeight: 21, color: '#ffffff', marginTop: 6 },
  sumCardSub: { fontFamily: F.medium, fontSize: 12.5, color: '#B8C0D8', marginTop: 6 },
  wCard: { backgroundColor: '#ffffff', borderRadius: 20, padding: 15, marginTop: 14, borderWidth: 2, borderColor: PEACH },
  wFromRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wLogo: { width: 24, height: 24, borderRadius: 7, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  wLogoText: { fontFamily: F.bold, fontSize: 13, color: PEACH },
  wFrom: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.6, color: '#B9772F' },
  wTitle: { fontFamily: F.bold, fontSize: 16.5, lineHeight: 22, color: NAVY, marginTop: 9 },
  wLine: { fontFamily: F.medium, fontSize: 13.5, color: '#3D4260', marginTop: 6 },
  wBtns: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 13 },
  wPick: { backgroundColor: NAVY, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 14 },
  wPickText: { fontFamily: F.bold, fontSize: 13.5, color: '#ffffff' },
  wOk: { fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94' },
  fAsk: { marginTop: 10, backgroundColor: '#F1F0FE', borderRadius: 14, padding: 11 },
  fAskIn: { backgroundColor: '#FFF1E6', borderWidth: 1.5, borderColor: '#F4B88A' },
  fAskTitle: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  fAskSub: { fontFamily: F.medium, fontSize: 12, color: '#5B6078', marginTop: 2, lineHeight: 17 },
  fBtns: { flexDirection: 'row', gap: 7, marginTop: 9, flexWrap: 'wrap' },
  fYes: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, minHeight: 34, justifyContent: 'center' },
  fYesIn: { backgroundColor: '#F4B88A' },
  fYesText: { fontFamily: F.bold, fontSize: 13, color: '#ffffff' },
  fNo: { borderWidth: 1.5, borderColor: '#D9DCE8', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13, backgroundColor: '#ffffff', minHeight: 34, justifyContent: 'center' },
  fNoText: { fontFamily: F.bold, fontSize: 13, color: '#5B6078' },
  fMsg: { fontFamily: F.bold, fontSize: 12.5, color: '#9A5A2C', marginTop: 8 },
  fLink: { fontFamily: F.bold, fontSize: 12.5, color: '#3F3BC9' },
  fLinkDone: { fontFamily: F.bold, fontSize: 14 },
  fLinkIn: { color: '#B5652A' },
  fWait: { marginTop: 10, backgroundColor: '#FFF4EA', borderRadius: 14, padding: 11 },
  fWaitTitle: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  fWaitSub: { fontFamily: F.medium, fontSize: 12, color: '#7A7F94', marginTop: 2, lineHeight: 17 },
  matched: { backgroundColor: NAVY, borderRadius: 16, padding: 12, marginTop: 10 },
  matchedText: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#ffffff' },
  planPct: { fontFamily: F.medium, fontSize: 13.5, color: '#5B6078', marginTop: 4, lineHeight: 19 },
  olderBtn: { alignSelf: 'center', marginTop: 6, paddingVertical: 10, paddingHorizontal: 18 },
  olderText: { fontFamily: F.bold, fontSize: 14, color: BRAND },
});
