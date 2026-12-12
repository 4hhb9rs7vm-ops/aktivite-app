// Arkadaşlar sekmesi: ilk açılış (görünen ad + tek kural), arkadaş listesi, QR ile ekleme,
// sessize alma, arkadaşlıktan çıkarma ve şikayet. Arkadaşlar sadece birbirinin ŞU ANKİ anını görür.
// 1.5.0: "Sor" düğmesi (şu an bir an seçmemiş arkadaşa "Şu an ne yapıyorsun?" bildirimi) ve
// listenin altında "Arkadaşlarım bana sorabilsin" ayarı.
// 1.5.1: link / kod ile davet (uzaktaki arkadaş). Linki açan kişi "Kabul et" derse hemen arkadaş olurlar,
// davet edene haber gider. Yeni arkadaş uyarısı, bildirim kapalı kartı ve aktif davet listenin üstünde.
import { ComponentType, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ProfileButton } from '@/components/ProfileButton';
import { NudgeCard } from '@/components/NudgeCard';
import { SimilarPeople } from '@/components/SimilarPeople';
import { FriendCard } from '@/components/FriendCard';
import { getSimilar, onSimilarChange, onSimilarSegRequest, takeSimilarSeg } from '@/lib/similar';
import {
  ActivityIndicator,
  Alert,
  AppState,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SearchBox, SEARCH_MIN, nameMatches } from '@/components/SearchBox';
import { getFriendsMedia, mediaLine, type FriendsMedia } from '@/lib/media';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { Lang } from '@/lib/i18n';
import {
  Friend,
  FRIEND_LIMIT,
  friendOccLabel,
  getFriends,
  isFriendsSetup,
  loadMutes,
  removeFriend,
  reportFriend,
  blockFriend,
  ReportReason,
  saveMutes,
  setupFriends,
  TERMS_URLS,
  wakeTimeText,
} from '@/lib/friends';
import { checkDisplayName, cleanDisplayName, Me, NAME_MAX, nameError, nameLength } from '@/lib/me';
import { Avatar, QrSheet } from '@/components/QrSheet';
import { AvatarNudge } from '@/components/AvatarBuilder';
import { FriendChat } from '@/components/FriendChat';
import { getFmNotify, setFmNotify, getFriendMsgState, getFriendThreads, onCloseChats, threadLine, threadNew, threadTime, type FmsgThreadRow, loadFmsgCatalog } from '@/lib/friendMsgs';
import { momentLabel } from '@/lib/inbox';
import { setOverlayBusy, whenOverlayFree } from '@/lib/overlay';
import { hasNotificationPermission, requestNotificationPermission } from '@/lib/notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AskResult, getAllowAsks, recentAsks, registerPushToken, sendAsk, setAllowAsks } from '@/lib/ask';
import {
  cancelSentRequest,
  clearLaterInvite,
  cleanCode,
  createInvite,
  CreateInviteResult,
  decideInviteRequest,
  enableInviteNotifications,
  getInviteRequests,
  getLaterInvite,
  getMyInvites,
  getSentRequests,
  Invite,
  inviteMessage,
  InviteRequest,
  isValidCode,
  LaterInvite,
  onInviteCode,
  onInvitesChanged,
  requestInvite,
  RequestInviteResult,
  revokeInvite,
  SentRequest,
  shareInviteOther,
  shareInviteWhatsApp,
  takeNewFriends,
} from '@/lib/invite';

const NOTIF_CARD_KEY = 'notif_card_hide_until'; // "Bildirimlerin kapalı" kartı kapatılınca 7 gün gösterme

const BG = '#F4F5F7';
const INK = '#16161A';
const SOFT = '#4A4E5A';
const MUTED = '#6B6F7B';
const ACCENT = '#3F3BC9';
const DANGER = '#B3261E';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

export type ActivityInfo = {
  name: string;
  Icon: ComponentType<{ size?: number; color?: string; weight?: any }>;
  fg: string;
  bg: string;
};

const T = {
  tr: {
    title: 'Arkadaşlar',
    lead: 'Arkadaşlarının şu anki anları. Sadece senin onayladığın kişiler burada.',
    qr: 'QR ile ekle',
    link: 'Link ile davet et',
    setupTitle: 'Önce iki küçük adım',
    setupText: 'Arkadaşların sadece şu anki anını görür. Sohbet yok, geçmiş yok.',
    step1: '1. Görünen adını seç',
    step1Sub: 'Gerçek adın olması gerekmez. Sadece arkadaşların görür.',
    namePh: 'Örn. Ayşe ya da Kahve 🐱',
    step2: '2. Tek kuralımız',
    rule: 'Görünen adımda küfür, hakaret ya da başkasını taklit eden bir ad kullanmayacağım.',
    readTerms: 'Kullanım şartlarını oku',
    start: 'Kabul et ve devam et',
    ruleMissing: 'Devam etmek için kuralı onayla.',
    emptyTitle: 'Arkadaşını ekle, birlikte yapın',
    emptyText: 'Ne yaptığını gör, hazır mesajla yaz. Yazmak yok, garip mesaj yok.',
    ePrevMe: '📚 Hadi birlikte ders çalışalım',
    ePrevThem: 'Olur 👍',
    ePrevBoth: '📚 İkiniz de ders çalışıyor',
    eCta: '🔗 Arkadaşına davet gönder',
    eQr: 'Yanındaysa QR okut',
    moreTitle: 'Bir arkadaşını daha ekle',
    moreSub: 'Okul, iş, ev arkadaşın… birlikte yapın',
    moreBtn: 'Davet et',
    noMoment: 'Şu an bir an seçmedi',
    moodHidden: 'Ruh halini gizli tutuyor',
    same: 'Seninle aynı',
    muted: 'Sessizde',
    count: (n: number) => (n > FRIEND_LIMIT ? `${n}` : `${n} / ${FRIEND_LIMIT}`), // 1.6.6z: sınırı aşan (ekip) hesapta "179 / 50" yazmasın
    loadError: 'Liste yüklenemedi. Aşağı çekip yenile.',
    mute: 'Bildirimlerini sessize al',
    unmute: 'Sessizden çıkar',
    muteSub: (n: string) => `${n} seninle aynı anı yaşadığında haber gelmez.`,
    remove: 'Arkadaşlıktan çıkar',
    removeSub: (_n: string) => 'İkinizin listesinden de anında silinir. Karşı tarafa bildirim gitmez.',
    removeAsk: (n: string) => `${n} çıkarılsın mı?`,
    removeAskText:
      'Aranızdaki tüm mesajlar iki tarafta da silinecek. Bu kişi arkadaş listende olmayacak; uygulamayı silip tekrar yüklesen de geri gelmez.',
    // 1.6.4: mesajlar ve özet
    write: 'Yaz',
    sumLine: (n: number, m: number, i: number) => `${n} arkadaş · anlardan ${m}, davetle ${i}`,
    sumActive: (n: number) => `🟢 Şu an ${n} arkadaşın bir an seçti`,
    sumPending: (n: number) => (n === 1 ? '💬 Bir arkadaşın cevabını bekliyor' : `💬 ${n} arkadaşın cevabını bekliyor`),
    newMsgsHead: 'YENİ MESAJLAR',
    removeYes: 'Çıkar',
    blockYes: 'Engelle',
    blockDone: 'Engellendi. Seni bir daha ekleyemez, oyuna çağıramaz ve rastgele oyunda karşına çıkmaz.',
    report: 'Şikayet et',
    reportSub: (n: string) => `Bir neden seçersin, ${n} listenden çıkarılır ve engellenir.`,
    reportTitle: (_n: string) => 'Neden şikayet ediyorsun?',
    reportText: (_n: string) => 'Şikayetin 24 saat içinde incelenir. Kimin şikayet ettiği söylenmez.',
    reasons: {
      name: 'Görünen adı uygunsuz',
      harassment: 'Uygulama dışında beni rahatsız ediyor',
      other: 'Başka bir neden',
    } as Record<ReportReason, string>,
    reportYes: 'Şikayet et ve engelle',
    reportDone: 'Şikayetin alındı',
    reportDoneText: 'Teşekkürler. 24 saat içinde inceleyeceğiz.',
    cancel: 'Vazgeç',
    error: 'Bir sorun oluştu',
    errorText: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    ok: 'Tamam',
    ask: 'Sor',
    asked: 'Soruldu',
    askDone: (n: string) => `Soru gitti. ${n} bir an seçince sana haber vereceğiz.`,
    askMsg: {
      cooldown: (_n: string) => 'Az önce sordun. Aynı kişiye 4 saatte bir sorabilirsin.',
      limit: (n: string) => `${n} bugün yeterince soru aldı. Yarın tekrar dene.`,
      off: (n: string) => `${n} soru almayı kapatmış.`,
      quiet: (n: string) => `${n} için şu an sessiz saat (23:00–08:00). Sabah 08:00'den sonra sorabilirsin.`,
      no_device: (n: string) => `${n} bildirimlerini kapatmış, soru ulaşmıyor.`,
    } as Record<Exclude<AskResult, 'ok' | 'not_friend' | 'network'>, (n: string) => string>,
    fmTitle: 'Arkadaşım an seçince haber ver',
    fmSub: 'Ona yazmak için bir sebep: günde en fazla 1 bildirim, gece gelmez.',
    allowTitle: 'Arkadaşlarım bana sorabilsin',
    allowSub: '"Şu an ne yapıyorsun?" bildirimi. Bir kişiye günde en fazla 3 soru, gece gelmez.',
    // Davet
    requestsHead: (n: number) => `BEKLEYEN İSTEKLER · ${n}`,
    requestSub: (ago: string) => `Davetine katıldı · ${ago}`,
    approve: 'Onayla',
    approved: (n: string) => `${n} artık arkadaşın 🎉`,
    rejectAsk: (n: string) => `${n} reddedilsin mi?`,
    rejectText: 'Karşı tarafa bildirim gitmez.',
    rejectYes: 'Reddet',
    activeHead: 'AKTİF DAVETİN',
    sentHead: (n: number) => `GÖNDERDİĞİN İSTEKLER · ${n}`,
    sentSub: (ago: string) => `Onay bekleniyor · ${ago}`,
    cancelReqAsk: 'İstek iptal edilsin mi?',
    cancelReqText: (n: string) => `${n} isteğini artık görmeyecek.`,
    cancelReqYes: 'İsteği iptal et',
    activeTitle: (u: number, m: number) => `${u} / ${m} kişi katıldı`,
    activeSub: (left: string) => `${left} geçerli`,
    share: 'Paylaş',
    revoke: 'İptal',
    revokeAsk: 'Davet iptal edilsin mi?',
    revokeText: 'Bu kod artık çalışmaz. Gelmiş istekler listende kalır.',
    friendsHead: 'ARKADAŞLARIN',
    haveCode: 'Davet kodum var',
    inviteReady: 'Davetin hazır 🎉',
    inviteReadySub: 'Linki sadece eklemek istediğin kişiye gönder; linke dokunan doğrudan arkadaşın olur.\n7 gün geçerli · en fazla 10 kişi',
    inviteCodeLabel: 'DAVET KODU',
    sendWhatsApp: "WhatsApp'ta gönder",
    sendOther: 'Başka yolla paylaş',
    inviteNote: 'Linki açıp kabul eden arkadaşın olur, ikiniz de 30 puan kazanırsınız.\nİstemediğin biri eklenirse listeden kaldırabilirsin.',
    inviteErr: {
      no_profile: 'Önce görünen adını seç.',
      limit_me: 'Arkadaş sınırına ulaştın (50).',
      daily_limit: 'Bugün yeterince davet oluşturdun. Yarın tekrar dene.',
      busy: 'Şu an kod üretilemedi. Biraz sonra tekrar dene.',
      network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    } as Record<Exclude<CreateInviteResult, { ok: true }>['error'], string>,
    codeTitle: 'Davet kodun var mı?',
    codeSub: 'Arkadaşının gönderdiği 4 haneli kodu yaz (ör. K472).',
    codeSend: 'Arkadaş ol',
    codeHint: 'Yanlış kodu çok kez denersen 1 saat beklersin.',
    ownCodeTitle: 'Bu senin davet kodun 🙂',
    ownCodeText: 'Linki arkadaşına gönder. O açıp kabul edince arkadaş olursunuz.',
    codeErr: {
      no_profile: 'Önce görünen adını seç.',
      too_many: 'Çok fazla deneme yaptın. 1 saat sonra tekrar dene.',
      not_found: 'Bu kod bulunamadı ya da süresi doldu.',
      full: 'Bu davet doldu. Arkadaşından yeni bir kod iste.',
      self: 'Bu senin kendi davet kodun.',
      already: 'Zaten arkadaşsınız.',
      pending: 'İsteğin zaten gönderildi, onay bekleniyor.',
      limit_me: 'Arkadaş sınırına ulaştın (50).',
      limit_them: 'Arkadaşının listesi dolu (50).',
      network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    } as Record<Exclude<RequestInviteResult, { ok: true }>['error'], string>,
    sentTitle: 'Artık arkadaşsınız 🎉',
    sentText: (n: string) => `${n || 'Arkadaşın'} listene eklendi. Şu anki anını görebilir, ona “Şu an ne yapıyorsun?” diye sorabilirsin 👀`,
    newFriend: (names: string) => `🎉 ${names} arkadaşın oldu`,
    newFriendSub: 'Listene eklendi.',
    metVia: (m: string) => `${m} tanıştınız`,
    fresh: 'YENİ',
    removeShort: 'Kaldır',
    notifOffTitle: '🔕 Bildirimlerin kapalı',
    notifOffText: 'Arkadaşların “Şu an ne yapıyorsun?” diye sorunca ya da davetinle eklenince haber alamazsın.',
    notifOn: 'Aç',
    laterTitle: (n: string) => `${n || 'Arkadaşın'} seni eklemek istiyor 👋`,
    laterSub: (left: string) => `Bekleyen davet · ${left} kaldı`,
    laterAccept: 'Kabul et',
    laterDeleteAsk: 'Davet silinsin mi?',
    laterDeleteText: 'Arkadaşına bir şey gitmez. Sonra eklemek istersen yeni bir link isteyebilirsin.',
    laterDelete: 'Sil',
    decideErr: {
      not_found: 'Bu istek artık geçerli değil.',
      limit_me: 'Arkadaş sınırına ulaştın (50).',
      limit_them: 'Arkadaşının listesi dolu (50).',
      network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    } as Record<'not_found' | 'limit_me' | 'limit_them' | 'network', string>,
    agoMin: (n: number) => (n < 1 ? 'az önce' : `${n} dk önce`),
    agoHour: (n: number) => `${n} sa önce`,
    leftHour: (n: number) => `${n} sa`,
    leftMin: (n: number) => `${n} dk`,
  },
  en: {
    title: 'Friends',
    lead: "Your friends' current moments. Only people you've approved appear here.",
    qr: 'Add with QR',
    link: 'Invite with link',
    setupTitle: 'Two quick steps first',
    setupText: 'Your friends only see your current moment. No chat, no history.',
    step1: '1. Choose your display name',
    step1Sub: "It doesn't have to be your real name. Only your friends see it.",
    namePh: 'e.g. Alex or Coffee 🐱',
    step2: '2. Our one rule',
    rule: "I won't use swear words, insults or someone else's identity in my display name.",
    readTerms: 'Read the terms of use',
    start: 'Agree and continue',
    ruleMissing: 'Accept the rule to continue.',
    emptyTitle: 'Add a friend, do it together',
    emptyText: 'See what they are up to and send a ready-made message. No typing, no weird messages.',
    ePrevMe: "📚 Let's study together",
    ePrevThem: 'Sure 👍',
    ePrevBoth: '📚 You are both studying',
    eCta: '🔗 Send your friend an invite',
    eQr: 'Next to you? Scan a QR',
    moreTitle: 'Add one more friend',
    moreSub: 'School, work, roommates… do it together',
    moreBtn: 'Invite',
    noMoment: "Hasn't picked a moment",
    moodHidden: 'Keeps their mood private',
    same: 'Same as you',
    muted: 'Muted',
    count: (n: number) => (n > FRIEND_LIMIT ? `${n}` : `${n} / ${FRIEND_LIMIT}`), // 1.6.6z: sınırı aşan (ekip) hesapta "179 / 50" yazmasın
    loadError: "Couldn't load the list. Pull down to refresh.",
    mute: 'Mute notifications',
    unmute: 'Unmute',
    muteSub: (n: string) => `You won't be notified when ${n} shares your moment.`,
    remove: 'Remove friend',
    removeSub: (n: string) => `Removed from both lists right away. ${n} won't be notified.`,
    removeAsk: (n: string) => `Remove ${n}?`,
    removeAskText:
      "All your messages will be deleted on both sides. This person won't be in your friends list, even if you delete and reinstall the app.",
    write: 'Write',
    sumLine: (n: number, m: number, i: number) => `${n} friends · ${m} from moments, ${i} by invite`,
    sumActive: (n: number) => `🟢 ${n} of your friends picked a moment`,
    sumPending: (n: number) => (n === 1 ? '💬 A friend is waiting for your reply' : `💬 ${n} friends are waiting for your reply`),
    newMsgsHead: 'NEW MESSAGES',
    removeYes: 'Remove',
    blockYes: 'Block',
    blockDone: "Blocked. They can't add you, invite you or match with you again.",
    report: 'Report',
    reportSub: (n: string) => `Pick a reason; ${n} will be removed and blocked.`,
    reportTitle: (n: string) => `Why are you reporting ${n}?`,
    reportText: (n: string) => `We review reports within 24 hours. ${n} won't be told who reported.`,
    reasons: {
      name: 'Inappropriate display name',
      harassment: 'Bothering me outside the app',
      other: 'Another reason',
    } as Record<ReportReason, string>,
    reportYes: 'Report and block',
    reportDone: 'Report received',
    reportDoneText: "Thanks. We'll review it within 24 hours.",
    cancel: 'Cancel',
    error: 'Something went wrong',
    errorText: "Couldn't connect. Check your internet and try again.",
    ok: 'OK',
    ask: 'Ask',
    asked: 'Asked',
    askDone: (n: string) => `Sent. We'll let you know when ${n} picks a moment.`,
    askMsg: {
      cooldown: (_n: string) => 'You just asked. You can ask the same person every 4 hours.',
      limit: (n: string) => `${n} has had enough questions today. Try again tomorrow.`,
      off: (n: string) => `${n} has turned off questions.`,
      quiet: (n: string) => `It's quiet hours for ${n} (11 pm–8 am). You can ask after 8 am.`,
      no_device: (n: string) => `${n} has notifications off, so the question can't reach them.`,
    } as Record<Exclude<AskResult, 'ok' | 'not_friend' | 'network'>, (n: string) => string>,
    fmTitle: 'Tell me when a friend picks a moment',
    fmSub: 'A reason to write to them: at most 1 a day, never at night.',
    allowTitle: 'Let my friends ask me',
    allowSub: '"What are you doing right now?" notification. At most 3 a day, never at night.',
    requestsHead: (n: number) => `PENDING REQUESTS · ${n}`,
    requestSub: (ago: string) => `Joined your invite · ${ago}`,
    approve: 'Approve',
    approved: (n: string) => `${n} is now your friend 🎉`,
    rejectAsk: (n: string) => `Decline ${n}?`,
    rejectText: "They won't be notified.",
    rejectYes: 'Decline',
    activeHead: 'YOUR ACTIVE INVITE',
    sentHead: (n: number) => `REQUESTS YOU SENT · ${n}`,
    sentSub: (ago: string) => `Waiting for approval · ${ago}`,
    cancelReqAsk: 'Cancel this request?',
    cancelReqText: (n: string) => `${n} will no longer see your request.`,
    cancelReqYes: 'Cancel request',
    activeTitle: (u: number, m: number) => `${u} / ${m} joined`,
    activeSub: (left: string) => `Valid for ${left}`,
    share: 'Share',
    revoke: 'Cancel',
    revokeAsk: 'Cancel this invite?',
    revokeText: "This code will stop working. Requests you've received stay in your list.",
    friendsHead: 'YOUR FRIENDS',
    haveCode: 'I have an invite code',
    inviteReady: 'Your invite is ready 🎉',
    inviteReadySub: 'Send the link only to the person you want to add; whoever taps it becomes your friend.\nValid for 7 days · up to 10 people',
    inviteCodeLabel: 'INVITE CODE',
    sendWhatsApp: 'Send on WhatsApp',
    sendOther: 'Share another way',
    inviteNote: "Whoever opens the link and accepts becomes your friend, and you both get 30 points.\nYou can remove anyone you don't want.",
    inviteErr: {
      no_profile: 'Choose your display name first.',
      limit_me: "You've reached the friend limit (50).",
      daily_limit: "You've created enough invites today. Try again tomorrow.",
      busy: "Couldn't create a code right now. Try again in a bit.",
      network: "Couldn't connect. Check your internet and try again.",
    } as Record<Exclude<CreateInviteResult, { ok: true }>['error'], string>,
    codeTitle: 'Have an invite code?',
    codeSub: 'Enter the 4-character code your friend sent you (e.g. K472).',
    codeSend: 'Add friend',
    codeHint: "Too many wrong codes and you'll need to wait an hour.",
    ownCodeTitle: 'This is your own invite code 🙂',
    ownCodeText: "Send the link to a friend. Once they open it and accept, you're friends.",
    codeErr: {
      no_profile: 'Choose your display name first.',
      too_many: 'Too many tries. Try again in an hour.',
      not_found: "This code wasn't found or has expired.",
      full: 'This invite is full. Ask your friend for a new code.',
      self: "That's your own invite code.",
      already: "You're already friends.",
      pending: 'Your request is already sent and waiting for approval.',
      limit_me: "You've reached the friend limit (50).",
      limit_them: "Your friend's list is full (50).",
      network: "Couldn't connect. Check your internet and try again.",
    } as Record<Exclude<RequestInviteResult, { ok: true }>['error'], string>,
    sentTitle: "You're friends now 🎉",
    sentText: (n: string) => `${n || 'Your friend'} was added to your list. See their current moment and ask “What are you doing right now?” 👀`,
    newFriend: (names: string) => `🎉 ${names} is now your friend`,
    newFriendSub: 'Added to your list.',
    metVia: (m: string) => `Met while ${m.toLowerCase()}`,
    fresh: 'NEW',
    removeShort: 'Remove',
    notifOffTitle: '🔕 Notifications are off',
    notifOffText: "You won't know when friends ask what you're doing or join with your invite.",
    notifOn: 'Turn on',
    laterTitle: (n: string) => `${n || 'A friend'} wants to add you 👋`,
    laterSub: (left: string) => `Pending invite · ${left} left`,
    laterAccept: 'Accept',
    laterDeleteAsk: 'Delete this invite?',
    laterDeleteText: "Your friend won't be notified. If you change your mind, ask them for a new link.",
    laterDelete: 'Delete',
    decideErr: {
      not_found: 'This request is no longer valid.',
      limit_me: "You've reached the friend limit (50).",
      limit_them: "Your friend's list is full (50).",
      network: "Couldn't connect. Check your internet and try again.",
    } as Record<'not_found' | 'limit_me' | 'limit_them' | 'network', string>,
    agoMin: (n: number) => (n < 1 ? 'just now' : `${n} min ago`),
    agoHour: (n: number) => `${n} h ago`,
    leftHour: (n: number) => `${n} h`,
    leftMin: (n: number) => `${n} min`,
  },
};

const REFRESH_MS = 30000;

export function FriendsTab({
  lang,
  topInset,
  bottomSpace,
  bottomInset,
  me,
  onMeChange,
  myActivityId,
  activityInfo,
  onPickActivity,
  onOpenMe,
  onGoNow,
}: {
  lang: Lang;
  topInset: number;
  bottomSpace: number;
  bottomInset: number;
  onOpenMe?: () => void; // 1.6.4u: sağ üstte profil
  onGoNow?: () => void; // 1.6.5c: toplu sor kartında "Önce anını seç"
  me: Me;
  onMeChange: (next: Me) => void;
  myActivityId: string | null;
  activityInfo: (id: string) => ActivityInfo | null;
  onPickActivity?: (id: string) => void;
}) {
  const t = T[lang];
  const [setup, setSetup] = useState<boolean | null>(null);
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [mutes, setMutes] = useState<string[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [actionFor, setActionFor] = useState<Friend | null>(null);
  const [reportFor, setReportFor] = useState<Friend | null>(null);
  // 1.6.4: sohbet ve cevap bekleyen mesajlar
  const [chatFor, setChatFor] = useState<Friend | null>(null);
  const [chatSuggest, setChatSuggest] = useState<string | null>(null); // 1.6.4n: bildirimden gelen hazır mesaj
  const [chatGames, setChatGames] = useState(false); // 1.6.5l: 🎮 ile açılınca oyun seçenekleri açık
  const [fmNotify, setFmNotifyState] = useState(true);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [threads, setThreads] = useState<FmsgThreadRow[]>([]); // 1.6.4c: yeni mesajlı sohbetler en üstte
  const [q, setQ] = useState(''); // 1.6.7f: arkadaş arama
  const [media, setMedia] = useState<FriendsMedia | null>(null); // 1.6.8f: arkadaşların izlediği / dinlediği
  // Sor
  const [asked, setAsked] = useState<Record<string, number>>({});
  const [askingId, setAskingId] = useState<string | null>(null);
  const [allowAsks, setAllowAsksState] = useState(true);
  // Davet
  const [requests, setRequests] = useState<InviteRequest[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [creating, setCreating] = useState(false);
  const [inviteSheet, setInviteSheet] = useState<Invite | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeFromLink, setCodeFromLink] = useState(false); // linkten geldiyse klavye kendiliğinden açılmasın
  const [sentName, setSentName] = useState<string | null>(null);
  const [sent, setSent] = useState<SentRequest[]>([]);
  const [newFriends, setNewFriends] = useState<Friend[]>([]);
  const [notifOff, setNotifOff] = useState(false);
  const [laterInv, setLaterInv] = useState<LaterInvite | null>(null);
  const [laterBusy, setLaterBusy] = useState(false);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const [cardFor, setCardFor] = useState<Friend | null>(null); // 1.6.9z: Arkadaş kartı (avatara dokununca)
  // 1.6.9w: Arkadaşların | Sana benzeyenler
  const [seg, setSeg] = useState<'friends' | 'similar'>(() => (takeSimilarSeg() ? 'similar' : 'friends'));
  const [simCount, setSimCount] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    const refresh = () =>
      getSimilar().then((d) => {
        if (on) setSimCount(d.state === 'ok' || d.state === 'profile' ? d.count : null);
      });
    refresh();
    const off1 = onSimilarChange(refresh);
    const off2 = onSimilarSegRequest(() => {
      takeSimilarSeg();
      setSeg('similar');
    });
    return () => {
      on = false;
      off1();
      off2();
    };
  }, []);
  const pendingCodeRef = useRef<string | null>(null);
  const invitesRef = useRef<Invite[]>([]);
  invitesRef.current = invites;

  const loadInvites = useCallback(async () => {
    const [rq, inv, sn, li] = await Promise.all([
      getInviteRequests(),
      getMyInvites(),
      getSentRequests(),
      getLaterInvite(),
    ]);
    setRequests(rq);
    setInvites(inv);
    setSent(sn);
    setLaterInv(li);
  }, []);

  const load = useCallback(async () => {
    try {
      const [all, pend, th] = await Promise.all([getFriends(), getFriendMsgState(), getFriendThreads(), loadFmsgCatalog()]);
      // 1.6.4y: Ekip hesabında sadece otomatik mesaj gitmiş yeni kullanıcılar arkadaş listesinde görünmez (Mesajlar › Ekip kutusu)
      const boxIds = new Set((th ?? []).filter((r) => r.box).map((r) => r.friend));
      const list = all
        .filter((f) => !boxIds.has(f.id))
        .map((f, i) => ({ f, i }))
        // 1.6.5o: önce şu an bir anda olanlar, sonra diğerleri
        // 1.6.7f: iki grubun içinde son giren üstte (sunucu sırası: an başlangıcı / son giriş)
        .sort((x, y) => Number(!!y.f.activityId) - Number(!!x.f.activityId) || x.i - y.i)
        .map((x) => x.f);
      setFriends(list);
      getFriendsMedia()
        .then((m) => m && setMedia(m))
        .catch(() => {});
      const att: Record<string, number> = { ...pend };
      for (const id of boxIds) delete att[id];
      for (const r of th ?? []) if (!r.box && r.unseen > 0) att[r.friend] = Math.max(att[r.friend] ?? 0, r.unseen);
      setPending(att);
      setThreads((th ?? []).filter((r) => !r.box));
      setLoadFailed(false);
      // Davet linkiyle yeni eklenen var mı? (bildirim kapalı olsa da burada görünsün)
      const fresh = await takeNewFriends(list.map((f) => f.id));
      // 1.6.4b: yalnızca son 2 günde kurulan arkadaşlıklar (telefondaki "görüldü" listesi eksik kalınca
      // eski bir arkadaş "yeni" diye çıkıyordu)
      const recent = (f: { since: string | null }) => !!f.since && Date.now() - new Date(f.since).getTime() < 2 * 86400000;
      // 1.6.6z: ekip hesabında (sınırı aşan tek hesap) her gün onlarca hoş geldin arkadaşlığı gelir; kutlama kartı çıkmaz
      const teamAcct = list.length > FRIEND_LIMIT;
      const add = teamAcct ? [] : list.filter((f) => fresh.includes(f.id) && recent(f));
      if (add.length) {
        setNewFriends((cur) => [...cur.filter((c) => !fresh.includes(c.id)), ...add]);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch {
      setLoadFailed(true);
    }
    loadInvites().catch(() => {});
  }, [loadInvites]);

  // 1.6.5m: bildirimden gelen sohbet artık Mesajlar sekmesinde açılır; burada açık sohbet varsa kapanır
  useEffect(
    () =>
      onCloseChats(() => {
        setChatFor(null);
        setChatSuggest(null);
      }),
    []
  );

  // Davet ekranında kabul edilince listeyi hemen yenile
  useEffect(() => onInvitesChanged(() => load().catch(() => {})), [load]);

  // Bildirim izni yoksa uyarı kartı (kapatılırsa 7 gün gösterme)
  const checkNotif = useCallback(async () => {
    const ok = await hasNotificationPermission().catch(() => true);
    if (ok) {
      setNotifOff(false);
      return;
    }
    const until = Number((await AsyncStorage.getItem(NOTIF_CARD_KEY).catch(() => null)) || 0);
    setNotifOff(Date.now() > until);
  }, []);

  // Davet linkinden gelen kod: kurulum bittiyse kod panelini doldurup aç, bitmediyse sonra aç
  const setupRef = useRef<boolean | null>(null);
  setupRef.current = setup;
  useEffect(() => {
    return onInviteCode((c) => {
      if (setupRef.current) openCodeFromLink(c);
      else pendingCodeRef.current = c;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Linkten gelen kodu göster.
  // iPhone, ekran geçişi sürerken ya da başka bir panel açıkken yeni panel açılırsa onu göstermiyor.
  // Bu yüzden önce açık panelleri kapat, geçiş bitsin, diğer pencereler (Günün Sorusu, rozet) kapansın, sonra aç.
  const linkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function openCodeFromLink(c: string) {
    setInviteSheet(null);
    setQrOpen(false);
    setSentName(null);
    setActionFor(null);
    setReportFor(null);
    setCodeOpen(false);
    if (linkTimer.current) clearTimeout(linkTimer.current);
    linkTimer.current = setTimeout(() => {
      whenOverlayFree(() => {
        // Kendi linkine dokunduysa kod panelini açma, ne yapacağını söyle
        if (invitesRef.current.some((i) => i.code === c)) {
          Alert.alert(t.ownCodeTitle, t.ownCodeText, [{ text: t.ok }]);
          return;
        }
        setCode(c);
        setCodeError('');
        setCodeFromLink(true);
        setCodeOpen(true);
      });
    }, 800);
  }
  useEffect(
    () => () => {
      if (linkTimer.current) clearTimeout(linkTimer.current);
    },
    [],
  );

  useEffect(() => {
    (async () => {
      const [s, m] = await Promise.all([isFriendsSetup(), loadMutes()]);
      setMutes(m);
      setSetup(s);
      if (s) load();
      checkNotif();
      recentAsks().then(setAsked).catch(() => {});
      getAllowAsks().then(setAllowAsksState).catch(() => {});
      getFmNotify().then(setFmNotifyState).catch(() => {});
    })();
  }, [load, checkNotif]);

  // Sekme açıkken 30 saniyede bir ve uygulamaya geri dönülünce yenile
  useEffect(() => {
    if (!setup) return;
    const id = setInterval(() => {
      if (AppState.currentState === 'active') load();
    }, REFRESH_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        load();
        checkNotif(); // ayarlardan açıp dönünce kart kaybolsun
      }
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [setup, load, checkNotif]);

  async function turnOnNotifications() {
    Haptics.selectionAsync().catch(() => {});
    const ok = await requestNotificationPermission().catch(() => false);
    if (ok) {
      setNotifOff(false);
      registerPushToken(true).catch(() => {});
    } else {
      // Daha önce reddedildiyse izin penceresi çıkmaz: telefon ayarlarını aç
      Linking.openSettings().catch(() => {});
    }
  }

  function hideNotifCard() {
    setNotifOff(false);
    AsyncStorage.setItem(NOTIF_CARD_KEY, String(Date.now() + 7 * 24 * 3600 * 1000)).catch(() => {});
  }

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function showError() {
    Alert.alert(t.error, t.errorText, [{ text: t.ok }]);
  }

  function toggleMute(f: Friend) {
    const next = mutes.includes(f.id) ? mutes.filter((x) => x !== f.id) : [...mutes, f.id];
    setMutes(next);
    saveMutes(next);
    setActionFor(null);
  }

  function askRemove(f: Friend) {
    setActionFor(null);
    setNewFriends((cur) => cur.filter((x) => x.id !== f.id));
    setTimeout(() => {
      Alert.alert(t.removeAsk(f.name), t.removeAskText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.removeYes,
          style: 'destructive',
          onPress: async () => {
            try {
              await removeFriend(f.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              setFriends((cur) => (cur ?? []).filter((x) => x.id !== f.id));
            } catch {
              showError();
            }
          },
        },
        {
          text: t.blockYes,
          style: 'destructive',
          onPress: async () => {
            try {
              await blockFriend(f.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              setFriends((cur) => (cur ?? []).filter((x) => x.id !== f.id));
              setTimeout(() => Alert.alert(t.blockYes, t.blockDone, [{ text: t.ok }]), 300);
            } catch {
              showError();
            }
          },
        },
      ]);
    }, 300);
  }

  async function ask(f: Friend) {
    if (askingId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setAskingId(f.id);
    const r = await sendAsk(f.id);
    setAskingId(null);
    if (r === 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAsked((cur) => ({ ...cur, [f.id]: Date.now() }));
      Alert.alert(t.ask, t.askDone(f.name), [{ text: t.ok }]);
      return;
    }
    if (r === 'cooldown') setAsked((cur) => ({ ...cur, [f.id]: Date.now() }));
    if (r === 'not_friend' || r === 'network') {
      showError();
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    Alert.alert(t.ask, t.askMsg[r](f.name), [{ text: t.ok }]);
  }

  async function toggleFmNotify(next: boolean) {
    Haptics.selectionAsync().catch(() => {});
    setFmNotifyState(next);
    const ok = await setFmNotify(next);
    if (!ok) {
      setFmNotifyState(!next);
      showError();
    }
  }

  async function toggleAllowAsks(next: boolean) {
    Haptics.selectionAsync().catch(() => {});
    setAllowAsksState(next);
    const ok = await setAllowAsks(next);
    if (!ok) {
      setAllowAsksState(!next);
      showError();
    }
  }

  // ---- Davet ----
  async function newInvite() {
    if (creating) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // Biri davete katılınca bildirim gelsin: izin yoksa iste, cihazı kaydet
    enableInviteNotifications();
    // Hâlâ geçerli ve dolmamış bir davet varsa yenisini üretmek yerine onu göster
    const live = invites.find((i) => i.expiresAt > Date.now() && i.uses < i.maxUses);
    if (live) {
      setInviteSheet(live);
      return;
    }
    setCreating(true);
    const r = await createInvite();
    setCreating(false);
    if ('error' in r) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      Alert.alert(t.link, t.inviteErr[r.error], [{ text: t.ok }]);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const inv = (r as { ok: true; invite: Invite }).invite;
    setInvites((cur) => [inv, ...cur]);
    setInviteSheet(inv);
  }

  function askRevoke(inv: Invite) {
    Alert.alert(t.revokeAsk, t.revokeText, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.revoke,
        style: 'destructive',
        onPress: async () => {
          const ok = await revokeInvite(inv.id);
          if (!ok) return showError();
          setInvites((cur) => cur.filter((x) => x.id !== inv.id));
        },
      },
    ]);
  }

  async function decide(rq: InviteRequest, accept: boolean) {
    if (decidingId) return;
    setDecidingId(rq.id);
    const r = await decideInviteRequest(rq.id, accept);
    setDecidingId(null);
    if ('error' in r) {
      Alert.alert(t.error, t.decideErr[r.error], [{ text: t.ok }]);
      loadInvites().catch(() => {});
      return;
    }
    setRequests((cur) => cur.filter((x) => x.id !== rq.id));
    if (accept) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(t.approve, t.approved(rq.name), [{ text: t.ok }]);
      load();
    }
  }

  function askReject(rq: InviteRequest) {
    Alert.alert(t.rejectAsk(rq.name), t.rejectText, [
      { text: t.cancel, style: 'cancel' },
      { text: t.rejectYes, style: 'destructive', onPress: () => decide(rq, false) },
    ]);
  }

  function openCode() {
    Haptics.selectionAsync().catch(() => {});
    setCode('');
    setCodeError('');
    setCodeFromLink(false);
    setCodeOpen(true);
  }

  async function sendCode() {
    const c = cleanCode(code);
    if (!isValidCode(c)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setCodeError(t.codeErr.not_found);
      return;
    }
    setCodeBusy(true);
    // Arkadaşın onaylayınca bildirim gelsin
    await enableInviteNotifications();
    const r = await requestInvite(c);
    setCodeBusy(false);
    if ('error' in r) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setCodeError(t.codeErr[r.error]);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCodeOpen(false);
    const joinedName = (r as { ok: true; name: string }).name;
    load().catch(() => {});
    // iPhone: kod paneli kapanırken yenisi açılırsa görünmüyordu; kapanma bitsin, sonra aç
    setTimeout(() => whenOverlayFree(() => setSentName(joinedName)), 700);
  }

  // "Daha sonra" denen daveti kabul et
  async function acceptLater() {
    if (!laterInv || laterBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLaterBusy(true);
    await enableInviteNotifications();
    const r = await requestInvite(laterInv.code);
    setLaterBusy(false);
    if ('error' in r) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      // Geçersiz olduysa (süresi doldu, doldu, zaten arkadaş, kendi davetin) listeden kaldır
      if (r.error !== 'network' && r.error !== 'too_many') {
        await clearLaterInvite();
        setLaterInv(null);
      }
      Alert.alert(t.codeErr[r.error], undefined, [{ text: t.ok }]);
      if (r.error === 'already') load().catch(() => {});
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await clearLaterInvite();
    setLaterInv(null);
    load().catch(() => {});
    const joinedName = (r as { ok: true; name: string }).name || laterInv.name;
    whenOverlayFree(() => setSentName(joinedName));
  }

  function askDeleteLater() {
    Alert.alert(t.laterDeleteAsk, t.laterDeleteText, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.laterDelete,
        style: 'destructive',
        onPress: async () => {
          await clearLaterInvite();
          setLaterInv(null);
        },
      },
    ]);
  }

  function askCancelSent(rq: SentRequest) {
    Alert.alert(t.cancelReqAsk, t.cancelReqText(rq.name), [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.cancelReqYes,
        style: 'destructive',
        onPress: async () => {
          setCancelingId(rq.id);
          const ok = await cancelSentRequest(rq.id);
          setCancelingId(null);
          if (ok) setSent((cur) => cur.filter((x) => x.id !== rq.id));
          else showError();
        },
      },
    ]);
  }

  function ago(ms: number) {
    const min = Math.floor((Date.now() - ms) / 60000);
    return min < 60 ? t.agoMin(min) : t.agoHour(Math.floor(min / 60));
  }
  function left(ms: number) {
    const min = Math.max(0, Math.floor((ms - Date.now()) / 60000));
    return min >= 60 ? t.leftHour(Math.floor(min / 60)) : t.leftMin(min);
  }

  async function sendReport(f: Friend, reason: ReportReason) {
    setReportFor(null);
    try {
      await reportFriend(f.id, reason);
      setFriends((cur) => (cur ?? []).filter((x) => x.id !== f.id));
      setTimeout(() => Alert.alert(t.reportDone, t.reportDoneText, [{ text: t.ok }]), 300);
    } catch {
      showError();
    }
  }

  // ---- Yükleniyor ----
  if (setup === null) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <StatusBar style="dark" />
        <ActivityIndicator color={ACCENT} />
      </View>
    );
  }

  // ---- İlk açılış ----
  if (!setup) {
    return (
      <Onboarding
        lang={lang}
        me={me}
        topInset={topInset}
        bottomSpace={bottomSpace}
        onDone={(name) => {
          onMeChange({ ...me, displayName: name });
          setSetup(true);
          // Arkadaş özelliği açıldı: "Sor" ve davet bildirimleri gelebilsin diye izni iste, cihazı kaydet
          enableInviteNotifications();
          setFriends([]);
          load();
          if (pendingCodeRef.current) {
            const c = pendingCodeRef.current;
            pendingCodeRef.current = null;
            openCodeFromLink(c);
          }
        }}
      />
    );
  }

  const list = friends ?? [];
  const shown = q ? list.filter((f) => nameMatches(f.name, q)) : list; // 1.6.7f
  const newThreads = threads.filter((th) => threadNew(th) > 0 && list.some((x) => x.id === th.friend));
  const activeInvite = invites.find((i) => i.expiresAt > Date.now()) ?? null;

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topInset + 16, paddingBottom: bottomSpace }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={ACCENT} />}
      >
        <View style={styles.headRow}>
          <Text style={styles.title}>{t.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {friends ? <Text style={styles.countText}>{t.count(list.length)}</Text> : null}
            {onOpenMe ? <ProfileButton lang={lang} onPress={onOpenMe} /> : null}
          </View>
        </View>
        <Text style={styles.lead}>{t.lead}</Text>
        <View style={styles.segRow}>
          {(['friends', 'similar'] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                if (seg === k) return;
                Haptics.selectionAsync().catch(() => {});
                setSeg(k);
              }}
              style={[styles.segBtn, seg === k && styles.segOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: seg === k }}
            >
              <Text style={[styles.segText, seg === k && styles.segTextOn]} numberOfLines={1}>
                {k === 'friends'
                  ? (lang as string) === 'tr'
                    ? 'Arkadaşların'
                    : 'Your friends'
                  : ((lang as string) === 'tr' ? 'Sana benzeyenler' : 'People like you') + (simCount ? ` · ${simCount}` : '')}
              </Text>
            </Pressable>
          ))}
        </View>
        {seg === 'similar' ? (
          <SimilarPeople mode="list" lang={lang} onGoNow={onGoNow} style={{ marginTop: 4 }} />
        ) : (
        <>
        {/* 1.6.5c: Arkadaşlarına toplu sor */}
        {friends && friends.length ? (
          <NudgeCard lang={lang} tick={friends} activityName={(id) => activityInfo(id)?.name ?? null} onGoNow={onGoNow} />
        ) : null}
        <View style={styles.addRow}>
          <Pressable
            style={({ pressed }) => [styles.addBtn, styles.addBtnOutline, pressed && { opacity: 0.85 }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setQrOpen(true);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="qr-code-outline" size={17} color={ACCENT} />
            <Text style={[styles.addText, { color: ACCENT }]}>{t.qr}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.85 }]}
            onPress={newInvite}
            disabled={creating}
            accessibilityRole="button"
          >
            {creating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="link-outline" size={18} color="#FFFFFF" />
                <Text style={styles.addText}>{t.link}</Text>
              </>
            )}
          </Pressable>
        </View>

        {laterInv ? (
          <View style={[styles.row, styles.requestRow]}>
            <View style={styles.laterIcon}>
              <Text style={{ fontSize: 20 }}>👋</Text>
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.name} numberOfLines={2}>
                {t.laterTitle(laterInv.name)}
              </Text>
              <Text style={styles.statusMuted} numberOfLines={1}>
                {t.laterSub(left(laterInv.savedAt + 24 * 3600 * 1000))}
              </Text>
            </View>
            {laterBusy ? (
              <ActivityIndicator color={ACCENT} />
            ) : (
              <>
                <Pressable
                  style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.85 }]}
                  onPress={acceptLater}
                  hitSlop={6}
                  accessibilityRole="button"
                >
                  <Text style={styles.askText}>{t.laterAccept}</Text>
                </Pressable>
                <Pressable
                  style={styles.xBtn}
                  onPress={askDeleteLater}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t.laterDelete}
                >
                  <Ionicons name="close" size={18} color={MUTED} />
                </Pressable>
              </>
            )}
          </View>
        ) : null}

        {newFriends.length > 0 ? (
          <View style={[styles.row, styles.requestRow]}>
            {newFriends.length === 1 ? <Avatar name={newFriends[0].name} uid={newFriends[0].id} /> : null}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.name} numberOfLines={2}>
                {t.newFriend(newFriends.map((f) => f.name).join(', '))}
              </Text>
              <Text style={styles.statusMuted} numberOfLines={1}>
                {t.newFriendSub}
              </Text>
            </View>
            {newFriends.length === 1 ? (
              <Pressable style={styles.smallBtn} onPress={() => askRemove(newFriends[0])} hitSlop={6}>
                <Text style={styles.smallBtnText}>{t.removeShort}</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={styles.xBtn}
              onPress={() => setNewFriends([])}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t.ok}
            >
              <Ionicons name="close" size={18} color={MUTED} />
            </Pressable>
          </View>
        ) : null}

        {notifOff ? (
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.name}>{t.notifOffTitle}</Text>
              <Text style={styles.cardSub}>{t.notifOffText}</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.85 }]}
              onPress={turnOnNotifications}
              hitSlop={6}
              accessibilityRole="button"
            >
              <Text style={styles.askText}>{t.notifOn}</Text>
            </Pressable>
            <Pressable
              style={styles.xBtn}
              onPress={hideNotifCard}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={t.ok}
            >
              <Ionicons name="close" size={18} color={MUTED} />
            </Pressable>
          </View>
        ) : null}

        {requests.length > 0 ? (
          <>
            <Text style={styles.sectionHead}>{t.requestsHead(requests.length)}</Text>
            {requests.map((rq) => (
              <View key={rq.id} style={[styles.row, styles.requestRow]}>
                <Avatar name={rq.name} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {rq.name}
                  </Text>
                  <Text style={styles.statusMuted} numberOfLines={1}>
                    {t.requestSub(ago(rq.createdAt))}
                  </Text>
                </View>
                {decidingId === rq.id ? (
                  <ActivityIndicator color={ACCENT} />
                ) : (
                  <>
                    <Pressable
                      style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.85 }]}
                      onPress={() => decide(rq, true)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.approve}: ${rq.name}`}
                    >
                      <Text style={styles.askText}>{t.approve}</Text>
                    </Pressable>
                    <Pressable
                      style={styles.xBtn}
                      onPress={() => askReject(rq)}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.rejectYes}: ${rq.name}`}
                    >
                      <Ionicons name="close" size={18} color={MUTED} />
                    </Pressable>
                  </>
                )}
              </View>
            ))}
          </>
        ) : null}

        {sent.length > 0 ? (
          <>
            <Text style={styles.sectionHead}>{t.sentHead(sent.length)}</Text>
            {sent.map((rq) => (
              <View key={rq.id} style={styles.row}>
                <Avatar name={rq.name} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {rq.name}
                  </Text>
                  <Text style={styles.statusMuted} numberOfLines={1}>
                    {t.sentSub(ago(rq.createdAt))}
                  </Text>
                </View>
                {cancelingId === rq.id ? (
                  <ActivityIndicator color={ACCENT} />
                ) : (
                  <Pressable
                    style={styles.smallBtn}
                    onPress={() => askCancelSent(rq)}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={`${t.cancelReqYes}: ${rq.name}`}
                  >
                    <Text style={styles.smallBtnText}>{t.revoke}</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </>
        ) : null}

        {activeInvite ? (
          <>
            <Text style={styles.sectionHead}>{t.activeHead}</Text>
            <View style={styles.row}>
              <View style={styles.codeBadge}>
                <Text style={styles.codeBadgeText}>{activeInvite.code}</Text>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {t.activeTitle(activeInvite.uses, activeInvite.maxUses)}
                </Text>
                <Text style={styles.statusMuted}>{t.activeSub(left(activeInvite.expiresAt))}</Text>
              </View>
              <Pressable style={styles.smallBtn} onPress={() => setInviteSheet(activeInvite)} hitSlop={6}>
                <Text style={styles.smallBtnText}>{t.share}</Text>
              </Pressable>
              <Pressable style={styles.smallBtn} onPress={() => askRevoke(activeInvite)} hitSlop={6}>
                <Text style={styles.smallBtnText}>{t.revoke}</Text>
              </Pressable>
            </View>
          </>
        ) : null}

        {(requests.length > 0 || sent.length > 0 || activeInvite) && list.length > 0 ? (
          <Text style={styles.sectionHead}>{t.friendsHead}</Text>
        ) : null}

        {loadFailed ? <Text style={styles.loadError}>{t.loadError}</Text> : null}

        {/* 1.6.4c: yeni mesajlı sohbetler (okunmamış ya da cevap bekleyen) */}
        {friends && newThreads.length > 0 ? (
          <View style={{ marginBottom: 14 }}>
            <Text style={styles.nmHead}>{t.newMsgsHead}</Text>
            <View style={styles.nmBox}>
              {newThreads.map((th, i) => {
                const f = list.find((x) => x.id === th.friend)!;
                const n = threadNew(th);
                return (
                  <Pressable
                    key={th.friend}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setChatFor(f);
                    }}
                    style={({ pressed }) => [styles.nmRow, i === newThreads.length - 1 && { borderBottomWidth: 0 }, pressed && { backgroundColor: '#F7F8FB' }]}
                    accessibilityRole="button"
                  >
                    <Avatar name={f.name} size={40} uid={f.id} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.nmName} numberOfLines={1}>
                        {f.name}
                      </Text>
                      <Text style={styles.nmLine} numberOfLines={1}>
                        {threadLine({ ...th, name: f.name }, lang === 'tr')}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 5 }}>
                      <Text style={styles.nmTime}>{threadTime(th.at, lang === 'tr')}</Text>
                      <View style={styles.nmCnt}>
                        <Text style={styles.nmCntText}>{n > 9 ? '9+' : String(n)}</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* 1.6.4: özet ve yalnızca bir şey varsa çıkan satırlar */}
        {friends && list.length > 0 ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.sumLine}>
              {t.sumLine(list.length, list.filter((x) => !!x.via).length, list.filter((x) => !x.via).length)}
            </Text>
            {list.filter((x) => !!x.activityId).length > 0 ? (
              <View style={styles.sumRow}>
                <Text style={styles.sumRowText}>{t.sumActive(list.filter((x) => !!x.activityId).length)}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {friends === null && !loadFailed ? (
          <ActivityIndicator color={ACCENT} style={{ marginTop: 30 }} />
        ) : list.length === 0 && !loadFailed ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="people-outline" size={30} color={ACCENT} />
            </View>
            <Text style={styles.emptyTitle}>{t.emptyTitle}</Text>
            <Text style={styles.emptyText}>{t.emptyText}</Text>
            {/* 1.6.4d: sohbet önizlemesi ve davet */}
            <View style={styles.ePrev}>
              <View style={[styles.eBub, styles.eMe]}>
                <Text style={styles.eMeText}>{t.ePrevMe}</Text>
              </View>
              <View style={[styles.eBub, styles.eThem]}>
                <Text style={styles.eThemText}>{t.ePrevThem}</Text>
              </View>
              <View style={styles.eTog}>
                <Text style={styles.eTogText}>{t.ePrevBoth}</Text>
              </View>
            </View>
            <Pressable onPress={newInvite} disabled={creating} style={({ pressed }) => [styles.eCta, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              {creating ? <ActivityIndicator color="#0F2A52" /> : <Text style={styles.eCtaText}>{t.eCta}</Text>}
            </Pressable>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setQrOpen(true);
              }}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.eQr}>{t.eQr}</Text>
            </Pressable>
          </View>
        ) : (
          <>
          <AvatarNudge lang={lang} />
          {list.length > SEARCH_MIN ? (
            <SearchBox value={q} onChange={setQ} placeholder={(lang as string) === 'tr' ? 'Arkadaşlarında ara' : 'Search friends'} />
          ) : null}
          {q && !shown.length ? (
            <Text style={styles.lead}>{(lang as string) === 'tr' ? `“${q}” adında arkadaş bulunamadı.` : `No friend named “${q}”.`}</Text>
          ) : null}
          {shown.map((f, idx) => {
            const info = f.activityId ? activityInfo(f.activityId) : null;
            const same = !!f.activityId && f.activityId === myActivityId;
            const isMuted = mutes.includes(f.id);
            // 1.6.5o: "ŞU AN ANDA · N" ve "DİĞERLERİ" başlıkları
            const activeN = shown.filter((x) => !!x.activityId).length;
            const head =
              idx === 0 && f.activityId
                ? (lang as string) === 'tr'
                  ? `ŞU AN ANDA · ${activeN}`
                  : `IN A MOMENT NOW · ${activeN}`
                : activeN > 0 && !f.activityId && !!shown[idx - 1]?.activityId
                  ? (lang as string) === 'tr'
                    ? 'DİĞERLERİ'
                    : 'OTHERS'
                  : null;
            return (
              <View key={f.id}>
              {head ? <Text style={styles.grpKick}>{head}</Text> : null}
              <Pressable
                key={f.id}
                style={styles.row}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setChatFor(f);
                }}
                onLongPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setActionFor(f);
                }}
                accessibilityRole="button"
              >
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setCardFor(f);
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={(lang as string) === 'tr' ? `${f.name} kartı` : `${f.name} card`}
                >
                  <Avatar name={f.name} uid={f.id} />
                </Pressable>
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {f.name}
                    </Text>
                    {isMuted ? <Ionicons name="notifications-off-outline" size={14} color={MUTED} /> : null}
                    {f.via && f.since && Date.now() - Date.parse(f.since) < 3 * 86400000 ? (
                      <Text style={styles.freshPill}>{t.fresh}</Text>
                    ) : null}
                  </View>
                  {f.occupation || f.via ? (
                    <Text style={styles.metaLine} numberOfLines={1}>
                      {[friendOccLabel(f.occupation, lang), f.via ? t.metVia(momentLabel(f.via, lang)) : null].filter(Boolean).join(' · ')}
                    </Text>
                  ) : null}
                  {info ? (
                    <View style={styles.statusRow}>
                      <info.Icon size={15} color={info.fg} weight="duotone" />
                      <Text style={styles.status} numberOfLines={1}>
                        {info.name}
                        {wakeTimeText(f.wakeAt) ? (lang === 'tr' ? ` · uyanış ${wakeTimeText(f.wakeAt)}` : ` · up at ${wakeTimeText(f.wakeAt)}`) : ''}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.statusMuted} numberOfLines={1}>
                      {f.moodHidden ? t.moodHidden : t.noMoment}
                    </Text>
                  )}
                  {(() => {
                    // 1.6.8f: izlediği / dinlediği (arkadaşlarına açtıysa) ve "aynı şey" vurgusu
                    const ml = mediaLine(media, f.id, lang === 'tr');
                    if (!ml) return null;
                    return (
                      <Text style={styles.mediaLine} numberOfLines={1}>
                        {ml.text}
                        {ml.same ? <Text style={styles.mediaSame}>{`  ${ml.same}`}</Text> : null}
                      </Text>
                    );
                  })()}
                </View>
                {same ? (
                  <View style={styles.samePill}>
                    <Text style={styles.sameText}>{t.same}</Text>
                  </View>
                ) : !f.activityId && !f.moodHidden ? (
                  asked[f.id] ? (
                    <View style={styles.askedPill}>
                      <Ionicons name="checkmark" size={14} color={MUTED} />
                      <Text style={styles.askedText}>{t.asked}</Text>
                    </View>
                  ) : (
                    <Pressable
                      style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.85 }]}
                      onPress={() => ask(f)}
                      disabled={!!askingId}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.ask}: ${f.name}`}
                    >
                      {askingId === f.id ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.askText}>{t.ask} 👀</Text>
                      )}
                    </Pressable>
                  )
                ) : f.activityId && !f.official ? (
                  // 1.6.5l: an seçmiş arkadaşla oyun (sohbet oyun seçenekleri açık gelir)
                  <Pressable
                    style={({ pressed }) => [styles.gameBtn, pressed && { opacity: 0.85 }]}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setChatGames(true);
                      setChatFor(f);
                    }}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={lang === 'tr' ? `${f.name} ile oyna` : `Play with ${f.name}`}
                  >
                    <Text style={styles.gameBtnText}>🎮</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  style={({ pressed }) => [styles.writeBtn, pressed && { opacity: 0.85 }]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setChatFor(f);
                  }}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.write}: ${f.name}`}
                >
                  <Text style={styles.writeText}>{t.write}</Text>
                  {pending[f.id] ? <View style={styles.writeDot} /> : null}
                </Pressable>
              </Pressable>
              </View>
            );
          })}
          </>
        )}

        {/* 1.6.4d: az arkadaşı olana bir arkadaş daha */}
        {friends && list.length > 0 && list.length < 3 ? (
          <Pressable onPress={newInvite} disabled={creating} style={({ pressed }) => [styles.moreCard, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <View style={styles.moreIcon}>
              <Text style={{ fontSize: 18 }}>🔗</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.moreTitle}>{t.moreTitle}</Text>
              <Text style={styles.moreSub}>{t.moreSub}</Text>
            </View>
            {creating ? <ActivityIndicator color={ACCENT} /> : <Text style={styles.moreBtn}>{t.moreBtn}</Text>}
          </Pressable>
        ) : null}

        {friends && list.length > 0 ? (
          <View style={styles.allowCard}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>{t.fmTitle}</Text>
              <Text style={styles.cardSub}>{t.fmSub}</Text>
            </View>
            <Switch
              value={fmNotify}
              onValueChange={toggleFmNotify}
              trackColor={{ false: '#D9DBE1', true: ACCENT }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#D9DBE1"
            />
          </View>
        ) : null}

        {friends && list.length > 0 ? (
          <View style={styles.allowCard}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.cardTitle}>{t.allowTitle}</Text>
              <Text style={styles.cardSub}>{t.allowSub}</Text>
            </View>
            <Switch
              value={allowAsks}
              onValueChange={toggleAllowAsks}
              trackColor={{ false: '#D9DBE1', true: ACCENT }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#D9DBE1"
            />
          </View>
        ) : null}
        </>
        )}
      </ScrollView>
      <View style={[styles.statusShade, { height: topInset }]} pointerEvents="none" />
      {cardFor ? (
        <FriendCard
          friend={cardFor}
          lang={lang}
          activityInfo={activityInfo}
          onClose={() => setCardFor(null)}
          onMessage={() => {
            const x = cardFor;
            setCardFor(null);
            setChatFor(x);
          }}
          onPlay={() => {
            const x = cardFor;
            setCardFor(null);
            setChatGames(true);
            setChatFor(x);
          }}
          onAsk={() => {
            const x = cardFor;
            setCardFor(null);
            if (x) ask(x);
          }}
        />
      ) : null}

      {/* Davet hazır: paylaş */}
      <Sheet visible={!!inviteSheet} onClose={() => setInviteSheet(null)} bottomInset={bottomInset}>
        {inviteSheet ? (
          <>
            <Text style={[styles.reportTitle, { textAlign: 'center' }]}>{t.inviteReady}</Text>
            <Text style={[styles.cardSub, { textAlign: 'center' }]}>{t.inviteReadySub}</Text>
            <Pressable
              style={[styles.primaryBtn, styles.waBtn]}
              onPress={() => shareInviteWhatsApp(inviteMessage(inviteSheet.code, me.displayName ?? undefined, lang))}
              accessibilityRole="button"
            >
              <Ionicons name="logo-whatsapp" size={20} color="#FFFFFF" />
              <Text style={styles.primaryText}>{t.sendWhatsApp}</Text>
            </Pressable>
            <Pressable
              style={styles.ghostBtn}
              onPress={() => shareInviteOther(inviteMessage(inviteSheet.code, me.displayName ?? undefined, lang))}
              accessibilityRole="button"
            >
              <Text style={styles.ghostText}>{t.sendOther}</Text>
            </Pressable>
            <Text style={styles.sheetNote}>{t.inviteNote}</Text>
          </>
        ) : null}
      </Sheet>

      {/* Davet kodu gir */}
      <Sheet visible={codeOpen} onClose={() => setCodeOpen(false)} bottomInset={bottomInset}>
        <Text style={styles.reportTitle}>{t.codeTitle}</Text>
        <Text style={styles.cardSub}>{t.codeSub}</Text>
        <TextInput
          style={styles.codeInput}
          value={code}
          onChangeText={(v) => {
            setCode(cleanCode(v));
            if (codeError) setCodeError('');
          }}
          placeholder="K472"
          placeholderTextColor="#C5C8D2"
          autoCapitalize="characters"
          autoCorrect={false}
          autoFocus={!codeFromLink}
          maxLength={4}
          returnKeyType="send"
          onSubmitEditing={sendCode}
        />
        {codeError ? <Text style={[styles.formError, { textAlign: 'center', marginLeft: 0 }]}>{codeError}</Text> : null}
        <Pressable
          style={[styles.primaryBtn, { marginTop: 12 }, (codeBusy || code.length < 4) && { opacity: 0.6 }]}
          onPress={sendCode}
          disabled={codeBusy || code.length < 4}
          accessibilityRole="button"
        >
          {codeBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{t.codeSend}</Text>}
        </Pressable>
        <Pressable style={styles.ghostBtn} onPress={() => setCodeOpen(false)}>
          <Text style={styles.ghostText}>{t.cancel}</Text>
        </Pressable>
        <Text style={styles.sheetNote}>{t.codeHint}</Text>
      </Sheet>

      {/* İstek gönderildi */}
      <Sheet visible={sentName !== null} onClose={() => setSentName(null)} bottomInset={bottomInset}>
        <View style={{ alignItems: 'center', gap: 10, paddingTop: 4 }}>
          <Avatar name={sentName || '?'} />
          <Text style={[styles.reportTitle, { textAlign: 'center' }]}>{t.sentTitle}</Text>
          <Text style={[styles.emptyText, { paddingHorizontal: 6 }]}>{t.sentText(sentName || '')}</Text>
        </View>
        <Pressable style={[styles.primaryBtn, { marginTop: 18 }]} onPress={() => setSentName(null)}>
          <Text style={styles.primaryText}>{t.ok}</Text>
        </Pressable>
      </Sheet>

      <QrSheet
        visible={qrOpen}
        lang={lang}
        friendCount={list.length}
        bottomInset={bottomInset}
        onClose={() => setQrOpen(false)}
        onAdded={() => load()}
      />

      {/* Arkadaş işlemleri */}
      <Sheet visible={!!actionFor} onClose={() => setActionFor(null)} bottomInset={bottomInset}>
        {actionFor ? (
          <>
            <View style={styles.sheetHead}>
              <Avatar name={actionFor.name} uid={actionFor.id} />
              <Text style={styles.sheetName}>{actionFor.name}</Text>
            </View>
            <SheetOption
              icon={mutes.includes(actionFor.id) ? 'notifications-outline' : 'notifications-off-outline'}
              title={mutes.includes(actionFor.id) ? t.unmute : t.mute}
              sub={mutes.includes(actionFor.id) ? undefined : t.muteSub(actionFor.name)}
              onPress={() => toggleMute(actionFor)}
            />
            <SheetOption
              icon="person-remove-outline"
              title={t.remove}
              sub={t.removeSub(actionFor.name)}
              danger
              onPress={() => askRemove(actionFor)}
            />
            <SheetOption
              icon="flag-outline"
              title={t.report}
              sub={t.reportSub(actionFor.name)}
              danger
              onPress={() => {
                const f = actionFor;
                setActionFor(null);
                setTimeout(() => setReportFor(f), 350);
              }}
            />
            <Pressable style={styles.ghostBtn} onPress={() => setActionFor(null)}>
              <Text style={styles.ghostText}>{t.cancel}</Text>
            </Pressable>
          </>
        ) : null}
      </Sheet>

      {/* 1.6.4: sohbet */}
      <FriendChat
        visible={!!chatFor}
        lang={lang}
        friend={chatFor}
        topInset={topInset}
        bottomInset={bottomInset}
        myActivityId={myActivityId}
        activityInfo={activityInfo}
        suggestKey={chatSuggest}
        openGames={chatGames}
        onClose={() => {
          setChatFor(null);
          setChatSuggest(null);
          setChatGames(false);
          setTimeout(() => load(), 400);
        }}
        onPickActivity={(id) => onPickActivity?.(id)}
        onGoNow={onGoNow}
        onAsk={(f) => ask(f)}
        onRemove={(f) => askRemove(f)}
        onReport={(f) => setReportFor(f)}
      />

      {/* Şikayet nedeni */}
      <ReportSheet
        lang={lang}
        friend={reportFor}
        bottomInset={bottomInset}
        onClose={() => setReportFor(null)}
        onSend={sendReport}
      />
    </View>
  );
}

// ---- İlk açılış: görünen ad + kural ----
function Onboarding({
  lang,
  me,
  topInset,
  bottomSpace,
  onDone,
}: {
  lang: Lang;
  me: Me;
  topInset: number;
  bottomSpace: number;
  onDone: (name: string) => void;
}) {
  const t = T[lang];
  const [name, setName] = useState(me.displayName ?? '');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const len = nameLength(cleanDisplayName(name));

  async function start() {
    const c = checkDisplayName(name);
    if (c !== 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(nameError(c, lang));
      return;
    }
    if (!agreed) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(t.ruleMissing);
      return;
    }
    setSaving(true);
    try {
      const clean = cleanDisplayName(name);
      await setupFriends(clean, !!me.moodShare);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onDone(clean);
    } catch {
      setError(T[lang].errorText);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topInset + 16, paddingBottom: bottomSpace }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>{t.title}</Text>
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="people-outline" size={30} color={ACCENT} />
          </View>
          <Text style={styles.emptyTitle}>{t.setupTitle}</Text>
          <Text style={styles.emptyText}>{t.setupText}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.step1}</Text>
          <Text style={styles.cardSub}>{t.step1Sub}</Text>
          <View style={styles.inputBox}>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={(v) => {
                setName(v);
                if (error) setError('');
              }}
              placeholder={t.namePh}
              placeholderTextColor="#9A9EA8"
              autoCorrect={false}
              maxLength={40}
              returnKeyType="done"
            />
            <Text style={[styles.counter, len > NAME_MAX && { color: DANGER }]}>
              {len}/{NAME_MAX}
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.step2}</Text>
          <Pressable
            style={styles.ruleRow}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setAgreed((v) => !v);
              if (error) setError('');
            }}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: agreed }}
          >
            <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
              {agreed ? <Ionicons name="checkmark" size={16} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.ruleText}>{t.rule}</Text>
          </Pressable>
          <Pressable
            onPress={() => Linking.openURL(TERMS_URLS[lang]).catch(() => {})}
            accessibilityRole="link"
            hitSlop={8}
            style={{ alignSelf: 'flex-start', marginLeft: 36 }}
          >
            <Text style={styles.link}>{t.readTerms}</Text>
          </Pressable>
        </View>

        {error ? <Text style={styles.formError}>{error}</Text> : null}

        <Pressable style={[styles.primaryBtn, saving && { opacity: 0.7 }]} onPress={start} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{t.start}</Text>}
        </Pressable>
      </ScrollView>
      <View style={[styles.statusShade, { height: topInset }]} pointerEvents="none" />
    </View>
  );
}

// ---- Şikayet nedeni ----
function ReportSheet({
  lang,
  friend,
  bottomInset,
  onClose,
  onSend,
}: {
  lang: Lang;
  friend: Friend | null;
  bottomInset: number;
  onClose: () => void;
  onSend: (f: Friend, reason: ReportReason) => void;
}) {
  const t = T[lang];
  const [reason, setReason] = useState<ReportReason>('name');
  const last = useRef<Friend | null>(null);
  if (friend) last.current = friend;
  const f = friend ?? last.current;

  useEffect(() => {
    if (friend) setReason('name');
  }, [friend]);

  return (
    <Sheet visible={!!friend} onClose={onClose} bottomInset={bottomInset}>
      {f ? (
        <>
          <Text style={styles.reportTitle}>{t.reportTitle(f.name)}</Text>
          <Text style={styles.cardSub}>{t.reportText(f.name)}</Text>
          <View style={{ gap: 10, marginTop: 6 }}>
            {(['name', 'harassment', 'other'] as ReportReason[]).map((r) => {
              const on = reason === r;
              return (
                <Pressable
                  key={r}
                  style={[styles.reason, on && styles.reasonOn]}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setReason(r);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                  <Text style={styles.reasonText}>{t.reasons[r]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable style={[styles.dangerBtn, { marginTop: 14 }]} onPress={() => friend && onSend(friend, reason)}>
            <Text style={styles.primaryText}>{t.reportYes}</Text>
          </Pressable>
          <Pressable style={[styles.ghostBtn, { marginTop: 10 }]} onPress={onClose}>
            <Text style={styles.ghostText}>{t.cancel}</Text>
          </Pressable>
        </>
      ) : null}
    </Sheet>
  );
}

// ---- Ortak alttan açılan panel ----
function Sheet({
  visible,
  onClose,
  bottomInset,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  bottomInset: number;
  children: ReactNode;
}) {
  // 1.5.7: panel açıkken puan kutlaması gibi diğer pencereler beklesin (iPhone iki pencereyi üst üste açamıyor)
  const busyName = useRef('friends_sheet_' + Math.random().toString(36).slice(2)).current;
  useEffect(() => {
    setOverlayBusy(busyName, visible);
    return () => setOverlayBusy(busyName, false);
  }, [visible, busyName]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* Klavye açılınca panel yukarı kalksın (davet kodu yazarken alan klavyenin altında kalıyordu) */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheetWrap}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={[styles.sheet, { paddingBottom: 22 + bottomInset }]}>
            <View style={styles.grabber} />
            {children}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetOption({
  icon,
  title,
  sub,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  const color = danger ? DANGER : INK;
  return (
    <Pressable style={styles.option} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={22} color={danger ? DANGER : SOFT} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.optionTitle, { color }]}>{title}</Text>
        {sub ? <Text style={styles.optionSub}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  grpKick: { fontFamily: 'DMSans_700Bold', fontSize: 11, letterSpacing: 0.8, color: '#7A7F94', marginTop: 12, marginBottom: 6, marginLeft: 4 },
  root: { flex: 1, backgroundColor: BG },
  statusShade: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: BG },
  content: { paddingHorizontal: 20, gap: 14 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: F.bold, fontSize: 28, color: INK, letterSpacing: -0.3 },
  qrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: ACCENT,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 999,
    minHeight: 40,
  },
  qrText: { fontFamily: F.bold, fontSize: 14, color: '#FFFFFF' },
  leadRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  addRow: { flexDirection: 'row', gap: 10 },
  mediaLine: { fontFamily: F.medium, fontSize: 13, color: '#3D4160' },
  mediaSame: { fontFamily: F.bold, color: '#4F46E5' },
  addBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: ACCENT,
    borderRadius: 14,
    minHeight: 46,
    paddingHorizontal: 10,
  },
  addBtnOutline: { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: ACCENT },
  addText: { fontFamily: F.bold, fontSize: 14, color: '#FFFFFF' },
  sectionHead: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1, color: MUTED, marginTop: 6, marginLeft: 4, marginBottom: -4 },
  requestRow: { borderWidth: 1.5, borderColor: '#C7D2FE' },
  laterIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#E0E7FF', alignItems: 'center', justifyContent: 'center' },
  xBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F0F1F4', alignItems: 'center', justifyContent: 'center' },
  codeBadge: { minWidth: 58, height: 44, borderRadius: 12, backgroundColor: '#E6ECFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  codeBadgeText: { fontFamily: F.bold, fontSize: 16, letterSpacing: 1, color: ACCENT },
  smallBtn: { backgroundColor: '#F0F1F4', height: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  smallBtnText: { fontFamily: F.bold, fontSize: 13, color: INK },
  codeBox: {
    marginTop: 16,
    marginBottom: 4,
    backgroundColor: '#F6F7FF',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#A5B4FC',
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: 'center',
  },
  codeLabel: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1.2, color: MUTED },
  codeBig: { fontFamily: F.bold, fontSize: 48, letterSpacing: 10, color: ACCENT, marginTop: 2 },
  waBtn: { flexDirection: 'row', gap: 8, backgroundColor: '#25D366', marginTop: 12 },
  sheetNote: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 18, color: MUTED, textAlign: 'center', marginTop: 12 },
  codeInput: {
    marginTop: 16,
    borderWidth: 2,
    borderColor: ACCENT,
    backgroundColor: '#F6F7FF',
    borderRadius: 18,
    paddingVertical: 14,
    textAlign: 'center',
    fontFamily: F.bold,
    fontSize: 40,
    letterSpacing: 14,
    color: ACCENT,
  },
  lead: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: SOFT },
  segRow: { flexDirection: 'row', backgroundColor: '#E8EAF1', borderRadius: 12, padding: 3, marginTop: 12, marginBottom: 4 },
  segBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: 10 },
  segOn: { backgroundColor: '#FFFFFF' },
  segText: { fontFamily: F.bold, fontSize: 13, color: SOFT },
  segTextOn: { color: '#0F2A52' },
  countText: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  loadError: { fontFamily: F.medium, fontSize: 13, color: DANGER },

  ePrev: { alignSelf: 'stretch', backgroundColor: '#F6F7FB', borderRadius: 16, padding: 10, marginTop: 14, gap: 6 },
  eBub: { maxWidth: '82%', borderRadius: 16, paddingVertical: 7, paddingHorizontal: 11 },
  eMe: { alignSelf: 'flex-end', backgroundColor: '#0F2A52', borderBottomRightRadius: 4 },
  eThem: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4 },
  eMeText: { fontFamily: F.bold, fontSize: 13, color: '#FFFFFF' },
  eThemText: { fontFamily: F.bold, fontSize: 13, color: '#0F2A52' },
  eTog: { backgroundColor: '#E8F6EE', borderRadius: 999, paddingVertical: 5, alignItems: 'center' },
  eTogText: { fontFamily: F.bold, fontSize: 12, color: '#1E8E5A' },
  eCta: { alignSelf: 'stretch', backgroundColor: '#F4B88A', borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 14, minHeight: 48, justifyContent: 'center' },
  eCtaText: { fontFamily: F.bold, fontSize: 15, color: '#0F2A52' },
  eQr: { fontFamily: F.bold, fontSize: 13, color: ACCENT, marginTop: 10 },
  moreCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#F4B88A', backgroundColor: '#FFF9F4', borderRadius: 18, padding: 12, marginTop: 4, marginBottom: 10 },
  moreIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFF4EA', alignItems: 'center', justifyContent: 'center' },
  moreTitle: { fontFamily: F.bold, fontSize: 14.5, color: '#0F2A52' },
  moreSub: { fontFamily: F.regular, fontSize: 13, color: MUTED, marginTop: 2 },
  moreBtn: { fontFamily: F.bold, fontSize: 13, color: ACCENT },
  empty: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 28,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E6ECFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontFamily: F.bold, fontSize: 17, color: INK, textAlign: 'center' },
  emptyText: { fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: SOFT, textAlign: 'center' },

  row: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaLine: { fontFamily: F.medium, fontSize: 12, color: '#7A7F94' },
  freshPill: {
    fontFamily: F.bold,
    fontSize: 10,
    color: '#0F2A52',
    backgroundColor: '#F4B88A',
    borderRadius: 999,
    paddingVertical: 2,
    paddingHorizontal: 7,
    overflow: 'hidden',
  },
  name: { fontFamily: F.bold, fontSize: 15, color: INK, flexShrink: 1 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  status: { fontFamily: F.regular, fontSize: 13, color: INK, flexShrink: 1 },
  statusMuted: { fontFamily: F.regular, fontSize: 13, color: MUTED },
  samePill: { backgroundColor: '#E6ECFF', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
  writeBtn: { backgroundColor: '#F4B88A', paddingVertical: 7, paddingHorizontal: 13, borderRadius: 999, marginLeft: 6 },
  writeText: { fontFamily: F.bold, fontSize: 13.5, color: '#0F2A52' },
  writeDot: { position: 'absolute', top: -2, right: -2, width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5487A', borderWidth: 2, borderColor: '#FFFFFF' },
  sumLine: { fontFamily: F.medium, fontSize: 13.5, color: MUTED, marginLeft: 4 },
  nmHead: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: MUTED, marginBottom: 8, marginLeft: 2 },
  nmBox: { backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden' },
  nmRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 11, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#F0F1F5' },
  nmName: { fontFamily: F.bold, fontSize: 14.5, color: '#0F2A52' },
  nmLine: { fontFamily: F.bold, fontSize: 13, color: '#0F2A52', marginTop: 2 },
  nmTime: { fontFamily: F.medium, fontSize: 11.5, color: '#9AA0B4' },
  nmCnt: { backgroundColor: '#E5487A', borderRadius: 11, minWidth: 22, height: 22, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  nmCntText: { fontFamily: F.bold, fontSize: 12, color: '#FFFFFF' },
  sumRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sumRowText: { fontFamily: F.bold, fontSize: 13.5, color: INK, flexShrink: 1 },
  sameText: { fontFamily: F.bold, fontSize: 12, color: ACCENT },
  askBtn: {
    backgroundColor: ACCENT,
    minWidth: 72,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askText: { fontFamily: F.bold, fontSize: 14, color: '#FFFFFF' },
  askedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F0F1F4',
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  askedText: { fontFamily: F.bold, fontSize: 13, color: MUTED },
  allowCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },

  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 18, gap: 8 },
  cardTitle: { fontFamily: F.bold, fontSize: 15, color: INK },
  cardSub: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: SOFT },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: ACCENT,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginTop: 4,
  },
  input: { flex: 1, fontFamily: F.medium, fontSize: 17, color: INK, paddingVertical: 12 },
  counter: { fontFamily: F.medium, fontSize: 12, color: MUTED },
  ruleRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#B9BCC6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxOn: { backgroundColor: ACCENT, borderColor: ACCENT },
  ruleText: { flex: 1, fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: INK },
  link: { fontFamily: F.bold, fontSize: 13, color: ACCENT },
  formError: { fontFamily: F.medium, fontSize: 13, color: DANGER, marginLeft: 4 },
  primaryBtn: { backgroundColor: ACCENT, borderRadius: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: F.bold, fontSize: 16, color: '#FFFFFF' },
  dangerBtn: { backgroundColor: DANGER, borderRadius: 16, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  ghostBtn: { backgroundColor: '#F0F1F4', borderRadius: 16, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  ghostText: { fontFamily: F.bold, fontSize: 16, color: INK },

  sheetWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,14,28,0.45)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 22, paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D9DBE1', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 6 },
  sheetName: { fontFamily: F.bold, fontSize: 18, color: INK },
  option: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEFF2',
    minHeight: 52,
  },
  optionTitle: { fontFamily: F.bold, fontSize: 16 },
  optionSub: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: SOFT },
  reportTitle: { fontFamily: F.bold, fontSize: 20, color: INK, marginBottom: 4 },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderColor: '#E1E3E9',
    borderRadius: 16,
    padding: 14,
    minHeight: 52,
  },
  reasonOn: { borderColor: ACCENT },
  reasonText: { flex: 1, fontFamily: F.bold, fontSize: 15, color: INK },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#B9BCC6', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: ACCENT },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: ACCENT },
  gameBtn: { backgroundColor: '#7C3AED', borderRadius: 999, height: 36, minWidth: 42, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', marginRight: 6 },
  gameBtnText: { fontSize: 17 },
});

// 1.6.4c: Sohbeti Arkadaşlar sekmesi dışında (Mesaj kutusu) açmak için: sor, çıkar, şikayet bu dosyadaki metinlerle
export function FriendChatHost({
  lang,
  friend,
  topInset,
  bottomInset,
  myActivityId,
  activityInfo,
  onClose,
  onPickActivity,
  onGone,
  openGames,
  suggestKey,
  onGoNow,
}: {
  onGoNow?: () => void; // 1.6.5o
  openGames?: boolean; // 1.6.5l
  suggestKey?: string | null; // 1.6.5m: bildirimden gelen hazır mesaj
  lang: Lang;
  friend: Friend | null;
  topInset: number;
  bottomInset: number;
  myActivityId: string | null;
  activityInfo: (id: string) => ActivityInfo | null;
  onClose: () => void;
  onPickActivity: (id: string) => void;
  onGone: (id: string) => void; // arkadaşlıktan çıkarıldı ya da şikayet edildi
}) {
  const t = T[lang];
  const [reportFor, setReportFor] = useState<Friend | null>(null);
  const showError = () => Alert.alert(t.error, t.errorText, [{ text: t.ok }]);

  async function ask(f: Friend) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const r = await sendAsk(f.id);
    if (r === 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Alert.alert(t.ask, t.askDone(f.name), [{ text: t.ok }]);
      return;
    }
    if (r === 'not_friend' || r === 'network') return showError();
    Alert.alert(t.ask, t.askMsg[r](f.name), [{ text: t.ok }]);
  }

  function askRemove(f: Friend) {
    setTimeout(() => {
      Alert.alert(t.removeAsk(f.name), t.removeAskText, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.removeYes,
          style: 'destructive',
          onPress: async () => {
            try {
              await removeFriend(f.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              onClose();
              onGone(f.id);
            } catch {
              showError();
            }
          },
        },
        {
          text: t.blockYes,
          style: 'destructive',
          onPress: async () => {
            try {
              await blockFriend(f.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              onClose();
              onGone(f.id);
              setTimeout(() => Alert.alert(t.blockYes, t.blockDone, [{ text: t.ok }]), 300);
            } catch {
              showError();
            }
          },
        },
      ]);
    }, 300);
  }

  async function sendReport(f: Friend, reason: ReportReason) {
    setReportFor(null);
    try {
      await reportFriend(f.id, reason);
      onClose();
      onGone(f.id);
      setTimeout(() => Alert.alert(t.reportDone, t.reportDoneText, [{ text: t.ok }]), 300);
    } catch {
      showError();
    }
  }

  return (
    <>
      <FriendChat
        visible={!!friend}
        lang={lang}
        friend={friend}
        topInset={topInset}
        bottomInset={bottomInset}
        myActivityId={myActivityId}
        activityInfo={activityInfo}
        openGames={openGames}
        suggestKey={suggestKey}
        onGoNow={onGoNow}
        onClose={onClose}
        onPickActivity={onPickActivity}
        onAsk={ask}
        onRemove={askRemove}
        onReport={(f) => setReportFor(f)}
      />
      <ReportSheet lang={lang} friend={reportFor} bottomInset={bottomInset} onClose={() => setReportFor(null)} onSend={sendReport} />
    </>
  );
}
