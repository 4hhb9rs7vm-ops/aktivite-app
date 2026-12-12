import { ComponentType, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  BackHandler,
  Easing,
  Linking,
  Modal,
  PixelRatio,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop, Svg } from 'react-native-svg';
import {
  Airplane,
  Armchair,
  Baby,
  Barbell,
  Bed,
  BookOpen,
  Briefcase,
  Broom,
  Cake,
  Car,
  ClockClockwise,
  Coffee,
  CookingPot,
  DeviceMobile,
  FlowerLotus,
  Flag,
  ForkKnife,
  GameController,
  GenderIntersex,
  GlobeHemisphereEast,
  GraduationCap,
  HeartBreak,
  Hourglass,
  Leaf,
  MapPin,
  PauseCircle,
  PersonSimpleWalk,
  ShoppingCart,
  Smiley,
  SmileyAngry,
  SmileySad,
  Storefront,
  Television,
  Thermometer,
  UsersThree,
  LockSimple,
  Wallet,
} from 'phosphor-react-native';
import * as Haptics from 'expo-haptics';
import * as SplashScreen from 'expo-splash-screen';
import * as Localization from 'expo-localization';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
  useFonts,
} from '@expo-google-fonts/dm-sans';
import { ensureSession, supabase } from '@/lib/supabase';
import {
  activityName,
  registerActivityNames,
  COUNTRY_TR,
  countryFromRegion,
  countryLabel,
  countryOptions,
  dayPart,
  formatCount,
  formatPct,
  GENDER_VALUES,
  genderLabel,
  Lang,
  loadLang,
  momentLabel,
  ratioLine,
  saveLang,
  STRINGS,
  Strings,
  deviceRegion,
  isAbroad,
  COUNTRY_OTHER,
} from '@/lib/i18n';
import { syncMyCountry } from '@/lib/share';
import { buildStory, Story } from '@/lib/shareCard';
import {
  getMomentForDay,
  getNotifications,
  getTodayMoment,
  hasNotificationPermission,
  cancelResultNotifications,
  isDailyMomentEnabled,
  requestNotificationPermission,
  scheduleDailyMoments,
  setDailyMomentEnabled,
} from '@/lib/notifications';
import {
  FRIENDS_TAB_ENABLED,
  isStudentSegment,
  loadMe,
  Me,
  ME_KEY,
  onProfileChanged,
  saveMe,
  segmentOf,
  SEGMENTS,
  STUDENT,
  type Segment,
} from '@/lib/me';
import { ResultExtraCard, SLEEP_UNTIL_KEY } from '@/components/SubCards';
import * as Clipboard from 'expo-clipboard';
import { createInvite, getMyInvites, inviteUrl, momentMessage } from '@/lib/invite';
import { serverResultPushOn } from '@/lib/flags';
import { answerSegment, cancelLeagueNotification, markHomeReturn } from '@/lib/campus';
import { CampusSchoolPicker } from '@/components/CampusLeague';
import { initFirstRun, resetFirstRun } from '@/lib/firstRun';
import { PointsMomentHost, PredictionChip, PredictionWeeklyHost, WelcomePointsHost } from '@/components/Prediction';
import { claimShareBonus, pointsChanged, shareBonusClaimed, SHARE_DAY_POINTS, SHARE_POINTS } from '@/lib/prediction';
import { claimPromptSlot } from '@/lib/firstVisit';
import { onClubEntered } from '@/lib/clubs';
import { UNIVERSITY_OTHER } from '@/lib/universities';
import { TAB_BAR_HEIGHT, TabBar, TabId } from '@/components/TabBar';
import { firstAbNow, getFirstAb, requestGateCheck } from '@/lib/firstAb';
import { MeTab } from '@/components/MeTab';
import { ProfileButton } from '@/components/ProfileButton';
import { OpenInviteCard } from '@/components/OpenInviteCard';
import { ActivityInfo, FriendsTab } from '@/components/FriendsTab';
import { PollsTab } from '@/components/PollsTab';
import { istanbulToday, pollsVisible } from '@/lib/dailyQuestion';
import { track } from '@/lib/analytics';
import { SelamBanner, SelamCard } from '@/components/SelamCard';
import { OptionalSlot } from '@/components/OptionalSlot';
import { ConnectCard } from '@/components/ConnectCard';
import { HomeInboxCard } from '@/components/HomeInboxCard';
import { OneSlot } from '@/components/OneSlot';
import { FriendsNowRow } from '@/components/FriendsNowRow';
import { PlanHomeCard } from '@/components/PlanHomeCard';
import { UpdateCard } from '@/components/UpdateCard';
import { InboxTab } from '@/components/InboxTab';
import { type Catalog, isSensitiveActivity, loadCachedCatalog, refreshCatalog } from '@/lib/catalog';
import { syncWidget } from '@/lib/widget';
import { applySubs } from '@/lib/subs';
import { checkBadges } from '@/lib/badges';
import { fetchLatestSelamSummary, fmtSelam, onSelamChanged, SelamSummary } from '@/lib/selam';
import { answerAsks, onOpenTab, openTabFromNotification, registerPushToken } from '@/lib/ask';
import { openChatFromNotification, takeReturnChat } from '@/lib/friendMsgs';
import { acceptNotifAsk, canAskNotifHome, noteNotifHomeDeclined } from '@/lib/notifAsk';
import { NotifSheet } from '@/components/NotifSheet';
import { OkNokTab } from '@/components/OkNokTab';
import { FirstFriendCard } from '@/components/FirstFriendCard';
import { SimilarPeople } from '@/components/SimilarPeople';
import { TogetherBanner, TogetherCard, TogetherRoomHost } from '@/components/Together';
import { ZamanBanner, ZamanHost } from '@/components/Zaman';
import { kindForActivity } from '@/lib/together';
import { MomentExtras } from '@/components/MomentExtras';
import { WeatherLine } from '@/components/WeatherLine';
import { NotifPickCard } from '@/components/NotifPickCard';
import { OPEN_TOAST_KEY, RandomFindCard, RandomToast } from '@/components/RandomGame';
import { PassiveCard, usePassiveCard } from '@/components/PassiveCard';
import { BadgesTab } from '@/components/BadgesTab';
import { MomentRecent } from '@/components/MomentRecent';
import { FamiliarFaces } from '@/components/Belonging';
import { AskIncomingCard } from '@/components/AskIncomingCard';
import { onPendingPick, withMoment } from '@/lib/pendingPick';
import { FriendSameCard, OffWorkCard, PromiseDueCard, PromiseSetCard, WeekReadyCard, YesterdayCard } from '@/components/DailyHooks';
import { InviteJoinStep } from '@/components/InviteJoinStep';
import { MissedCard } from '@/components/MissedCard';
import { onResultSeen, type SeenKind } from '@/lib/overlay';
import { isOverlayBusy, setOverlayBusy, whenOverlayFree } from '@/lib/overlay';
import {
  deleteFriendData,
  getMyFriendProfile,
  FRIEND_MUTES_KEY,
  FRIENDS_SETUP_KEY,
  isFriendsSetup,
  updateFriendName,
  updateMoodShare,
} from '@/lib/friends';

// Seçim kilidi: kullanıcı yarım saatte bir yeni an seçebilir.
// Not: kişinin istatistikte sayıldığı süre (şu an 3 saat) Supabase fonksiyonlarında ayarlanır, burada değil.
const SESSION_MS = 30 * 60 * 1000;
// 1.6.1: an kilidi aktiviteye göre (sunucu kataloğundaki lock_min). Mola / çay 15 dk, yemek / telefon 20 dk, diğerleri 30 dk.
const LOCK_MIN_BY_ID: Record<string, number> = {};
// 1.6.8b: test hesabı (Şu An Ekibi, resmi profil)
// 1.6.9a: yalnızca ekip hesabında an kilidi yok: an, yeni an seçilene kadar sürer (12 saat), istediği kadar değiştirebilir.
// Sonuç ekranında alt menü de görünür. Diğer herkes için kurallar aynı.
let TESTER = false;
const TESTER_KEY = 'tester_v1';
const TESTER_MOMENT_MS = 12 * 3600 * 1000;
function lockMsFor(id: string | null | undefined): number {
  if (TESTER) return TESTER_MOMENT_MS;
  const m = id ? LOCK_MIN_BY_ID[id] : undefined;
  return (m && m >= 5 && m <= 120 ? m : 30) * 60 * 1000;
}
// Gece modu: 23:00 – 05:00 arası daha yumuşak mesajlar gösterilir
function isNight(d = new Date()) {
  const h = d.getHours();
  return h >= 23 || h < 5;
}
const INSTA_HANDLE = '@suan.app';
const SPLASH_MS = 2200; // açılış animasyonu (önceden 3500)
// Davet bağlantısı: telefonu tanıyıp App Store'a ya da Google Play'e yönlendiren sayfa
const INVITE_URL = 'https://4hhb9rs7vm-ops.github.io/aktivite-app/indir/';
const FRIENDS_TIP_KEY = 'friends_tip_seen_v1';
// 1.3.0 (9): ilk açılışta "Hoş geldin" kartı ve ilk sonuçta paylaş ipucu (cihaz başına bir kez)
const WELCOME_KEY = 'welcome_seen_v2';
const SHARE_TIP_KEY = 'share_tip_seen_v1';
// 1.5.1: "Bu oran hikâyelik!" ipucu, gerçek bir oran çıktığında ilk 3 kez (günde en fazla 1)
const SHARE_TIP2_KEY = 'share_tip_v2'; // { n: gösterim sayısı, day: 'YYYY-MM-DD' }
const SHARE_TIP_MAX = 3;
const SUPPORT_GAP_MS = 7 * 24 * 3600 * 1000; // 166o: "birlikte büyütelim" en fazla haftada bir

const PRIVACY_URLS: Record<Lang, string> = {
  tr: 'https://4hhb9rs7vm-ops.github.io/aktivite-app/gizlilik/',
  en: 'https://4hhb9rs7vm-ops.github.io/aktivite-app/privacy/',
};
const DASHBOARD_THRESHOLD = 5000;
const ACTIVE_COUNT_POLL_MS = 45 * 1000;
const TOP_NOW_MIN = 20; // "Şu an dünyada en çok" satırı için gereken en az kişi
const HERO_COUNT_THRESHOLD = 1000; // Bu sayının üstünde aktif kişi sayısı gösterilir
const RATIO_POLL_MS = 40 * 1000; // Veri yokken oran bu aralıkla yeniden kontrol edilir
const NOTIF_ASK_DELAY_MS = 2500;
// Yarım saatte tek an kuralı: seçilen an SESSION_MS boyunca kilitli kalır.
// İlk birkaç dakika yanlış seçimi düzeltmek için değiştirme hakkı var.
// İleride premium kullanıcılar için bu sayı artırılabilir (ör. 3-4).
const FREE_MOMENTS_PER_HOUR = 1;
const CHANGE_GRACE_MS = 2 * 60 * 1000;
const LOCK_KEY = 'current_moment_v1';
// startedAt = yarım saatlik pencerenin başlangıcı; graceUsed = düzeltme hakkı bu pencerede kullanıldı
type MomentLock = { id: string; startedAt: number; graceUsed?: boolean };
const CARRY_KEY = 'moment_carry_v1'; // düzeltme sonrası pencerenin başlangıcı (yeni seçim gelene kadar)

// An geçmişi: sadece telefonda tutulur, sunucuya gönderilmez
const HISTORY_KEY = 'moment_history_v1';
// "An bitince haber ver" tercihi ve planlanan bildirimin kimliği
const END_NOTIFY_KEY = 'moment_end_notify_v1';
const END_NOTIF_ID_KEY = 'moment_end_notif_id_v1';
const END_NOTIF_COUNT_KEY = 'moment_end_notif_count_v1';

async function cancelMomentEndNotification() {
  try {
    const Notifications = getNotifications();
    if (!Notifications) return;
    const id = await AsyncStorage.getItem(END_NOTIF_ID_KEY);
    if (!id) return;
    // Henüz gönderilmemiş bir bildirim iptal ediliyorsa günlük hakkı geri ver
    const pending = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    if (pending.some((n) => n.identifier === id)) {
      await Notifications.cancelScheduledNotificationAsync(id);
      const raw = await AsyncStorage.getItem(END_NOTIF_COUNT_KEY);
      const saved = raw ? JSON.parse(raw) : null;
      if (saved && saved.count > 0) {
        await AsyncStorage.setItem(END_NOTIF_COUNT_KEY, JSON.stringify({ ...saved, count: saved.count - 1 }));
      }
    }
    await AsyncStorage.removeItem(END_NOTIF_ID_KEY);
  } catch {}
}

// Bildirim kuralları (1.3):
// • "Yeni an" hatırlatması: seçimden 60 dk sonra, kullanıcı açarsa; günde en fazla 2.
//   (1.4'te arkadaş bildirimleri açık olanlarda günde 1'e inecek.)
// • Sessiz saatler: 22:00 – 09:00 arası hatırlatma gitmez.
// • Günün Anı'na 30 dk'dan yakınsa hatırlatma gitmez; Günün Anı zaten aynı soruyu soruyor.
// • Kilitliyken istenirse, kilit bitince tek seferlik ekstra bildirim (günlük sınıra dahil değil).
const REMIND_AFTER_MS = 60 * 60 * 1000;
const END_NOTIF_DAILY_MAX = 2;
const QUIET_FROM_HOUR = 22;
const QUIET_UNTIL_HOUR = 9;
const MOMENT_CLASH_MS = 30 * 60 * 1000;
const LOCK_NOTIF_ID_KEY = 'lock_end_notif_id_v1';

function inQuietHours(d: Date) {
  const h = d.getHours();
  return h >= QUIET_FROM_HOUR || h < QUIET_UNTIL_HOUR;
}

function nearDailyMoment(at: Date) {
  const m = getMomentForDay(at).getTime();
  return Math.abs(at.getTime() - m) < MOMENT_CLASH_MS;
}

// 1.5.6: "yeni an" hatırlatması kaldırıldı (hatırlatma türü bildirimler işe yaramıyor, rahatsız ediyor).
// Eski sürümde kurulmuş bir hatırlatma varsa iptal edilir; yenisi kurulmaz.
async function scheduleMomentEndNotification(_startedAt: number, _lang: Lang) {
  await cancelMomentEndNotification();
}

// Kilitliyken "haber ver" denirse: kilit bitince tek seferlik bildirim
// 1.5.6: kaldırıldı. Eski sürümde kurulmuş bildirim varsa iptal edilir.
async function cancelLockEndNotification(): Promise<void> {
  try {
    const Notifications = getNotifications();
    const old = await AsyncStorage.getItem(LOCK_NOTIF_ID_KEY);
    if (old && Notifications) await Notifications.cancelScheduledNotificationAsync(old).catch(() => {});
    if (old) await AsyncStorage.removeItem(LOCK_NOTIF_ID_KEY);
  } catch {}
}
const HISTORY_MAX = 600;
type MomentEntry = { id: string; at: number; guess: number | null; pct: number | null };

function dayKey(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// Seri: bugün (ya da henüz bugün seçim yoksa dün) geriye doğru kesintisiz günler
function computeStreak(history: MomentEntry[]) {
  const days = new Set(history.map((h) => dayKey(h.at)));
  const today = new Date();
  const doneToday = days.has(dayKey(today.getTime()));
  let cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!doneToday) cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(cursor.getTime()))) {
    count++;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  return { count, doneToday };
}

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const INK = '#16161a';
const SOFT = '#5b5b66';
const FAINT = '#8d8d98';
const BRAND = '#4F46E5';
const LOGO_NAVY = '#0F2A52';

const SP = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
const FS = { xs: 12, sm: 13, base: 14, md: 15, lg: 17, xl: 20, xxl: 28 };

const DUR = 220;
const EASE = Easing.out(Easing.cubic);

const CARD_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.06,
  shadowRadius: 10,
  elevation: 3,
};
// Ekranı tamamen kaplayan katman (StyleSheet.absoluteFillObject yerine, her sürümde çalışır)
const ABS_FILL = {
  position: 'absolute' as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};
const SOFT_SHADOW = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.04,
  shadowRadius: 6,
  elevation: 2,
};

const PALETTE = {
  indigo: { bg: '#EEF0FF', fg: '#4F46E5', grad: ['#8B7CF6', '#4338CA'] as [string, string] },
  teal: { bg: '#E6F7F7', fg: '#0E8A8A', grad: ['#2DD4C7', '#0F766E'] as [string, string] },
  amber: { bg: '#FFF3E4', fg: '#B45309', grad: ['#FBBF24', '#B45309'] as [string, string] },
  rose: { bg: '#FFF1F2', fg: '#E11D48', grad: ['#FB7185', '#BE123C'] as [string, string] },
};

type PhIcon = ComponentType<{
  size?: number;
  color?: string;
  weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone';
}>;
type Peak = { hour: number; spread: number };
type Activity = {
  id: string;
  name: string;
  icon: PhIcon;
  bg: string;
  fg: string;
  grad: [string, string];
  world: number;
  country: number;
  peaks: Peak[];
  mood?: boolean;
};

const ACTIVITIES: Activity[] = [
  { id: 'lying', name: 'Uzanıyorum', icon: Bed, ...PALETTE.indigo, world: 22, country: 30, peaks: [{ hour: 3, spread: 3.5 }] },
  { id: 'work', name: 'İşteyim', icon: Briefcase, ...PALETTE.indigo, world: 18, country: 14, peaks: [{ hour: 11, spread: 4.5 }] },
  { id: 'eat', name: 'Yemek yiyorum', icon: ForkKnife, ...PALETTE.amber, world: 7.5, country: 9, peaks: [{ hour: 8, spread: 1.3 }, { hour: 13, spread: 1.3 }, { hour: 19, spread: 1.3 }] },
  { id: 'cook', name: 'Yemek yapıyorum', icon: CookingPot, ...PALETTE.amber, world: 5, country: 7, peaks: [{ hour: 12, spread: 1.3 }, { hour: 18.5, spread: 1.5 }] },
  { id: 'travel', name: 'Yoldayım', icon: Car, ...PALETTE.teal, world: 8, country: 10, peaks: [{ hour: 8, spread: 1.3 }, { hour: 18, spread: 1.3 }] },
  { id: 'study', name: 'Ders çalışıyorum', icon: BookOpen, ...PALETTE.indigo, world: 6, country: 7, peaks: [{ hour: 20, spread: 4 }] },
  { id: 'sport', name: 'Spor yapıyorum', icon: Barbell, ...PALETTE.teal, world: 4, country: 3, peaks: [{ hour: 19, spread: 3 }] },
  { id: 'tv', name: 'Dizi/film izliyorum', icon: Television, ...PALETTE.rose, world: 7, country: 8, peaks: [{ hour: 21, spread: 3 }] },
  { id: 'coffee', name: 'Kahve içiyorum', icon: Coffee, ...PALETTE.amber, world: 5, country: 6, peaks: [{ hour: 9, spread: 2.5 }] },
  { id: 'gaming', name: 'Oyun oynuyorum', icon: GameController, ...PALETTE.rose, world: 9, country: 6, peaks: [{ hour: 22, spread: 4 }] },
  { id: 'shop', name: 'Alışverişteyim', icon: ShoppingCart, ...PALETTE.amber, world: 3.5, country: 3, peaks: [{ hour: 15, spread: 4 }] },
  { id: 'chores', name: 'Ev işi yapıyorum', icon: Broom, ...PALETTE.teal, world: 5, country: 2, peaks: [{ hour: 11, spread: 4 }] },
  { id: 'friends', name: 'Arkadaşlarlayım', icon: UsersThree, ...PALETTE.rose, world: 4.5, country: 2, peaks: [{ hour: 20, spread: 4 }] },
  { id: 'scrolling', name: 'Telefonda geziniyorum', icon: DeviceMobile, ...PALETTE.rose, world: 10, country: 8, peaks: [{ hour: 22, spread: 3 }] },
  { id: 'resting', name: 'Dinleniyorum', icon: Leaf, ...PALETTE.teal, world: 8, country: 6, peaks: [{ hour: 14, spread: 5 }] },
  { id: 'walk', name: 'Yürüyüşteyim', icon: PersonSimpleWalk, ...PALETTE.teal, world: 3, country: 3, peaks: [{ hour: 8, spread: 2 }, { hour: 19, spread: 2.5 }] },
  { id: 'vacation', name: 'Tatildeyim', icon: Airplane, ...PALETTE.amber, world: 2, country: 2, peaks: [{ hour: 13, spread: 6 }] },
  // 1.5.5: yeni aktiviteler (sunucuda presence_activity_id_check kısıtına eklendi)
  { id: 'kids', name: 'Çocukla ilgileniyorum', icon: Baby, ...PALETTE.rose, world: 3, country: 3, peaks: [{ hour: 10, spread: 3 }, { hour: 17, spread: 3 }] },
  { id: 'break', name: 'Moladayım', icon: PauseCircle, ...PALETTE.indigo, world: 3, country: 3, peaks: [{ hour: 10.5, spread: 1 }, { hour: 15.5, spread: 1 }] },
  { id: 'store', name: 'Dükkandayım', icon: Storefront, ...PALETTE.amber, world: 2, country: 2, peaks: [{ hour: 14, spread: 5 }] },
  { id: 'shift', name: 'Vardiyadayım / nöbetteyim', icon: ClockClockwise, ...PALETTE.indigo, world: 2, country: 2, peaks: [{ hour: 23, spread: 6 }] },
  { id: 'happy', name: 'Neşeliyim', icon: Smiley, ...PALETTE.indigo, world: 8, country: 7, peaks: [{ hour: 20, spread: 5 }], mood: true },
  { id: 'calm', name: 'Huzurluyum', icon: FlowerLotus, ...PALETTE.indigo, world: 6, country: 5, peaks: [{ hour: 10, spread: 5 }], mood: true },
  { id: 'hurt', name: 'Kırgınım', icon: HeartBreak, ...PALETTE.indigo, world: 4, country: 4, peaks: [{ hour: 22, spread: 4 }], mood: true },
  { id: 'angry', name: 'Öfkeliyim', icon: SmileyAngry, ...PALETTE.indigo, world: 4, country: 4, peaks: [{ hour: 18, spread: 4 }], mood: true },
  { id: 'bored', name: 'Sıkılıyorum', icon: SmileySad, ...PALETTE.indigo, world: 7, country: 5, peaks: [{ hour: 15, spread: 5 }], mood: true },
  { id: 'procrastinating', name: 'Erteliyorum', icon: Hourglass, ...PALETTE.indigo, world: 8, country: 6, peaks: [{ hour: 15, spread: 4 }], mood: true },
  { id: 'nothing', name: 'Boş boş oturuyorum', icon: Armchair, ...PALETTE.indigo, world: 6, country: 5, peaks: [{ hour: 16, spread: 5 }], mood: true },
  { id: 'sick', name: 'Hastayım', icon: Thermometer, ...PALETTE.indigo, world: 4, country: 4, peaks: [{ hour: 10, spread: 6 }], mood: true },
  { id: 'money', name: 'Borçları düşünüyorum', icon: Wallet, ...PALETTE.indigo, world: 5, country: 4, peaks: [{ hour: 21, spread: 4 }], mood: true },
];

const ACTIVITIES_BY_ID: Record<string, Activity> = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a]));

// 1.5.5: ana ekranda aktiviteler sabit gruplarda, grup içinde sabit sırada durur (yerleri ezberlenebilsin)
const ACTIVITY_GROUPS: { id: string; tr: string; en: string; ids: string[] }[] = [
  { id: 'home', tr: 'Evde', en: 'At home', ids: ['lying', 'resting', 'eat', 'cook', 'chores', 'kids'] },
  { id: 'fun', tr: 'Keyif ve ekran', en: 'Fun and screens', ids: ['scrolling', 'gaming', 'tv', 'coffee'] },
  { id: 'work', tr: 'İş ve okul', en: 'Work and school', ids: ['study', 'work', 'break', 'store', 'shift'] },
  { id: 'out', tr: 'Yolda ve dışarıda', en: 'Out and about', ids: ['travel', 'friends', 'shop', 'sport', 'walk', 'vacation'] },
];
const NEW_ACTIVITY_IDS = ['kids', 'break', 'store', 'shift'];
let NEW_TAG_KEY = 'new_acts_seen_v155'; // "yeni" etiketi ilk görüldükten sonra 7 gün durur
const NEW_TAG_MS = 7 * 24 * 60 * 60 * 1000;

// 1.6.0: sunucu katalogu (get_catalog). Uygulamadaki liste yedek olarak kalır.
// Uygulamada simgesi olan aktivite kendi simgesini kullanır; yeni aktiviteler emoji ile çizilir.
const BUILTIN_BY_ID: Record<string, Activity> = { ...ACTIVITIES_BY_ID };
const emojiIcons: Record<string, PhIcon> = {};
function emojiIcon(emoji: string): PhIcon {
  if (!emojiIcons[emoji]) {
    const E: PhIcon = ({ size = 20 }) => (
      <Text style={{ fontSize: Math.round(size * 0.92), lineHeight: Math.round(size * 1.2), textAlign: 'center' }} allowFontScaling={false}>
        {emoji}
      </Text>
    );
    emojiIcons[emoji] = E;
  }
  return emojiIcons[emoji];
}

function applyCatalog(c: Catalog) {
  const list: Activity[] = c.activities.map((a) => {
    const base = BUILTIN_BY_ID[a.id];
    return {
      id: a.id,
      name: a.tr,
      icon: base && !a.emoji ? base.icon : a.emoji ? emojiIcon(a.emoji) : base ? base.icon : emojiIcon('✨'),
      ...PALETTE[a.palette],
      world: a.world,
      country: base?.country ?? a.world,
      peaks: a.peaks,
      mood: a.mood || undefined,
    };
  });
  ACTIVITIES.splice(0, ACTIVITIES.length, ...list);
  // Kapatılan aktiviteler listeden kalkar ama geçmiş ve kilitli an için tanınmaya devam eder
  for (const k of Object.keys(ACTIVITIES_BY_ID)) delete ACTIVITIES_BY_ID[k];
  Object.assign(ACTIVITIES_BY_ID, BUILTIN_BY_ID, Object.fromEntries(list.map((a) => [a.id, a])));
  ACTIVITY_GROUPS.splice(
    0,
    ACTIVITY_GROUPS.length,
    ...c.groups
      .map((g) => ({
        id: g.id,
        tr: g.tr,
        en: g.en,
        ids: c.activities.filter((a) => (a.group === g.id || (a.also ?? []).includes(g.id)) && !a.mood).map((a) => a.id),
      }))
      .filter((g) => g.ids.length > 0)
  );
  const fresh = c.activities.filter((a) => a.isNew).map((a) => a.id);
  if (fresh.length) {
    NEW_ACTIVITY_IDS.splice(0, NEW_ACTIVITY_IDS.length, ...fresh);
    NEW_TAG_KEY = 'new_acts_seen_' + fresh.join('_');
  } else NEW_ACTIVITY_IDS.splice(0, NEW_ACTIVITY_IDS.length);
  registerActivityNames(c.activities);
  applySubs(c.subs);
  for (const k of Object.keys(LOCK_MIN_BY_ID)) delete LOCK_MIN_BY_ID[k];
  for (const a of c.activities) if (a.lockMin) LOCK_MIN_BY_ID[a.id] = a.lockMin;
  for (const k of Object.keys(ACT_HOURS)) delete ACT_HOURS[k];
  for (const a of c.activities)
    if (typeof a.fromH === 'number' && typeof a.toH === 'number') ACT_HOURS[a.id] = { from: a.fromH, to: a.toH };
}

// 1.6.4r: bazı anlar yalnızca belli saatlerde listede (Uyuyorum 21:00–05:00)
const ACT_HOURS: Record<string, { from: number; to: number }> = {};
function actOpenAt(id: string, hour: number): boolean {
  const w = ACT_HOURS[id];
  if (!w) return true;
  return w.from <= w.to ? hour >= w.from && hour < w.to : hour >= w.from || hour < w.to;
}


// 1.6.0b: grupların sırası saate göre (24 Kasım seçim analizi):
// 20:00–06:00 keyif ve ekran öne çıkıyor, 06:00–10:00 yolda ve dışarıda yükseliyor, diğer saatlerde katalog sırası.
// Listede olmayan gruplar (sunucudan sonradan eklenen) kendi sıralarıyla sona eklenir.
const GROUP_ORDER_BY_TIME: { from: number; to: number; order: string[] }[] = [
  { from: 20, to: 24, order: ['fun', 'hobby', 'home', 'work', 'out'] },
  { from: 0, to: 6, order: ['fun', 'hobby', 'home', 'work', 'out'] },
  { from: 6, to: 10, order: ['home', 'out', 'fun', 'hobby', 'work'] }, // 1.7.0r: Hobiler keyfin hemen ardından
];
function groupsForNow(hour: number = new Date().getHours()) {
  const open = ACTIVITY_GROUPS.map((g) => ({ ...g, ids: g.ids.filter((id) => actOpenAt(id, hour)) })).filter((g) => g.ids.length > 0);
  const rule = GROUP_ORDER_BY_TIME.find((r) => hour >= r.from && hour < r.to);
  if (!rule) return open;
  const rank = (id: string) => {
    const i = rule.order.indexOf(id);
    return i === -1 ? rule.order.length + ACTIVITY_GROUPS.findIndex((g) => g.id === id) : i;
  };
  return [...open].sort((a, b) => rank(a.id) - rank(b.id));
}

const FILTERS = [
  { id: 'world', label: 'Herkes' },
  { id: 'campus', label: 'Kampüs' },
  { id: 'country', label: 'Ülke' },
  { id: 'city', label: 'Şehir' },
  { id: 'age', label: 'Yaş' },
  { id: 'gender', label: 'Cinsiyet' },
] as const;

// Uygulama 15 yaş ve üstü, ama 15-17 listede gösterilmiyor (yetişkinler "çocuklar da mı kullanıyor" demesin)
const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55+'];

const CITIES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Aksaray', 'Amasya', 'Ankara', 'Antalya',
  'Ardahan', 'Artvin', 'Aydın', 'Balıkesir', 'Bartın', 'Batman', 'Bayburt', 'Bilecik',
  'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum',
  'Denizli', 'Diyarbakır', 'Düzce', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir',
  'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkâri', 'Hatay', 'Iğdır', 'Isparta', 'İstanbul',
  'İzmir', 'Kahramanmaraş', 'Karabük', 'Karaman', 'Kars', 'Kastamonu', 'Kayseri', 'Kilis',
  'Kırıkkale', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
  'Mardin', 'Mersin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Osmaniye', 'Rize',
  'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Şanlıurfa', 'Şırnak', 'Tekirdağ',
  'Tokat', 'Trabzon', 'Tunceli', 'Uşak', 'Van', 'Yalova', 'Yozgat', 'Zonguldak',
];

type FilterId = (typeof FILTERS)[number]['id'];
// campus: öğrencinin Ben sekmesinde seçtiği üniversite. Profilde saklanmaz, her seferinde "Ben" bilgisinden türetilir.
type Profile = { country?: string; age?: string; city?: string; gender?: string; campus?: string };

// Filtre simgeleri (karşılaştırma satırı)
const FILTER_ICONS: Record<FilterId, ComponentType<{ size?: number; color?: string; weight?: any }>> = {
  world: GlobeHemisphereEast,
  country: Flag,
  city: MapPin,
  age: Cake,
  gender: GenderIntersex,
  campus: GraduationCap,
};
// fallback 'campus_all': kampüsten yeterli kişi yok, tüm üniversiteliler arasındaki oran döndü (1.5.2)
// 1.6.0c: basis 'hour' → canlı kişi azken oran son 7 günün bu saatinden hesaplandı (etiket "Bu saatte")
type Ratio = { enough: boolean; pct?: number; fallback?: string; basis?: 'live' | 'hour' } | null;
type DashboardRow = { activity: string; cnt: number };


async function pushPresence(activityId: string, profile: Profile, consent: boolean) {
  if (!(await ensureSession())) return false;
  const p: Profile = consent ? profile : {};
  const { error } = await supabase.rpc('set_presence', {
    p_activity: activityId,
    p_country: p.country ?? null,
    p_age: p.age ?? null,
    p_city: p.city ?? null,
    p_gender: p.gender ?? null,
    p_university: p.campus ?? null,
  });
  return !error;
}

async function clearPresence() {
  if (await ensureSession()) await supabase.rpc('clear_presence');
}

async function fetchRatio(activityId: string, scope: string, value: string | null): Promise<Ratio> {
  if (!(await ensureSession())) return null;
  const { data, error } = await supabase.rpc('get_ratio', {
    p_activity: activityId,
    p_scope: scope,
    p_value: value,
  });
  if (error || !data) return null;
  return data as Ratio;
}

async function fetchActiveCount(): Promise<number | null> {
  if (!(await ensureSession())) return null;
  const { data, error } = await supabase.rpc('get_active_count');
  if (error || typeof data !== 'number') return null;
  return data;
}

// 1.5.2: Sunucu ayarları (şimdilik sadece Ülke filtresi). Fonksiyon yoksa ya da hata olursa filtre gizli kalır.
// 1.5.3: "Diğerleri ne yapıyor?" eşiği de sunucudan gelir (others_min). Gelmezse OTHERS_MIN kullanılır.
type AppFlags = { countryFilter: boolean; othersMin: number };
async function fetchAppFlags(): Promise<AppFlags> {
  const fallback: AppFlags = { countryFilter: false, othersMin: OTHERS_MIN };
  try {
    if (!(await ensureSession())) return fallback;
    const { data, error } = await supabase.rpc('get_app_flags');
    if (error || !data) return fallback;
    const d = data as { country_filter?: boolean; others_min?: number };
    const n = Number(d.others_min);
    return {
      countryFilter: !!d.country_filter,
      // Güvenlik için 6'nın altına inmez (oranlarda da en az 6 kişi kuralı var)
      othersMin: Number.isFinite(n) && n > 0 ? Math.max(6, Math.round(n)) : OTHERS_MIN,
    };
  } catch {
    return fallback;
  }
}

async function fetchDashboard(): Promise<DashboardRow[] | null> {
  if (!(await ensureSession())) return null;
  const { data, error } = await supabase.rpc('get_dashboard');
  if (error || !Array.isArray(data)) return null;
  return data as DashboardRow[];
}

// 1.6.2: İlk anı seçince bildirim izni ekranı gösterilmeli mi?
// Küçük kartın görülmesi bastırmaz; reddedilirse 3 gün sonra, en fazla 3 kez (bkz. notifAsk.ts).
async function shouldAskNotifications(): Promise<boolean> {
  // 1.6.4m: an seçince açılan büyük bildirim penceresi kapatıldı. 27 Kas'ta görenlerin %6'sı ertesi gün döndü
  // (görmeyenler %13), izin veren olmadı. İzin artık bağlamlı kartlarla soruluyor (soru, tepki, mesaj, teklif).
  if (Platform.OS === 'web') return false;
  return false && canAskNotifHome();
}

// Gündüz (09:00-18:00) standart ilk üç aktivite
const WEEKDAY_TOP = ['work', 'coffee', 'shop'];
const WEEKEND_TOP = ['shop', 'gaming', 'sport'];
const LIVE_WEIGHT = 0.5; // Karma yöntemde gerçek verinin ağırlığı

// Saate göre tahmini puan (0-1 arası); gündüz standart üçlü en üstte
function baselineScores(date: Date): Record<string, number> {
  const hour = date.getHours();
  const day = date.getDay();
  const weekend = day === 0 || day === 6;
  const main = ACTIVITIES.filter((a) => !a.mood);
  const raw: Record<string, number> = {};
  let max = 0;
  for (const a of main) {
    raw[a.id] = timeFactor(a.peaks, hour) * a.world;
    if (raw[a.id] > max) max = raw[a.id];
  }
  const scores: Record<string, number> = {};
  for (const a of main) scores[a.id] = max > 0 ? (raw[a.id] / max) * 0.9 : 0;
  if (hour >= 9 && hour < 18) {
    const top = weekend ? WEEKEND_TOP : WEEKDAY_TOP;
    top.forEach((id, i) => {
      scores[id] = 1 + (top.length - i) * 0.01;
    });
  }
  return scores;
}

// Ana aktiviteleri sırala: canlı veri varsa tahminle yarı yarıya karıştır
// Kullanıcının bu saatlerde (±2 saat, son 30 gün) en çok seçtikleri: 0-1 arası puan.
// En az 2 kez seçilmiş olmalı; tek seferlik seçim sıralamayı oynatmasın.
function personalScores(date: Date, history: MomentEntry[]): Record<string, number> {
  const hour = date.getHours() + date.getMinutes() / 60;
  const since = date.getTime() - 30 * 24 * 60 * 60 * 1000;
  const cnt: Record<string, number> = {};
  for (const h of history) {
    if (h.at < since) continue;
    const a = ACTIVITIES_BY_ID[h.id];
    if (!a || a.mood) continue;
    const d = new Date(h.at);
    if (circularDist(hour, d.getHours() + d.getMinutes() / 60) > 2) continue;
    cnt[h.id] = (cnt[h.id] ?? 0) + 1;
  }
  const max = Math.max(0, ...Object.values(cnt));
  const out: Record<string, number> = {};
  if (max < 2) return out;
  for (const id of Object.keys(cnt)) if (cnt[id] >= 2) out[id] = cnt[id] / max;
  return out;
}
const PERSONAL_WEIGHT = 0.6;

function rankMainActivities(date: Date, liveRows: DashboardRow[] | null, history: MomentEntry[] = []): Activity[] {
  const base = baselineScores(date);
  const mine = personalScores(date, history);
  let live: Record<string, number> | null = null;
  if (liveRows && liveRows.length > 0) {
    const maxCnt = Math.max(...liveRows.map((r) => r.cnt));
    if (maxCnt > 0) {
      live = {};
      for (const r of liveRows) live[r.activity] = r.cnt / maxCnt;
    }
  }
  const score = (a: Activity) => {
    const b = base[a.id] ?? 0;
    const p = PERSONAL_WEIGHT * (mine[a.id] ?? 0);
    if (!live) return b + p;
    return (1 - LIVE_WEIGHT) * b + LIVE_WEIGHT * (live[a.id] ?? 0) + p;
  };
  return ACTIVITIES.filter((a) => !a.mood).sort((a, b) => score(b) - score(a));
}

// 1.5.5 (31): boşluksuz ve 14 harften uzun ad ("Arkadaşlarlayım") dar kartta bölünmesin diye küçük punto alır.
// adjustsFontSizeToFit kullanılmıyor: iOS'ta ara sıra yazıyı okunmayacak kadar küçültüyordu.
function isLongWord(name: string) {
  return !name.includes(' ') && name.length > 14; // "Alışverişteyim" (14) normal puntoda sığıyor
}

function circularDist(a: number, b: number) {
  const d = Math.abs(a - b) % 24;
  return d > 12 ? 24 - d : d;
}

function timeFactor(peaks: Peak[], hour: number) {
  let best = 0;
  for (const p of peaks) {
    const d = circularDist(hour, p.hour);
    const g = Math.exp(-(d * d) / (2 * p.spread * p.spread));
    if (g > best) best = g;
  }
  return 0.5 + 1.5 * best;
}

function tap(select = false) {
  const p = select
    ? Haptics.selectionAsync()
    : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  p.catch(() => {});
}

function FadeIn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const o = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(o, { toValue: 1, duration: DUR, easing: EASE, useNativeDriver: true }).start();
  }, []);
  return <Animated.View style={[{ opacity: o }, style]}>{children}</Animated.View>;
}

function StaggerIn({
  delay,
  style,
  children,
}: {
  delay: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const o = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(10)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(o, { toValue: 1, duration: DUR, delay, easing: EASE, useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: DUR, delay, easing: EASE, useNativeDriver: true }),
    ]).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: o, transform: [{ translateY: y }] }]}>
      {children}
    </Animated.View>
  );
}

function PressableScale({
  onPress,
  wrapStyle,
  style,
  children,
}: {
  onPress: () => void;
  wrapStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.timing(scale, { toValue: v, duration: DUR / 2, easing: EASE, useNativeDriver: true }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(0.96)}
      onPressOut={() => to(1)}
      style={wrapStyle}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

function ActivityIcon({
  activity,
  size = 40,
  iconSize = 22,
  bg,
}: {
  activity: Activity;
  size?: number;
  iconSize?: number;
  bg?: string;
}) {
  const Icon = activity.icon;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: bg ?? activity.bg,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon size={iconSize} color={activity.fg} weight="duotone" />
    </View>
  );
}

// Ana ekran üst alanındaki dağınık insan figürleri (logodaki motif)
const HERO_PEOPLE = [
  { x: 10, y: 22, s: 16, o: 0.18 },
  { x: 42, y: 4, s: 14, o: 0.18 },
  { x: 76, y: 14, s: 20, o: 0.32 },
  { x: 112, y: 2, s: 14, o: 0.18 },
  { x: 28, y: 54, s: 18, o: 0.28 },
  { x: 66, y: 60, s: 14, o: 0.18 },
  { x: 102, y: 44, s: 24, o: 0.45 },
  { x: 132, y: 78, s: 14, o: 0.18 },
  { x: 86, y: 96, s: 16, o: 0.22 },
  { x: 48, y: 100, s: 12, o: 0.16 },
];

function HeroPeople() {
  return (
    <View style={styles.heroPeople} pointerEvents="none">
      {HERO_PEOPLE.map((p, i) => (
        <Ionicons
          key={i}
          name="person"
          size={p.s}
          color="#ffffff"
          style={{ position: 'absolute', left: p.x, top: p.y, opacity: p.o }}
        />
      ))}
    </View>
  );
}

function Sparkles({ color }: { color: string }) {
  const positions = [
    { x: -78, y: -6 },
    { x: 64, y: -26 },
    { x: -46, y: -58 },
    { x: 44, y: 14 },
    { x: -96, y: 34 },
    { x: 86, y: -64 },
  ];
  const vals = useRef(positions.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const anims = vals.map((v, i) =>
      Animated.timing(v, { toValue: 1, duration: 900, delay: i * 70, easing: EASE, useNativeDriver: true })
    );
    Animated.stagger(0, anims).start();
  }, []);
  return (
    <View style={ABS_FILL} pointerEvents="none">
      {vals.map((v, i) => {
        const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [0, -42] });
        const opacity = v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] });
        const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });
        const pos = positions[i];
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left: '50%',
              top: '36%',
              marginLeft: pos.x,
              marginTop: pos.y,
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: color,
              opacity,
              transform: [{ translateY }, { scale }],
            }}
          />
        );
      })}
    </View>
  );
}

// Logo figürleri — ajansın son logosundan (1024×1024 SVG koordinatları).
// Her figür: baş (daire) + gövde (yarım elips).
type LogoFigure = { cx: number; cy: number; r: number; bx: number; by: number; rx: number; ry: number };
const LOGO_FIGURES: LogoFigure[] = [
  { cx: 322.22, cy: 239.63, r: 17.57, bx: 286.2, by: 292.35, rx: 36.02, ry: 33.39 },
  { cx: 400.42, cy: 172.86, r: 17.57, bx: 364.39, by: 225.57, rx: 36.02, ry: 33.39 },
  { cx: 504.97, cy: 150.89, r: 17.57, bx: 468.95, by: 203.61, rx: 36.02, ry: 33.39 },
  { cx: 609.53, cy: 173.73, r: 17.57, bx: 573.5, by: 226.45, rx: 36.02, ry: 33.39 },
  { cx: 680.69, cy: 259.84, r: 17.57, bx: 644.67, by: 312.55, rx: 36.02, ry: 33.39 },
  { cx: 703.54, cy: 356.49, r: 17.57, bx: 667.51, by: 409.2, rx: 36.02, ry: 33.39 },
  { cx: 636.76, cy: 440.83, r: 17.57, bx: 600.74, by: 493.55, rx: 36.02, ry: 33.39 },
  { cx: 556.81, cy: 516.39, r: 17.57, bx: 520.79, by: 569.11, rx: 36.02, ry: 33.39 },
  { cx: 508.49, cy: 603.38, r: 17.57, bx: 472.46, by: 656.09, rx: 36.02, ry: 33.39 },
  { cx: 506.73, cy: 691.24, r: 17.57, bx: 470.71, by: 743.95, rx: 36.02, ry: 33.39 },
  { cx: 504.09, cy: 813.36, r: 26.36, bx: 450.06, by: 892.44, rx: 54.03, ry: 50.08 },
];
// Logonun çevresindeki kare alan (1024'lük koordinatlarda)
const LOGO_BOX_X = 42;
const LOGO_BOX_Y = 86;
const LOGO_BOX = 943;
const LOGO_CANVAS = 210;
const LOGO_SCALE = LOGO_CANVAS / LOGO_BOX;

function LogoFigureShape({ f }: { f: LogoFigure }) {
  // Figürün kendi sınırları
  const minX = f.bx;
  const maxX = f.bx + f.rx * 2;
  const minY = f.cy - f.r;
  const maxY = f.by;
  const w = (maxX - minX) * LOGO_SCALE;
  const h = (maxY - minY) * LOGO_SCALE;
  return (
    <Svg width={w} height={h} viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}>
      <Circle cx={f.cx} cy={f.cy} r={f.r} fill="#ffffff" />
      <Path
        d={`M${f.bx} ${f.by}A${f.rx} ${f.ry} 0 0 1 ${f.bx + f.rx * 2} ${f.by}Z`}
        fill="#ffffff"
      />
    </Svg>
  );
}

function SplashLogo() {
  const anims = useRef(LOGO_FIGURES.map(() => new Animated.Value(0))).current;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const seq = anims.map((v, i) =>
      Animated.spring(v, {
        toValue: 1,
        useNativeDriver: true,
        delay: i * 65,
        speed: 14,
        bounciness: 9,
      })
    );
    Animated.stagger(0, seq).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: EASE, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, easing: EASE, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const pulseScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] });
  const pulseOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.32] });

  return (
    <View style={{ width: LOGO_CANVAS, height: LOGO_CANVAS }}>
      <Animated.View
        style={{
          position: 'absolute',
          width: LOGO_CANVAS,
          height: LOGO_CANVAS,
          borderRadius: LOGO_CANVAS / 2,
          backgroundColor: '#ffffff',
          opacity: pulseOpacity,
          transform: [{ scale: pulseScale }],
        }}
      />
      {LOGO_FIGURES.map((f, i) => {
        const v = anims[i];
        const angle = (i / LOGO_FIGURES.length) * Math.PI * 2;
        const fromX = Math.cos(angle) * 130;
        const fromY = Math.sin(angle) * 130;
        const translateX = v.interpolate({ inputRange: [0, 1], outputRange: [fromX, 0] });
        const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [fromY, 0] });
        const opacity = v.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] });
        const left = (f.bx - LOGO_BOX_X) * LOGO_SCALE;
        const top = (f.cy - f.r - LOGO_BOX_Y) * LOGO_SCALE;
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              left,
              top,
              opacity,
              transform: [{ translateX }, { translateY }],
            }}
          >
            <LogoFigureShape f={f} />
          </Animated.View>
        );
      })}
    </View>
  );
}

function MiniLogoMark({ color = '#ffffff', size = 16 }: { color?: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
      <Ionicons name="person" size={size * 0.72} color={color} style={{ opacity: 0.6 }} />
      <Ionicons name="person" size={size} color={color} />
      <Ionicons name="person" size={size * 0.72} color={color} style={{ opacity: 0.6 }} />
    </View>
  );
}

function InstaBadge({ size = 22 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, marginRight: 7 }}>
      <Svg width={size} height={size} viewBox="0 0 26 26">
        <Defs>
          <LinearGradient id="ig" x1="0" y1="26" x2="26" y2="0">
            <Stop offset="0" stopColor="#FEDA75" />
            <Stop offset="0.35" stopColor="#FA7E1E" />
            <Stop offset="0.65" stopColor="#D62976" />
            <Stop offset="1" stopColor="#962FBF" />
          </LinearGradient>
        </Defs>
        <Rect width="26" height="26" rx="7" fill="url(#ig)" />
      </Svg>
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="logo-instagram" size={size * 0.62} color="#ffffff" />
      </View>
    </View>
  );
}

function Splash({ tx }: { tx: Strings }) {
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: DUR, delay: 800, easing: EASE, useNativeDriver: true }).start();
  }, []);
  return (
    <SafeAreaView style={styles.splashSafe}>
      <StatusBar style="light" />
      <View style={styles.splashCenter}>
        <SplashLogo />
        <Animated.View style={{ opacity: fade, marginTop: SP.xxl }}>
          <Text style={styles.splashQuestion}>{tx.splashQuestion}</Text>
          <Text style={styles.splashHint}>{tx.splashHint}</Text>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

// 1.6.0b: Oran alanı kaydırılabilir; altta devamı varsa hafif solma gösterilir (aşağıda tepki kutusu olduğu belli olsun)
function FadeScroll({ bg, children }: { bg: string; children: ReactNode }) {
  const [h, setH] = useState(0);
  const [ch, setCh] = useState(0);
  const [y, setY] = useState(0);
  const more = ch > h + 12 && y + h < ch - 12;
  return (
    <View style={styles.resultMiddle}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.resultScroll}
        showsVerticalScrollIndicator={false}
        onLayout={(e) => setH(e.nativeEvent.layout.height)}
        onContentSizeChange={(_w, c) => setCh(c)}
        onScroll={(e) => setY(e.nativeEvent.contentOffset.y)}
        scrollEventThrottle={32}
      >
        {children}
      </ScrollView>
      {more ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 40 }}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="resFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={bg} stopOpacity="0" />
                <Stop offset="1" stopColor={bg} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#resFade)" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

// 1.6.0b: %15 küçük; altta tepki kutusuna yer kalsın (iPhone'da filtre satırıyla kesiliyordu)
const BIG = 64; // 1.6.0b: 84 → 64; iPhone'da altındaki tepki kutusu ve sorular görünür kalsın
const BIG_H = 78;

function charWidth(ch: string) {
  if (ch >= '0' && ch <= '9') return BIG * 0.72;
  if (ch === ',' || ch === '.') return BIG * 0.32;
  if (ch === '%') return BIG * 0.98;
  return BIG * 0.8;
}

function CountUp({ value, color, lang }: { value: number; color: string; lang: Lang }) {
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setShown(v));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    anim.stopAnimation();
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: value,
      duration: 800,
      easing: EASE,
      useNativeDriver: false,
    }).start();
  }, [value]);

  const finalText = formatPct(value, lang);
  const totalWidth = finalText.split('').reduce((sum, ch) => sum + charWidth(ch), 0);
  const text = formatPct(shown, lang);

  return (
    <View style={{ width: totalWidth, height: BIG_H, flexDirection: 'row', overflow: 'visible' }}>
      {text.split('').map((ch, i) => (
        <Text
          key={i}
          allowFontScaling={false}
          // Android: tek karakterlik kutuda "…" ile kesilmesin diye satır sınırı ve yazı tipi boşluğu yok
          style={{
            includeFontPadding: false,
            width: charWidth(ch),
            height: BIG_H,
            textAlign: 'center',
            fontFamily: F.bold,
            fontSize: BIG,
            lineHeight: BIG_H,
            color,
          }}
        >
          {ch}
        </Text>
      ))}
    </View>
  );
}

function CountUpInt({
  value,
  color,
  fontSize = 40,
  lang,
}: {
  value: number;
  color: string;
  fontSize?: number;
  lang: Lang;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    anim.stopAnimation();
    anim.setValue(0);
    Animated.timing(anim, { toValue: value, duration: 900, easing: EASE, useNativeDriver: false }).start();
  }, [value]);
  return (
    <Text style={{ fontFamily: F.bold, fontSize, color }}>{formatCount(shown, lang)}</Text>
  );
}

type PickOption = { value: string; label: string };

function OptionPicker({
  title,
  options,
  onPick,
}: {
  title: string;
  options: PickOption[];
  onPick: (v: string) => void;
}) {
  return (
    <View style={styles.pickerOuter}>
      <Text style={styles.pickerTitle}>{title}</Text>
      <ScrollView>
        {options.map((o) => (
          <Pressable
            key={o.value}
            style={styles.row}
            onPress={() => {
              tap(true);
              onPick(o.value);
            }}
          >
            <Text style={styles.rowText}>{o.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

// Arama kutulu seçici (şehir ve ülke için)
function SearchPicker({
  title,
  placeholder,
  options,
  locale,
  onPick,
}: {
  title: string;
  placeholder: string;
  options: PickOption[];
  locale: string;
  onPick: (v: string) => void;
}) {
  const [q, setQ] = useState('');
  const query = q.toLocaleLowerCase(locale);
  const list = options.filter((o) => o.label.toLocaleLowerCase(locale).includes(query));
  return (
    <View style={styles.pickerOuter}>
      <Text style={styles.pickerTitle}>{title}</Text>
      <TextInput style={styles.input} placeholder={placeholder} value={q} onChangeText={setQ} />
      <ScrollView keyboardShouldPersistTaps="handled">
        {list.map((o) => (
          <Pressable
            key={o.value}
            style={styles.row}
            onPress={() => {
              tap(true);
              onPick(o.value);
            }}
          >
            <Text style={styles.rowText}>{o.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function ConsentCard({
  fg,
  tx,
  privacyUrl,
  onAccept,
  onDecline,
}: {
  fg: string;
  tx: Strings;
  privacyUrl: string;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <View style={styles.consentOuter}>
      <View style={styles.consentCard}>
        <Text style={styles.pickerTitle}>{tx.consentTitle}</Text>
        <Text style={styles.consentText}>{tx.consentP1}</Text>
        <Text style={styles.consentText}>{tx.consentP2}</Text>
        <Pressable onPress={() => Linking.openURL(privacyUrl)}>
          <Text style={[styles.privacyLink, { color: fg }]}>{tx.readPrivacy}</Text>
        </Pressable>
        <Pressable style={[styles.primaryBtn, { backgroundColor: fg }]} onPress={onAccept}>
          <Text style={styles.primaryBtnText}>{tx.accept}</Text>
        </Pressable>
        <Pressable style={styles.ghostBtn} onPress={onDecline}>
          <Text style={styles.ghostBtnText}>{tx.notNow}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Karşılaştırma filtreleri: başlık + simgeli seçenekler + eksik bilgide "+" işareti.
// hint=true olduğunda "Ülke" seçeneği birkaç kez hafifçe nabız atar (ilk sonuçta bir kez).
function FilterSegment({
  filters,
  active,
  fg,
  bg,
  profile,
  consent,
  lang,
  hint,
  onChoose,
}: {
  filters: ReadonlyArray<{ id: FilterId; label: string }>;
  active: FilterId;
  fg: string;
  bg: string;
  profile: Profile;
  consent: boolean;
  lang: Lang;
  hint: boolean;
  onChoose: (id: FilterId) => void;
}) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!hint) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 520, easing: EASE, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 520, easing: EASE, useNativeDriver: true }),
        Animated.delay(250),
      ]),
      { iterations: 3 }
    );
    anim.start();
    return () => anim.stop();
  }, [hint]);

  // Tek seçenek ("Herkes") kaldıysa satır hiç gösterilmez; soru sormanın anlamı yok ve oran kartına yer açılır
  if (filters.length < 2) return null;
  const title = lang === 'tr' ? 'Kimlerle karşılaştıralım?' : 'Compare with…';
  const labels: Record<FilterId, string> =
    lang === 'tr'
      ? { world: 'Herkes', country: 'Ülke', city: 'Şehir', age: 'Yaş', gender: 'Cinsiyet', campus: 'Kampüs' }
      : { world: 'Everyone', country: 'Country', city: 'City', age: 'Age', gender: 'Gender', campus: 'Campus' };

  return (
    <View>
      <Text style={styles.segmentTitle}>{title}</Text>
      <View style={styles.segment}>
        {filters.map((f) => {
          const isActive = active === f.id;
          const Icon = FILTER_ICONS[f.id];
          const missing = f.id !== 'world' && !(consent && profile[f.id as keyof Profile]);
          const isHint = hint && f.id === 'country' && !isActive;
          const scale = isHint ? pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) : 1;
          return (
            <Animated.View key={f.id} style={[styles.segmentCell, { transform: [{ scale }] }]}>
              {isHint ? (
                <Animated.View
                  pointerEvents="none"
                  style={[styles.segmentHalo, { backgroundColor: bg, opacity: pulse }]}
                />
              ) : null}
              <Pressable
                style={[styles.segmentBtn, isActive && { backgroundColor: fg }]}
                onPress={() => onChoose(f.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
              >
                <View>
                  <Icon size={19} color={isActive ? '#ffffff' : SOFT} weight={isActive ? 'fill' : 'regular'} />
                  {missing ? (
                    <View
                      style={[
                        styles.segmentPlus,
                        { backgroundColor: isActive ? '#ffffff' : fg },
                      ]}
                    >
                      <Text style={[styles.segmentPlusText, { color: isActive ? fg : '#ffffff' }]}>+</Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[styles.segmentText, isActive && styles.segmentTextActive]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {labels[f.id]}
                </Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

// Instagram hikâyesi kartı — Stil 1 (gece): lacivert zemin + aktivite renginde ışıma.
// 360x640 çizilir, 1080x1920 kaydedilir (3x). Svg boyutları bilerek sayı olarak verildi:
// ekran dışında çizilen görünümde "100%" yanlış hesaplanıp gradyanı küçültüyordu.
const STORY_W = 360;
const STORY_H = 640;
const STORY_BG = '#0E2850';
const STORY_ACCENT = '#F4B88A'; // 1.5.6: paylaşım kartında sarı yerine şeftali

// Kaydedilen (ekran dışı) kart
function StoryCard({ innerRef, story, code }: { innerRef: React.RefObject<View | null>; story: Story; code?: string | null }) {
  return (
    <View style={styles.shareCardWrap} pointerEvents="none">
      <StoryCardBody innerRef={innerRef} story={story} glowId="storyGlow" code={code} />
    </View>
  );
}

// Kartın kendisi: hem kaydedilen görselde hem paylaşım önizlemesinde kullanılır
function StoryCardBody({
  innerRef,
  story,
  glowId,
  code,
}: {
  innerRef?: React.RefObject<View | null>;
  story: Story;
  glowId: string;
  code?: string | null; // 166o: davet kodu kutusu (görünen adı olan kişide)
}) {
  const glow = story.colors[1];
  const noData = story.tier === 'none';
  return (
      <View ref={innerRef} collapsable={false} style={styles.story}>
        <Svg
          width={STORY_W}
          height={STORY_H}
          viewBox={`0 0 ${STORY_W} ${STORY_H}`}
          style={styles.storyBgSvg}
        >
          <Defs>
            <RadialGradient
              id={glowId}
              cx={STORY_W / 2}
              cy={280}
              rx={200}
              ry={215}
              fx={STORY_W / 2}
              fy={280}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={glow} stopOpacity={0.6} />
              <Stop offset="0.6" stopColor={glow} stopOpacity={0.45} />
              <Stop offset="1" stopColor={glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={STORY_W} height={STORY_H} fill={STORY_BG} />
          <Rect x={0} y={0} width={STORY_W} height={STORY_H} fill={`url(#${glowId})`} />
        </Svg>

        <View style={styles.storyTop}>
          <Text style={styles.storyWhen}>{story.when}</Text>
          <View style={styles.storyBadge}>
            <Text style={styles.storyBadgeText}>{story.badge}</Text>
          </View>
        </View>

        <Text style={styles.storyEmoji}>{story.emoji}</Text>

        <Text style={styles.storyQuestion}>{story.question}</Text>
        <Text style={[styles.storyAnswer, noData && styles.storyAnswerNoData]}>
          {story.answer[0]}
          {story.answer[1] ? (
            <Text style={noData ? null : styles.storyHighlight}>{story.answer[1]}</Text>
          ) : null}
          {story.answer[2]}
        </Text>
        {story.slogan ? <Text style={styles.storySlogan}>{story.slogan}</Text> : null}

        <Text style={styles.storyCta}>
          {story.ctaTeam[0]}
          <Text style={styles.storyCtaBold}>{story.ctaTeam[1]}</Text>
          {story.ctaTeam[2]}
        </Text>
        <Text style={styles.storyHandle}>→ {INSTA_HANDLE}</Text>

        <View style={styles.storyBrand}>
          <MiniLogoMark size={15} />
          <Text style={styles.storyBrandText}>Şu An</Text>
        </View>
        {code ? (
          <View style={styles.storyCode}>
            <Text style={styles.storyCodeLabel}>{story.codeLabel}</Text>
            <Text style={styles.storyCodeText}>{code}</Text>
          </View>
        ) : null}
      </View>
  );
}

// Paylaşmadan önce kartın önizlemesini gösteren alt panel
const PREVIEW_W = 176; // 1.5.7: ikinci düğmeye yer açmak için biraz küçüldü
const PREVIEW_SCALE = PREVIEW_W / STORY_W;

function SharePreviewSheet({
  visible,
  story,
  fg,
  bg,
  lang,
  hint,
  bonus,
  code,
  cancelLabel,
  onShare,
  onMessage,
  onStatus,
  onClose,
  onDismiss,
}: {
  visible: boolean;
  story: Story;
  fg: string;
  bg: string;
  lang: Lang;
  hint: string;
  bonus: boolean; // ilk paylaşım puanı henüz alınmadı
  code?: string | null;
  cancelLabel: string;
  onShare: () => void;
  onMessage: () => void;
  onStatus?: () => void; // 1.6.9d: WhatsApp Durumu
  onClose: () => void;
  onDismiss?: () => void;
}) {
  const T = lang === 'tr';
  const title = bonus
    ? T
      ? `Paylaş, +${SHARE_POINTS} puan kazan`
      : `Share and get +${SHARE_POINTS} points`
    : T
      ? 'Paylaşmaya hazır'
      : 'Ready to share';
  const messageLabel = T ? 'Arkadaşına gönder' : 'Send to a friend';
  const shareLabel = T ? 'Hikâyende paylaş' : 'Share to your story';
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={onDismiss}
      statusBarTranslucent
    >
      <View style={styles.sheetBackdrop}>
        <Pressable style={ABS_FILL} onPress={onClose} accessibilityLabel={cancelLabel} />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>{title}</Text>
          <View style={styles.previewFrame}>
            <View style={styles.previewInner} pointerEvents="none">
              <StoryCardBody story={story} glowId="storyGlowPreview" code={code} />
            </View>
          </View>
          <View style={styles.sheetHint}>
            <Ionicons name="link-outline" size={18} color={fg} />
            <Text style={styles.sheetHintText}>{hint}</Text>
          </View>
          {onStatus ? (
            <Pressable style={[styles.primaryAction, { backgroundColor: '#25D366' }]} onPress={onStatus} accessibilityRole="button">
              <Ionicons name="logo-whatsapp" size={19} color="#ffffff" />
              <Text style={styles.primaryActionText}>{T ? 'WhatsApp Durumuna koy' : 'Post to WhatsApp Status'}</Text>
            </Pressable>
          ) : null}
          <Pressable style={[styles.primaryAction, onStatus ? styles.secondAction : null, { backgroundColor: onStatus ? '#F0F1F4' : fg }]} onPress={onMessage} accessibilityRole="button">
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={onStatus ? INK : '#ffffff'} />
            <Text style={[styles.primaryActionText, onStatus ? { color: INK } : null]}>{messageLabel}</Text>
          </Pressable>
          <Pressable style={[styles.primaryAction, styles.secondAction]} onPress={onShare} accessibilityRole="button">
            <Ionicons name="share-social-outline" size={18} color={INK} />
            <Text style={[styles.primaryActionText, { color: INK }]}>{shareLabel}</Text>
          </Pressable>
          <Pressable style={styles.sheetCancel} onPress={onClose}>
            <Text style={styles.sheetCancelText}>{cancelLabel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function BackgroundDecor() {
  return (
    <View style={styles.bgDecor} pointerEvents="none">
      <View style={[styles.blob, { top: -70, left: -50, width: 220, height: 220, backgroundColor: BRAND, opacity: 0.06 }]} />
      <View style={[styles.blob, { top: 160, right: -70, width: 190, height: 190, backgroundColor: PALETTE.amber.fg, opacity: 0.05 }]} />
      <View style={[styles.blob, { bottom: 60, left: -60, width: 210, height: 210, backgroundColor: PALETTE.teal.fg, opacity: 0.05 }]} />
      <View style={[styles.blob, { bottom: -80, right: -40, width: 180, height: 180, backgroundColor: PALETTE.rose.fg, opacity: 0.045 }]} />
    </View>
  );
}

function DashboardScreen({
  totalCount,
  rows,
  loading,
  onBack,
  tx,
  lang,
}: {
  totalCount: number;
  rows: DashboardRow[] | null;
  loading: boolean;
  onBack: () => void;
  tx: Strings;
  lang: Lang;
}) {
  const total = rows ? rows.reduce((s, r) => s + r.cnt, 0) : 0;
  return (
    <SafeAreaView style={styles.dashSafe}>
      <StatusBar style="light" />
      <FadeIn style={styles.dashContainer}>
        <View style={styles.dashHeaderRow}>
          <Pressable onPress={onBack} style={styles.dashBackBtn}>
            <Ionicons name="arrow-back" size={20} color="#ffffff" />
          </Pressable>
          <Text style={styles.dashHeaderTitle}>{tx.dashTitle}</Text>
          <View style={{ width: 36 }} />
        </View>

        <View style={styles.dashHeroCard}>
          <Text style={styles.dashHeroLabel}>{tx.dashActive}</Text>
          <CountUpInt value={totalCount} color="#ffffff" fontSize={52} lang={lang} />
          <Text style={styles.dashHeroSub}>{tx.dashSub}</Text>
        </View>

        <Text style={styles.dashSectionTitle}>{tx.dashSection}</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#ffffff" style={{ marginTop: SP.xxl }} />
        ) : (
          <ScrollView contentContainerStyle={{ paddingBottom: SP.xxl }}>
            {(rows ?? []).map((r) => {
              const a = ACTIVITIES_BY_ID[r.activity];
              if (!a) return null;
              const pct = total > 0 ? (r.cnt / total) * 100 : 0;
              return (
                <View key={r.activity} style={styles.dashRow}>
                  <ActivityIcon activity={a} size={38} iconSize={20} bg="#ffffff" />
                  <View style={{ flex: 1, marginLeft: SP.md }}>
                    <Text style={styles.dashRowName}>{activityName(a.id, lang)}</Text>
                    <View style={styles.dashBarTrack}>
                      <View style={[styles.dashBarFill, { width: `${Math.max(4, pct)}%`, backgroundColor: a.fg }]} />
                    </View>
                  </View>
                  <Text style={styles.dashRowCount}>{formatCount(r.cnt, lang)}</Text>
                </View>
              );
            })}
            {(!rows || rows.length === 0) && !loading ? (
              <Text style={styles.dashEmptyText}>{tx.dashEmpty}</Text>
            ) : null}
          </ScrollView>
        )}
      </FadeIn>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// 1.5.2: "Şu an diğerleri ne yapıyor?" — sonuç kartındaki haptan açılan panel.
// Kendiliğinden açılmaz; sadece dokununca. Az kişi varken (eşiğin altı) hap hiç görünmez.
// Eşik sunucudan gelir (get_app_flags → others_min); sunucuya ulaşılamazsa OTHERS_MIN.
// Aktivite seçtiyse aktiviteler arasında, ruh hali seçtiyse ruh halleri arasında yüzde gösterilir
// (sonuç kartındaki "Herkes" oranıyla aynı hesap).
// ---------------------------------------------------------------------------
const OTHERS_MIN = 11;
const OTHERS_TOP = 5;

type OthersItem = { id: string; pct: number; me: boolean };
type OthersData = { total: number; items: OthersItem[]; rest: number; topIds: string[]; mood: boolean };

function computeOthers(
  rows: DashboardRow[] | null,
  selectedId: string,
  mood: boolean,
  minTotal: number = OTHERS_MIN
): OthersData | null {
  if (!rows) return null;
  const known = rows.filter((r) => ACTIVITIES_BY_ID[r.activity] && r.cnt > 0);
  // Ruh hali oranı herkese göre, aktivite oranı aktivite seçenlere göre (get_ratio ile aynı)
  const pool = mood ? known.filter((r) => ACTIVITIES_BY_ID[r.activity].mood) : known.filter((r) => !ACTIVITIES_BY_ID[r.activity].mood);
  let total = mood ? known.reduce((s, r) => s + r.cnt, 0) : pool.reduce((s, r) => s + r.cnt, 0);
  const list = pool.map((r) => ({ id: r.activity, cnt: r.cnt }));
  // Kendisi özet tabloda henüz yoksa say
  if (!list.some((r) => r.id === selectedId)) {
    list.push({ id: selectedId, cnt: 1 });
    total += 1;
  }
  if (total < minTotal) return null;
  list.sort((a, b) => b.cnt - a.cnt);
  const top = list.slice(0, OTHERS_TOP);
  const mine = list.find((r) => r.id === selectedId);
  if (mine && !top.includes(mine)) top.push(mine);
  const items = top.map((r) => ({ id: r.id, pct: (r.cnt / total) * 100, me: r.id === selectedId }));
  const shown = top.reduce((s, r) => s + r.cnt, 0);
  // "Diğer": aktivitelerde listede olmayanlar; ruh hallerinde sadece diğer ruh halleri
  const poolTotal = mood ? list.reduce((s, r) => s + r.cnt, 0) : total;
  const rest = Math.max(0, ((poolTotal - shown) / total) * 100);
  const topIds = list.filter((r) => r.id !== selectedId).slice(0, 3).map((r) => r.id);
  return { total, items, rest, topIds, mood };
}

function roundPct(p: number, lang: Lang) {
  const v = p < 1 ? '<1' : String(Math.round(p));
  return lang === 'tr' ? '%' + v : v + '%';
}

// Sonuç kartının altındaki hap: "📱📺📚 Diğerleri ne yapıyor? ›"
function OthersPill({ data, fg, bg, lang, onPress }: { data: OthersData; fg: string; bg: string; lang: Lang; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [os.pill, { backgroundColor: bg }, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={data.mood ? (lang === 'tr' ? 'Diğerleri nasıl?' : 'How are others?') : lang === 'tr' ? 'Diğerleri ne yapıyor?' : 'What are others doing?'}
    >
      <View style={os.pillIcons}>
        {data.topIds.map((id, i) => {
          const a = ACTIVITIES_BY_ID[id];
          if (!a) return null;
          return (
            <View key={id} style={[os.pillIcon, { marginLeft: i === 0 ? 0 : -8, zIndex: 3 - i }]}>
              <ActivityIcon activity={a} size={24} iconSize={14} />
            </View>
          );
        })}
      </View>
      <Text style={[os.pillText, { color: fg }]} numberOfLines={1}>
        {data.mood ? (lang === 'tr' ? 'Diğerleri nasıl?' : 'How are others?') : lang === 'tr' ? 'Diğerleri ne yapıyor?' : 'What are others doing?'}
      </Text>
      <Ionicons name="chevron-forward" size={15} color={fg} />
    </Pressable>
  );
}

function OthersSheet({
  visible,
  data,
  lang,
  onClose,
}: {
  visible: boolean;
  data: OthersData | null;
  lang: Lang;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const max = data ? Math.max(...data.items.map((i) => i.pct), 1) : 1;
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={os.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={lang === 'tr' ? 'Kapat' : 'Close'} />
        <View style={[os.sheet, { paddingBottom: insets.bottom + SP.lg }]}>
          <View style={os.grab} />
          <Text style={os.title}>
            {data?.mood
              ? lang === 'tr'
                ? 'Şu an diğerleri nasıl?'
                : 'How is everyone right now?'
              : lang === 'tr'
                ? 'Şu an diğerleri ne yapıyor?'
                : 'What is everyone doing right now?'}
          </Text>
          <View style={os.subRow}>
            <View style={os.liveDot} />
            <Text style={os.sub}>{lang === 'tr' ? 'Şu an uygulamadakiler · Herkes' : 'People in the app right now · Everyone'}</Text>
          </View>
          {data ? (
            <View style={os.list}>
              {data.items.map((it) => {
                const a = ACTIVITIES_BY_ID[it.id];
                if (!a) return null;
                return (
                  <View key={it.id} style={[os.row, it.me && os.rowMe]}>
                    <ActivityIcon activity={a} size={34} iconSize={19} />
                    <View style={{ flex: 1 }}>
                      <View style={os.nameRow}>
                        <View style={os.nameWrap}>
                          <Text style={[os.name, it.me && { color: BRAND, fontFamily: F.bold }]} numberOfLines={1}>
                            {activityName(it.id, lang)}
                          </Text>
                          {it.me ? (
                            <View style={os.meTag}>
                              <Text style={os.meTagText}>{lang === 'tr' ? 'SEN' : 'YOU'}</Text>
                            </View>
                          ) : null}
                        </View>
                        <Text style={[os.pct, it.me && { color: BRAND }]}>{roundPct(it.pct, lang)}</Text>
                      </View>
                      <View style={os.track}>
                        <View
                          style={[
                            os.fill,
                            { width: `${Math.max(3, (it.pct / max) * 100)}%`, backgroundColor: it.me ? BRAND : '#C7CCF6' },
                          ]}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
              {data.rest >= 1 ? (
                <View style={os.row}>
                  <View style={os.restIcon}>
                    <Ionicons name="ellipsis-horizontal" size={18} color={SOFT} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={os.nameRow}>
                      <Text style={os.name}>{lang === 'tr' ? 'Diğer' : 'Other'}</Text>
                      <Text style={os.pct}>{roundPct(data.rest, lang)}</Text>
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          ) : (
            <ActivityIndicator color={BRAND} style={{ marginVertical: SP.xxl }} />
          )}
          <Pressable style={({ pressed }) => [os.closeBtn, pressed && { opacity: 0.85 }]} onPress={onClose} accessibilityRole="button">
            <Text style={os.closeText}>{lang === 'tr' ? 'Kapat' : 'Close'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const os = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm,
    marginTop: SP.lg,
    borderRadius: 999,
    paddingVertical: 5,
    paddingLeft: 6,
    paddingRight: SP.md,
    maxWidth: '100%',
  },
  pillIcons: { flexDirection: 'row' },
  pillIcon: { borderRadius: 9, borderWidth: 2, borderColor: '#ffffff', overflow: 'hidden' },
  pillText: { fontFamily: F.bold, fontSize: FS.sm + 0.5, flexShrink: 1 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: SP.md, paddingVertical: 4 },
  linkText: { fontFamily: F.bold, fontSize: FS.sm + 0.5 },
  backdrop: { flex: 1, backgroundColor: 'rgba(10,14,30,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: SP.xl,
    paddingTop: SP.sm + 2,
  },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#DADCE3', marginBottom: SP.md + 2 },
  title: { fontFamily: F.bold, fontSize: FS.xl, color: INK },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  sub: { fontFamily: F.regular, fontSize: FS.sm, color: FAINT },
  list: { marginTop: SP.lg, gap: SP.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.md, paddingVertical: 5, paddingHorizontal: SP.sm, borderRadius: 14 },
  rowMe: { backgroundColor: '#EEEDFB' },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  nameWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  name: { fontFamily: F.medium, fontSize: FS.base, color: INK, flexShrink: 1 },
  pct: { fontFamily: F.bold, fontSize: FS.base, color: INK },
  meTag: { backgroundColor: BRAND, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  meTagText: { fontFamily: F.bold, fontSize: 10.5, color: '#ffffff', letterSpacing: 0.4 },
  track: { height: 7, borderRadius: 4, backgroundColor: '#EEF0F4', marginTop: 5, overflow: 'hidden' },
  fill: { height: 7, borderRadius: 4 },
  restIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#F1F2F5', alignItems: 'center', justifyContent: 'center' },
  closeBtn: { marginTop: SP.xl, height: 52, borderRadius: 16, backgroundColor: '#E9EAEE', alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: F.bold, fontSize: 16, color: INK },
});

// ---------------------------------------------------------------------------
// Tahmin adımı: sonuç açılmadan önce tek dokunuşla hızlı bir tahmin
// ---------------------------------------------------------------------------
type GuessBucket = { min: number; max: number; tr: string; en: string; trSub: string; enSub: string };
const GUESS_BUCKETS: GuessBucket[] = [
  { min: 0, max: 1, tr: "%1'den az", en: 'Under 1%', trSub: 'Çok az kişi', enSub: 'Hardly anyone' },
  { min: 1, max: 5, tr: '%1 – 5', en: '1 – 5%', trSub: 'Birkaç kişi', enSub: 'A few' },
  { min: 5, max: 15, tr: '%5 – 15', en: '5 – 15%', trSub: 'Epey kişi', enSub: 'Quite a lot' },
  { min: 15, max: 101, tr: "%15'ten fazla", en: 'Over 15%', trSub: 'Çok kalabalık', enSub: 'Crowded' },
];

function bucketLabel(i: number, lang: Lang) {
  const b = GUESS_BUCKETS[i];
  return lang === 'tr' ? b.tr : b.en;
}

function guessOutcome(i: number, pct: number): 'hit' | 'tooHigh' | 'tooLow' {
  const b = GUESS_BUCKETS[i];
  if (pct >= b.min && pct < b.max) return 'hit';
  return pct < b.min ? 'tooHigh' : 'tooLow';
}

function bucketOf(pct: number) {
  const i = GUESS_BUCKETS.findIndex((b) => pct >= b.min && pct < b.max);
  return i === -1 ? GUESS_BUCKETS.length - 1 : i;
}

// Tahmin sonucuna göre eğlenceli mesajlar. "far" = iki ya da daha fazla aralık sapma.
const VERDICTS: Record<'hit' | 'highNear' | 'highFar' | 'lowNear' | 'lowFar', { tr: string[]; en: string[] }> = {
  hit: {
    tr: [
      'Bildin! Dünyayı avucunun içi gibi tanıyorsun.',
      'Tam isabet! Sezgilerin bayağı kuvvetli.',
      'Tebrikler, insanları iyi okuyorsun.',
    ],
    en: [
      'Nailed it! You know the world like the back of your hand.',
      'Bullseye! Your instincts are sharp.',
      'Well done, you read people well.',
    ],
  },
  highNear: {
    tr: ['Az kalsın! Sandığından biraz daha azsınız.', 'Yakındı, ama biraz iyimser davrandın.'],
    en: ["So close! You're a little rarer than you think.", 'Close, but a bit optimistic.'],
  },
  highFar: {
    tr: [
      'Herkes bunu yapıyor sandın ama sen nadir olanlardansın!',
      'Vay, sandığından çok daha özelsin.',
      'Dünya kalabalık ama bu konuda neredeyse yalnızsın.',
    ],
    en: [
      "You thought everyone was doing it, but you're one of the rare ones!",
      "Wow, you're way more unique than you thought.",
      "The world is crowded, but you're almost alone on this one.",
    ],
  },
  lowNear: {
    tr: ['Az kalsın! Sandığından biraz daha kalabalıksınız.', 'Yakındı, seninle aynı durumda biraz daha fazla kişi var.'],
    en: ['So close! There are a few more of you than you think.', 'Close! A few more people are with you.'],
  },
  lowFar: {
    tr: [
      'Sürpriz! Sandığından çok daha kalabalıksınız.',
      'Yalnız değilsin, hem de hiç!',
      'Kendini tek sanıyordun, ama yalnız değilsin.',
    ],
    en: [
      'Surprise! There are way more of you than you think.',
      "You're not alone. Not even close!",
      'You thought you were the only one, but the world is right there with you.',
    ],
  },
};

function guessVerdict(i: number, pct: number, lang: Lang, seed: number) {
  const actual = bucketOf(pct);
  const gap = Math.abs(i - actual);
  const key =
    gap === 0 ? 'hit' : i > actual ? (gap >= 2 ? 'highFar' : 'highNear') : gap >= 2 ? 'lowFar' : 'lowNear';
  const list = VERDICTS[key][lang === 'tr' ? 'tr' : 'en'];
  return list[seed % list.length];
}

function GuessScreen({
  activity,
  lang,
  onSubmit,
  onSkip,
  onBack,
}: {
  activity: Activity;
  lang: Lang;
  onSubmit: (bucket: number) => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  const { bg, fg } = activity;
  const tr = lang === 'tr';
  const [picked, setPicked] = useState<number | null>(null);

  function pick(i: number) {
    if (picked !== null) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setPicked(i);
    // Seçimin görünmesi için kısa bir an bekle, sonra sonuca geç
    setTimeout(() => onSubmit(i), 260);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
      <StatusBar style="dark" />
      <FadeIn style={gs.container}>
        <View style={styles.topRow}>
          <Pressable
            style={styles.backBtn}
            accessibilityLabel={tr ? 'Geri' : 'Back'}
            onPress={() => {
              tap();
              onBack();
            }}
          >
            <Ionicons name="arrow-back" size={20} color={INK} />
          </Pressable>
          <View style={styles.chip}>
            <ActivityIcon activity={activity} size={30} iconSize={18} />
            <Text style={styles.chipText} numberOfLines={1}>
              {activityName(activity.id, lang)}
            </Text>
          </View>
        </View>

        <View style={gs.middle}>
          <Text style={gs.question}>
            {activity.mood
              ? tr
                ? 'Sence şu an kaç kişi seninle aynı durumda?'
                : 'How many people feel the same as you right now?'
              : tr
                ? 'Sence şu an kaç kişi seninle aynı şeyi yapıyor?'
                : 'How many people are doing the same right now?'}
          </Text>
          <View style={[gs.kickerPill, { backgroundColor: '#ffffff' }]}>
            <Ionicons name="help-circle" size={18} color={fg} />
            <Text style={[gs.kicker, { color: fg }]}>
              {tr ? 'Sonuçları görmeden önce tahmin etmek ister misin?' : 'Want to guess before seeing the results?'}
            </Text>
          </View>

          <View style={gs.grid}>
            {GUESS_BUCKETS.map((b, i) => {
              const active = picked === i;
              return (
                <PressableScale
                  key={i}
                  wrapStyle={gs.optionWrap}
                  style={[gs.option, active && { backgroundColor: fg }]}
                  onPress={() => pick(i)}
                >
                  <Text style={[gs.optionTitle, { color: active ? '#ffffff' : fg }]}>{tr ? b.tr : b.en}</Text>
                  <Text style={[gs.optionSub, { color: active ? '#ffffff' : fg }]}>{tr ? b.trSub : b.enSub}</Text>
                </PressableScale>
              );
            })}
          </View>

          <Pressable
            style={gs.skip}
            onPress={() => {
              tap(true);
              onSkip();
            }}
          >
            <Text style={gs.skipText}>{tr ? 'Tahmin etmeden sonucu gör' : 'Skip and see the result'}</Text>
          </Pressable>
        </View>
      </FadeIn>
    </SafeAreaView>
  );
}

// Sonuç kartında tahmin ile gerçeğin karşılaştırması (sayaç bittikten sonra belirir)
function GuessCompare({ guess, pct, fg, bg, lang }: { guess: number; pct: number; fg: string; bg: string; lang: Lang }) {
  const tr = lang === 'tr';
  const appear = useRef(new Animated.Value(0)).current;
  const outcome = guessOutcome(guess, pct);
  const seed = useRef(Math.floor(Math.random() * 1000)).current;

  useEffect(() => {
    const t = setTimeout(() => {
      Animated.timing(appear, { toValue: 1, duration: 420, easing: EASE, useNativeDriver: true }).start();
      if (outcome === 'hit') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }, 850);
    return () => clearTimeout(t);
  }, [guess, pct]);

  return (
    <Animated.View
      style={[
        gs.compare,
        { backgroundColor: bg },
        {
          opacity: appear,
          transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        },
      ]}
    >
      <View style={[gs.compareIcon, { backgroundColor: outcome === 'hit' ? fg : '#ffffff' }]}>
        <Ionicons
          name={outcome === 'hit' ? 'checkmark' : outcome === 'tooHigh' ? 'arrow-down' : 'arrow-up'}
          size={18}
          color={outcome === 'hit' ? '#ffffff' : fg}
        />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={gs.verdict}>{guessVerdict(guess, pct, lang, seed)}</Text>
        <Text style={gs.compareSub}>
          {tr ? 'Tahminin: ' : 'Your guess: '}
          {bucketLabel(guess, lang)}
        </Text>
      </View>
    </Animated.View>
  );
}

const gs = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: SP.xl, paddingTop: SP.md, paddingBottom: SP.lg },
  middle: { flex: 1, justifyContent: 'center' },
  kickerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: SP.sm,
    paddingHorizontal: SP.md + 2,
    paddingVertical: SP.sm,
    borderRadius: 18,
    marginBottom: SP.xxl,
  },
  kicker: { flexShrink: 1, fontFamily: F.bold, fontSize: FS.md, lineHeight: 20 },
  question: { fontFamily: F.bold, fontSize: 24, lineHeight: 31, color: INK, marginBottom: SP.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm + 2 },
  optionWrap: { width: '47%', flexGrow: 1 },
  option: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    paddingVertical: SP.xl,
    paddingHorizontal: SP.lg,
    minHeight: 92,
    justifyContent: 'center',
    ...SOFT_SHADOW,
  },
  optionTitle: { fontFamily: F.bold, fontSize: FS.lg, color: INK },
  optionSub: { fontFamily: F.regular, fontSize: FS.sm, marginTop: 2, opacity: 0.8 },
  skip: { alignSelf: 'center', paddingVertical: SP.md, paddingHorizontal: SP.lg, marginTop: SP.lg },
  skipText: { fontFamily: F.medium, fontSize: FS.base, color: SOFT, textDecorationLine: 'underline' },
  compare: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.md,
    borderRadius: 18,
    paddingVertical: SP.md,
    paddingHorizontal: SP.lg,
    marginTop: SP.lg,
  },
  compareIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  verdict: { fontFamily: F.bold, fontSize: FS.base, color: INK, lineHeight: 19 },
  compareSub: { fontFamily: F.regular, fontSize: FS.sm, color: SOFT, marginTop: 2 },
});

const hs = StyleSheet.create({
  seenCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.md,
    marginTop: SP.lg,
    backgroundColor: '#ffffff',
    borderRadius: SP.lg + 2,
    paddingVertical: SP.md,
    paddingHorizontal: SP.md,
    ...SOFT_SHADOW,
  },
  seenTitle: { fontFamily: F.bold, fontSize: FS.md, color: INK },
  seenText: { fontFamily: F.medium, fontSize: FS.sm, color: '#4A4F66', marginTop: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm, marginTop: SP.md },
  topNowRow: { flexDirection: 'row', alignItems: 'center', gap: SP.xs + 2, marginTop: SP.md },
  heroTitleSmall: { fontSize: 24, lineHeight: 30, marginTop: SP.xs },
  changeBtn: { backgroundColor: '#FFE3CF', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  changeText: { fontFamily: F.bold, fontSize: 12.5, color: LOGO_NAVY },
  // 164c
  topCardPlain: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#E6E8EF' },
  topNowText: { flexShrink: 1, fontFamily: F.regular, fontSize: FS.sm, color: '#AFC0E8' },
  topNowStrong: { fontFamily: F.bold, color: '#ffffff' },
  notifyRow: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, marginTop: SP.xs },
  notifyText: { fontFamily: F.medium, fontSize: FS.sm, color: INK },
  notifySub: { fontFamily: F.regular, fontSize: FS.xs, color: SOFT, marginTop: 1 },
  streakPending: { backgroundColor: 'rgba(255,255,255,0.08)' },
  lockCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm + 2,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: SP.sm + 2,
    paddingHorizontal: SP.md,
    ...SOFT_SHADOW,
  },
  lockKicker: { fontFamily: F.medium, fontSize: FS.xs, color: SOFT },
  lockTitle: { fontFamily: F.bold, fontSize: FS.base, color: INK },
  lockShare: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F2F3F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockTime: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F2F3F6',
    borderRadius: 999,
    paddingHorizontal: SP.sm + 2,
    paddingVertical: 5,
  },
  lockTimeText: { fontFamily: F.medium, fontSize: FS.xs, color: SOFT },
  noticeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,20,35,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SP.xxl,
  },
  noticeCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderRadius: 24,
    paddingTop: SP.xxl,
    paddingBottom: SP.lg,
    paddingHorizontal: SP.xl,
    alignItems: 'center',
    ...CARD_SHADOW,
  },
  noticeTitle: { fontFamily: F.bold, fontSize: FS.lg, color: INK, marginTop: SP.md },
  noticeText: {
    fontFamily: F.regular,
    fontSize: FS.base,
    color: SOFT,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: SP.xs + 2,
  },
  noticeButtons: { flexDirection: 'row', gap: SP.sm, marginTop: SP.xl, alignSelf: 'stretch' },
  noticeAsk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SP.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#F4F5F7',
  },
  noticeAskText: { fontFamily: F.bold, fontSize: FS.sm },
  noticeGhost: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: SP.sm + 2,
    alignItems: 'center',
    backgroundColor: '#F2F3F6',
  },
  noticeGhostText: { fontFamily: F.medium, fontSize: FS.sm, color: INK },
  noticePrimary: { flex: 1, borderRadius: 12, paddingVertical: SP.sm + 2, alignItems: 'center' },
  noticePrimaryText: { fontFamily: F.medium, fontSize: FS.sm, color: '#ffffff' },
});

// ---- 1.3.0 (9): Hoş geldin kartı ----
// 1.5.8: Hoş geldin kartı durumu sorar (öğrenci / çalışan / her ikisi / evde). Seçince altında
// isteğe bağlı yaş ve cinsiyet açılır; hepsi profile yazılır. Öğrenciye ardından okul seçimi açılır.
type WelcomeChoice = { segment: Segment | null; age?: string; gender?: string };
function WelcomeSheet({
  visible,
  lang,
  onDone,
}: {
  visible: boolean;
  lang: Lang;
  onDone: (choice: WelcomeChoice) => void;
}) {
  const tr = lang === 'tr';
  const [segment, setSegment] = useState<Segment | null>(null);
  const [age, setAge] = useState<string | undefined>(undefined);
  const [gender, setGender] = useState<string | undefined>(undefined);
  const skip = () => onDone({ segment: null });
  // Android'de panel gezinme çubuğunun altına uzanıyor; "Şimdilik geç" çubuğun arkasında kalmasın
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={skip} statusBarTranslucent>
      <View style={ws.backdrop}>
        <View style={[ws.sheet, { paddingBottom: SP.xl + Math.max(insets.bottom, SP.md) }]}>
          <View style={ws.handle} />
          <ScrollView showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled">
            <Text style={ws.title}>
              {tr ? 'Hoş geldin.' : 'Welcome.'} <Text style={ws.titleAccent}>{tr ? 'Seni tanıyalım.' : "Let's get to know you."}</Text>
            </Text>
            <Text style={ws.body}>
              {tr
                ? 'Tek dokunuş. Seni kendin gibilerle karşılaştırabilelim diye.'
                : 'One tap, so we can compare you with people like you.'}
            </Text>
            <View style={ws.segGrid}>
              {SEGMENTS.map((o) => {
                const on = segment === o.id;
                return (
                  <Pressable
                    key={o.id}
                    style={({ pressed }) => [ws.segBtn, on && ws.segBtnOn, pressed && { opacity: 0.85 }]}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSegment(o.id);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={ws.segEmoji}>{o.emoji}</Text>
                    <Text style={[ws.segText, on && { color: VIOLET }]}>{tr ? o.tr : o.en}</Text>
                  </Pressable>
                );
              })}
            </View>
            {segment ? (
              <View style={ws.profileBox}>
                <Text style={ws.profileKicker}>{tr ? 'İSTERSEN · YAŞ ARALIĞIN' : 'OPTIONAL · YOUR AGE RANGE'}</Text>
                <View style={ws.chipRow}>
                  {AGE_RANGES.map((a) => (
                    <Pressable
                      key={a}
                      style={[ws.chip, age === a && ws.chipOn]}
                      onPress={() => setAge(age === a ? undefined : a)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: age === a }}
                    >
                      <Text style={[ws.chipText, age === a && ws.chipTextOn]}>{a}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={[ws.profileKicker, { marginTop: SP.md }]}>{tr ? 'İSTERSEN · CİNSİYET' : 'OPTIONAL · GENDER'}</Text>
                <View style={ws.chipRow}>
                  {GENDER_VALUES.map((g) => (
                    <Pressable
                      key={g}
                      style={[ws.chip, gender === g && ws.chipOn]}
                      onPress={() => setGender(gender === g ? undefined : g)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: gender === g }}
                    >
                      <Text style={[ws.chipText, gender === g && ws.chipTextOn]}>{genderLabel(g, lang)}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            <Text style={ws.privacy}>
              {tr
                ? '🔒 Yalnızca toplamlarda, anonim olarak kullanılır. Kim olduğun görünmez; Ben sekmesinden değiştirebilirsin.'
                : '🔒 Used anonymously, in totals only. Nobody sees who you are; you can change it in the Me tab.'}
            </Text>
          </ScrollView>
          <Pressable
            style={[ws.primary, !segment && { opacity: 0.45 }]}
            onPress={() => segment && onDone({ segment, age, gender })}
            disabled={!segment}
            accessibilityRole="button"
          >
            <Text style={ws.primaryText}>{tr ? 'Başlayalım' : "Let's go"}</Text>
          </Pressable>
          <Pressable style={ws.skip} onPress={skip} hitSlop={8} accessibilityRole="button">
            <Text style={ws.skipText}>{tr ? 'Şimdilik geç' : 'Skip for now'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// 1.5.4 (26): Hoş geldin kartı kapanınca (iOS'ta iki pencere üst üste açılamaz) okul seçimi
function WelcomeSchoolPicker({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 450);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return <CampusSchoolPicker lang={(lang as string) === 'en' ? 'en' : 'tr'} onClose={onClose} />;
}

// ---- 1.3.0 (9): Paylaş ipucu (paylaş düğmesi öne çıkar, gerisi kararır) ----
type TipRect = { x: number; y: number; w: number; h: number };
function ShareTipOverlay({
  rect,
  fg,
  label,
  lang,
  variant = 'tip',
  bonus = false,
  onClose,
  onShare,
}: {
  rect: TipRect | null;
  fg: string;
  label: string;
  lang: Lang;
  variant?: 'tip' | 'support'; // 166o: support = "Şu An'ı birlikte büyütelim"
  bonus?: boolean; // ilk paylaşım puanı henüz alınmadı
  onClose: () => void;
  onShare: () => void;
}) {
  const tr = lang === 'tr';
  if (!rect) return null;
  const sup = variant === 'support';
  const pts = bonus ? SHARE_POINTS : SHARE_DAY_POINTS;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={ws.dim} onPress={onClose}>
        {/* Balon: düğmenin hemen üstünde */}
        <View style={[ws.tipArea, { height: Math.max(0, rect.y - 14) }]} pointerEvents="box-none">
          <Pressable style={ws.tip} onPress={() => {}}>
            {sup ? (
              <>
                <Text style={ws.tipTitle}>{tr ? 'Şu An\'ı birlikte büyütelim 💜' : 'Let\'s grow Şu An together 💜'}</Text>
                <Text style={ws.tipText}>
                  {tr
                    ? `Küçük bir ekibiz ve reklam yerine sana güveniyoruz. Bu anı hikâyende paylaşırsan kartında davet kodun da çıkar, gelen her arkadaş için ikinize 30 puan. Paylaşınca +${pts} puan senin.`
                    : `We're a small team and we count on you instead of ads. Share this moment on your story; your invite code is on the card and every friend who joins gets you both 30 points. Sharing gives you +${pts} points.`}
                </Text>
                <Pressable style={ws.tipOk} onPress={onClose} hitSlop={8} accessibilityRole="button">
                  <Text style={ws.tipOkText}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={ws.tipTitle}>{tr ? '📸 Bu oran hikâyelik!' : '📸 This one is story-worthy!'}</Text>
                <Text style={ws.tipText}>
                  {tr
                    ? 'Instagram hikâyende paylaş, arkadaşların da "ben ne yapıyorum?" desin. Hazır kart bir dokunuşta.'
                    : 'Share it on your Instagram story and get your friends asking "what am I doing?" The card is one tap away.'}
                </Text>
                <Pressable style={ws.tipOk} onPress={onClose} hitSlop={8} accessibilityRole="button">
                  <Text style={ws.tipOkText}>{tr ? 'Tamam' : 'OK'}</Text>
                </Pressable>
              </>
            )}
          </Pressable>
          <View style={ws.tipArrow} />
        </View>
        {/* Öne çıkan paylaş düğmesi (gerçeğinin tam üstünde) */}
        <View style={[ws.ring, { top: rect.y - 6, left: rect.x - 6, width: rect.w + 12, height: rect.h + 12 }]}>
          <Pressable
            style={[styles.primaryAction, { backgroundColor: fg, flex: 1, paddingHorizontal: SP.sm }]}
            onPress={onShare}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <Ionicons name="share-social-outline" size={18} color="#ffffff" />
            {/* Düğme artık yarım genişlikte: gerçeğindeki kısa yazıyı kullan, taşmasın */}
            <Text style={styles.primaryActionText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
              {sup ? (tr ? 'Hikâyende paylaş' : 'Share to story') : tr ? 'Arkadaşınla paylaş' : 'Share with a friend'}
            </Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}

function hhmm(d: Date) {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function HomeScreen() {
  const [fontsLoaded] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_700Bold });
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [selected, setSelected] = useState<Activity | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [filter, setFilter] = useState<FilterId>('world');
  const [profile, setProfile] = useState<Profile>({});
  const [consent, setConsent] = useState(false);
  const [editing, setEditing] = useState(false);
  const [ratio, setRatio] = useState<Ratio>(null);
  const [ratioError, setRatioError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lang, setLang] = useState<Lang>('tr');
  const tx = STRINGS[lang];
  const [refreshKey, setRefreshKey] = useState(0);
  const [filterHint, setFilterHint] = useState(false);
  const reqId = useRef(0);
  const silentRefresh = useRef(false);
  const lastEnough = useRef(false);
  const shareRef = useRef<View>(null);
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);

  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [dashboardRows, setDashboardRows] = useState<DashboardRow[] | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [liveRows, setLiveRows] = useState<DashboardRow[] | null>(null);

  const [notifPrompt, setNotifPrompt] = useState(false);
  const [guessing, setGuessing] = useState(false);
  const [pickPoints, setPickPoints] = useState(false); // 1.5.4: günün ilk anı +5 puan (sonuç kartında sessiz bir satır)
  const [guess, setGuess] = useState<number | null>(null);
  const [lock, setLock] = useState<MomentLock | null>(null);
  const [lockNotice, setLockNotice] = useState(false);
  // 164d: an listesi her zaman açık; "Değiştir" listenin başına kaydırır
  const catalogY = useRef(0);
  // Kilit bitince tek seferlik bildirim istendi mi (bu kilit için)
  const [lockAlertFor, setLockAlertFor] = useState<number | null>(null);
  // Ben → Ayarlar: Günün Anı bildirimi açık mı
  const [dailyMomentOn, setDailyMomentOn] = useState(true);
  // Akşam 21:00'den sonra "Bugün X selam aldın" rozeti (5 ve üstü)
  const [selamSummary, setSelamSummary] = useState<SelamSummary | null>(null);
  useEffect(() => {
    const refresh = () => {
      fetchLatestSelamSummary()
        .then(setSelamSummary)
        .catch(() => {});
    };
    refresh();
    const off = onSelamChanged(refresh);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') refresh();
    });
    return () => {
      off();
      sub.remove();
    };
  }, []);
  const [carry, setCarry] = useState<number | null>(null);
  const [topNow, setTopNow] = useState<{ id: string; pct: number } | null>(null);
  // 1.5.2: "Diğerleri ne yapıyor?" paneli ve sunucudan gelen Ülke filtresi ayarı
  const [othersRows, setOthersRows] = useState<DashboardRow[] | null>(null);
  const [othersOpen, setOthersOpen] = useState(false);
  const [countryFilterOn, setCountryFilterOn] = useState(false);
  const [othersMin, setOthersMin] = useState<number>(OTHERS_MIN);
  const [pendingShare, setPendingShare] = useState(false);
  const [history, setHistory] = useState<MomentEntry[]>([]);
  // 1.6.1: Android ana ekran widget'ı: an değişince ve uygulama arka plana geçerken güncellenir
  useEffect(() => {
    const t = setTimeout(() => {
      syncWidget(lang).catch(() => {});
    }, 1500);
    return () => clearTimeout(t);
  }, [lock, lang]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') syncWidget(lang, { friends: false }).catch(() => {});
    });
    return () => sub.remove();
  }, [lang]);
  const [sleepUntil, setSleepUntil] = useState<number | null>(null); // 1.6.4t: Uyuyorum uyanış saati (telefonda)
  // 1.5.5: yeni aktivitelerdeki "yeni" etiketi, ilk görüldükten sonra 7 gün
  const [newTag, setNewTag] = useState(false);
  // 1.6.0: katalog sürümü (sunucudan aktivite listesi gelince ekran yeniden çizilir)
  const [catalogVer, setCatalogVer] = useState(0);
  const [inboxCardOn, setInboxCardOn] = useState(false); // 1.6.0b: açılış kartı görünürken selam şeridi gizli
  // 1.6.0c: ana ekran aşağı kaydırılınca saat/pil satırının arkası açık renk olsun (yazılar üst üste binmesin)
  const [homeScrolled, setHomeScrolled] = useState(false);
  const homeScrollRef = useRef<ScrollView>(null); // 1.6.9p: soru kartındaki "Anımı seç" listeye kaydırır
  const heroH = useRef(0);
  useEffect(() => {
    let alive = true;
    (async () => {
      // Saklanan katalog açılıştaki ilk okumada uygulanır; burada yalnızca sunucudan tazesi alınır
      const fresh = await refreshCatalog();
      if (fresh && alive) {
        applyCatalog(fresh);
        setCatalogVer((v) => v + 1);
      }
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!NEW_ACTIVITY_IDS.length) {
      setNewTag(false);
      return;
    }
    AsyncStorage.getItem(NEW_TAG_KEY)
      .then((v) => {
        const t = v ? Number(v) : 0;
        if (!t) {
          AsyncStorage.setItem(NEW_TAG_KEY, String(Date.now())).catch(() => {});
          setNewTag(true);
        } else setNewTag(Date.now() - t < NEW_TAG_MS);
      })
      .catch(() => {});
  }, [catalogVer]);
  const [endNotify, setEndNotify] = useState(false);
  // 1.2: alt menü sekmesi ve "Ben" bilgileri (sadece telefonda)
  const [tab, setTab] = useState<TabId>('now');
  const [me, setMe] = useState<Me>({});
  const [friendsSetup, setFriendsSetup] = useState(false);
  // Arkadaşlar sekmesi için tek seferlik ipucu balonu
  const [friendsTip, setFriendsTip] = useState(false);
  // 1.3.0 (9): Hoş geldin kartı ve paylaş ipucu
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [welcomeSchoolOpen, setWelcomeSchoolOpen] = useState(false); // 1.5.4 (26): hoş geldin → "Evet, öğrenciyim" → okul seçimi
  // Hoş geldin kartı ve okul seçimi açıkken Günün Sorusu ve diğer pencereler beklesin
  useEffect(() => {
    setOverlayBusy('welcome', welcomeOpen || welcomeSchoolOpen);
  }, [welcomeOpen, welcomeSchoolOpen]);
  const [welcomeCheck, setWelcomeCheck] = useState(0);
  const pendingShareUri = useRef<string | null>(null);
  const statusShare = useRef(false); // 1.6.9d: bu paylaşım WhatsApp Durumu için mi
  const [statusTip, setStatusTip] = useState(false);
  const pendingShareMsg = useRef<string | null>(null); // 1.5.7: yazılı mesaj paylaşımı
  const shareBusy = useRef(false); // davet bağlantısı hazırlanırken ikinci dokunuşu yut
  const sharePct = useRef<number | null>(null); // paylaşım mesajındaki oran
  const [shareBonusOpen, setShareBonusOpen] = useState(false); // ilk paylaşım puanı duruyor mu
  const [shareTipRect, setShareTipRect] = useState<TipRect | null>(null);
  const [shareTipVariant, setShareTipVariant] = useState<'tip' | 'support'>('tip');
  const [shareTipBonus, setShareTipBonus] = useState(false);
  const shareBtnRef = useRef<View>(null);
  // Kampüs karşılaştırması: sadece öğrenci olup listeden üniversite seçenler için
  const campus =
    me.occupation === STUDENT && me.university && me.university !== UNIVERSITY_OTHER ? me.university : undefined;
  const fullProfile: Profile = campus ? { ...profile, campus } : profile;
  const notifTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 1.6.2b: izin ekranı başka bir pencere (paylaş ipucu, rozet) kapanınca açılır; bekleyen açılışı iptal etmek için
  const notifWait = useRef<(() => void) | null>(null);
  function cancelNotifAsk() {
    if (notifTimer.current) clearTimeout(notifTimer.current);
    notifTimer.current = null;
    if (notifWait.current) notifWait.current();
    notifWait.current = null;
  }

  useEffect(() => {
    return () => {
      cancelNotifAsk();
    };
  }, []);

  // 1.6.8b: test hesabı mı? (önce telefondaki kayıt, sonra sunucu)
  useEffect(() => {
    AsyncStorage.getItem(TESTER_KEY)
      .then((v) => {
        if (v === '1') TESTER = true;
      })
      .catch(() => {});
    getMyFriendProfile()
      .then((p) => {
        if (!p) return;
        TESTER = p.official === true;
        AsyncStorage.setItem(TESTER_KEY, TESTER ? '1' : '0').catch(() => {});
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    ensureSession();
    (async () => {
      const [p, c, l, lk, hs0, en, cr, m, cat] = await Promise.all([
        AsyncStorage.getItem('profile'),
        AsyncStorage.getItem('consent'),
        loadLang(),
        AsyncStorage.getItem(LOCK_KEY),
        AsyncStorage.getItem(HISTORY_KEY),
        AsyncStorage.getItem(END_NOTIFY_KEY),
        AsyncStorage.getItem(CARRY_KEY),
        loadMe(),
        loadCachedCatalog(),
      ]);
      // 1.6.0: saklanan katalog an kilidinden önce uygulanır (sunucudan gelen bir aktivitede kilit kaybolmasın)
      if (cat) {
        applyCatalog(cat);
        setCatalogVer((v) => v + 1);
      }
      setLang(l);
      setMe(m);
      if (en === 'yes') setEndNotify(true);
      if (cr && Date.now() - Number(cr) < SESSION_MS) setCarry(Number(cr));
      else if (cr) AsyncStorage.removeItem(CARRY_KEY).catch(() => {});
      try {
        const h = hs0 ? JSON.parse(hs0) : [];
        if (Array.isArray(h)) setHistory(h);
      } catch {}
      try {
        const saved: MomentLock | null = lk ? JSON.parse(lk) : null;
        if (saved && ACTIVITIES_BY_ID[saved.id] && Date.now() - saved.startedAt < lockMsFor(saved.id)) setLock(saved);
        else if (lk) AsyncStorage.removeItem(LOCK_KEY).catch(() => {});
      } catch {}
      let loadedProfile: Profile = p ? JSON.parse(p) : {};
      if (c === 'yes') setConsent(true);

      if (!loadedProfile.country) {
        try {
          const region = Localization.getLocales()[0]?.regionCode ?? '';
          const guessed = countryFromRegion(region);
          loadedProfile = { ...loadedProfile, country: guessed };
          AsyncStorage.setItem('profile', JSON.stringify(loadedProfile));
        } catch {}
      }
      setProfile(loadedProfile);
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready && fontsLoaded) {
      // Yerel açılış ekranını, kendi açılış animasyonumuz çizilmeye hazır olunca kapat
      SplashScreen.hideAsync().catch(() => {});
      const t = setTimeout(() => setSplashDone(true), SPLASH_MS);
      return () => clearTimeout(t);
    }
  }, [ready, fontsLoaded]);

  useEffect(() => {
    if (!selected) return;
    const id = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(id);
  }, [selected]);

  useEffect(() => {
    if (selected && startedAt && now - startedAt >= lockMsFor(selected.id)) changeActivity();
  }, [now]);

  useEffect(() => {
    if (!selected) return;
    const value = filter === 'world' ? null : fullProfile[filter as keyof Profile] ?? null;
    if (filter !== 'world' && (!consent || !value)) {
      setRatio(null);
      setRatioError(false);
      setLoading(false);
      return;
    }
    const id = ++reqId.current;
    const silent = silentRefresh.current;
    silentRefresh.current = false;
    if (!silent) setLoading(true);
    fetchRatio(selected.id, filter, value).then((r) => {
      if (id === reqId.current) {
        // Arka planda yenilenirken veri yeterli hale geldiyse küçük bir titreşim
        if (silent && r?.enough && !lastEnough.current) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }
        lastEnough.current = !!r?.enough;
        setRatio(r);
        setRatioError(r === null);
        setLoading(false);
      }
    });
  }, [selected, filter, profile, campus, consent, refreshKey]);

  // 1.5.8: hangi filtrelerde şu an oran gösterilebiliyor? (yeterli kişi yoksa düğme hiç çıkmaz)
  const [filterEnough, setFilterEnough] = useState<Partial<Record<FilterId, boolean>>>({});
  const abroadCountry = isAbroad() && !!profile.country && profile.country !== COUNTRY_TR && profile.country !== COUNTRY_OTHER;
  const selectedId = selected?.id ?? null;
  useEffect(() => {
    if (!selectedId || !consent) {
      setFilterEnough({});
      return;
    }
    let alive = true;
    // 1.6.3z: yurt dışındaki kullanıcı için kendi ülkesinin oranı da denenir (yeterli kişi yoksa Dünya kalır)
    const scopes = ((abroadCountry ? ['country', 'city', 'age', 'gender', 'campus'] : ['city', 'age', 'gender', 'campus']) as FilterId[]).filter(
      (id) => !!fullProfile[id as keyof Profile]
    );
    setFilterEnough({});
    Promise.all(
      scopes.map((id) =>
        fetchRatio(selectedId, id, fullProfile[id as keyof Profile] ?? null)
          .then((r) => [id, !!r?.enough] as const)
          .catch(() => [id, false] as const)
      )
    ).then((pairs) => {
      if (!alive) return;
      const next: Partial<Record<FilterId, boolean>> = {};
      for (const [id, ok] of pairs) next[id] = ok;
      setFilterEnough(next);
    });
    return () => {
      alive = false;
    };
  }, [selectedId, profile, campus, consent]);

  // 1.6.3z: yurt dışında, ülkede yeterli kişi varsa sonuç ekranı ülkeyle açılır (her an için bir kez); yoksa Dünya
  const autoCountryFor = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedId || !abroadCountry || filterEnough.country !== true) return;
    if (autoCountryFor.current === selectedId) return;
    autoCountryFor.current = selectedId;
    setFilter((cur) => (cur === 'world' ? 'country' : cur));
  }, [selectedId, abroadCountry, filterEnough]);

  // İlk kez bir sonuç görüldüğünde filtrelere dikkat çek (cihaz başına bir kez)
  useEffect(() => {
    if (!selected || filter !== 'world' || loading || ratioError || ratio === null) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem('filterHintSeen')
      .then((seen) => {
        if (seen || cancelled) return;
        AsyncStorage.setItem('filterHintSeen', '1').catch(() => {});
        timer = setTimeout(() => {
          if (cancelled) return;
          setFilterHint(true);
          timer = setTimeout(() => setFilterHint(false), 4200);
        }, 900);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [selected, filter, loading, ratioError, ratio]);

  // Veri yokken oranı arka planda düzenli kontrol et; yeterli olunca kart kendiliğinden canlıya döner
  useEffect(() => {
    if (!selected || ratio?.enough) return;
    const id = setInterval(() => {
      silentRefresh.current = true;
      setRefreshKey((k) => k + 1);
    }, RATIO_POLL_MS);
    return () => clearInterval(id);
  }, [selected, ratio?.enough]);

  // 1.6.4t: ana ekrana dönünce Uyuyorum uyanış saatini oku
  useEffect(() => {
    if (selected) return;
    AsyncStorage.getItem(SLEEP_UNTIL_KEY)
      .then((v) => setSleepUntil(v && Number(v) > Date.now() ? Number(v) : null))
      .catch(() => {});
  }, [selected, tab]);

  // Ana ekrandaki "Şu anki anın" sayacı için dakikayı güncel tut
  useEffect(() => {
    if (selected || !lock) return;
    const id = setInterval(() => setNow(Date.now()), 15 * 1000);
    return () => clearInterval(id);
  }, [selected, lock]);

  // Toplam aktif kullanıcı sayısını periyodik olarak kontrol ediyoruz; sadece ana ekrandayken.
  useEffect(() => {
    if (selected || dashboardOpen) return;
    let cancelled = false;
    const check = () => {
      setNow(Date.now());
      fetchActiveCount().then((n) => {
        if (cancelled || n === null) return;
        setActiveCount(n);
        if (n >= TOP_NOW_MIN) {
          fetchDashboard().then((rows) => {
            if (cancelled || !rows) return;
            setLiveRows(n >= HERO_COUNT_THRESHOLD ? rows : null);
            // Şu an dünyada en çok yapılan aktivite (ruh halleri hariç, aktivite seçenler arasında)
            const acts = rows.filter((r) => ACTIVITIES_BY_ID[r.activity] && !ACTIVITIES_BY_ID[r.activity].mood);
            const total = acts.reduce((sum, r) => sum + r.cnt, 0);
            const top = acts.reduce<DashboardRow | null>((m, r) => (!m || r.cnt > m.cnt ? r : m), null);
            setTopNow(top && total >= TOP_NOW_MIN ? { id: top.activity, pct: Math.round((top.cnt / total) * 1000) / 10 } : null);
          });
        } else {
          setLiveRows(null);
          setTopNow(null);
        }
      });
    };
    check();
    const id = setInterval(check, ACTIVE_COUNT_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [selected, dashboardOpen]);

  // 1.5.2: Sonuç ekranı açılınca "şu an herkes ne yapıyor" verisini al (hap ve panel için)
  useEffect(() => {
    if (!selected) {
      setOthersRows(null);
      setOthersOpen(false);
      return;
    }
    let cancelled = false;
    fetchDashboard().then((rows) => {
      if (!cancelled) setOthersRows(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [selected?.id]);

  useEffect(() => {
    setOverlayBusy('others', othersOpen);
    return () => setOverlayBusy('others', false);
  }, [othersOpen]);

  function openOthers() {
    if (isOverlayBusy('others')) return;
    tap();
    track('others_open', { activity: selected?.id ?? '' });
    setOthersOpen(true);
    // Açarken tazele
    fetchDashboard().then((rows) => {
      if (rows) setOthersRows(rows);
    });
  }

  // 1.5.3: Bildirim izni olan herkesin bildirim adresini kaydet (izin istemez; 3 günde bir tazeler).
  // Böylece akşam bildirimleri sadece Arkadaşlar'ı kullananlara değil, izin veren herkese ulaşır.
  useEffect(() => {
    const id = setTimeout(() => registerPushToken().catch(() => {}), 4000);
    return () => clearTimeout(id);
  }, []);

  // 1.5.2: Ülke filtresi sunucudan açılıp kapanır (en az 2 ülkede yeterli kişi olunca açılır; build gerekmez)
  useEffect(() => {
    let cancelled = false;
    fetchAppFlags().then((f) => {
      if (!cancelled) {
        setCountryFilterOn(f.countryFilter);
        setOthersMin(f.othersMin);
      }
    });
    // 1.6.3z: ülke kodu (telefon ayarından) sunucuya; arkadaşlara yurt dışında yalnızca ülke gösterilir
    syncMyCountry(deviceRegion()).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (filter === 'country' && !countryFilterOn && !(abroadCountry && filterEnough.country === true)) setFilter('world');
  }, [filter, countryFilterOn, abroadCountry, filterEnough]);

  // Dünya oranı geldiğinde geçmişe yaz (haftalık özet için)
  useEffect(() => {
    if (!selected || !lock || filter !== 'world') return;
    if (!ratio?.enough || typeof ratio.pct !== 'number') return;
    const at = lock.startedAt;
    const pct = ratio.pct;
    updateHistory((h) => h.map((e) => (e.at === at && e.id === selected.id && e.pct === null ? { ...e, pct } : e)));
  }, [ratio, filter, selected, lock]);

  // Ana ekrandaki an kartından "Paylaş": sonucu aç, oran gelince paylaşım önizlemesini göster
  useEffect(() => {
    if (!pendingShare || !selected || guessing) return;
    if (ratio === null && !ratioError) return;
    // Bayrak zamanlayıcının içinde indirilir; dışarıda indirilirse efekt yeniden çalışıp zamanlayıcıyı iptal ediyordu
    const t = setTimeout(() => {
      setPendingShare(false);
      setSharePreviewOpen(true);
    }, 350);
    return () => clearTimeout(t);
  }, [pendingShare, selected, ratio, ratioError, guessing]);

  useEffect(() => {
    if (!FRIENDS_TAB_ENABLED) return;
    // 1.5.4 (26): Yeni kullanıcıya "Yeni: Arkadaşlar" gösterilmez (kurulum günü önce okunur)
    initFirstRun()
      .then(() => AsyncStorage.getItem(FRIENDS_TIP_KEY))
      .then((v) => setFriendsTip(v !== '1'))
      .catch(() => {});
  }, []);

  function dismissFriendsTip() {
    setFriendsTip(false);
    AsyncStorage.setItem(FRIENDS_TIP_KEY, '1').catch(() => {});
  }

  // Hoş geldin kartı: ilk açılışta ana ekranda bir kez (Ben → Sıfırla sonrası yeniden).
  // 1.6.9c: "Önce an seç" B grubunda 2. an seçildikten sonra (ana ekrana dönünce) gelir.
  useEffect(() => {
    if (!ready || !splashDone || selected || tab !== 'now') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reserved = false;
    Promise.all([AsyncStorage.getItem(WELCOME_KEY), getFirstAb()])
      .then(([seen, g]) => {
        if (seen || cancelled) return;
        if (g === 'B' && history.length < 2) return;
        // 1.5.4 (26): Yer ayır, Günün Sorusu hoş geldin kartından önce açılmasın
        reserved = true;
        setOverlayBusy('welcome', true);
        timer = setTimeout(() => {
          timer = undefined;
          if (cancelled) return;
          whenOverlayFree(() => {
            AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {});
            setWelcomeOpen(true);
          }, 'welcome');
        }, 600);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (timer) {
        clearTimeout(timer);
        if (reserved) setOverlayBusy('welcome', false);
      }
    };
  }, [ready, splashDone, selected, tab, welcomeCheck, history.length]);

  function closeWelcome() {
    tap(true);
    setWelcomeOpen(false);
  }

  // 1.5.8: Hoş geldin kartı kapandı. Durum, yaş ve cinsiyet profile yazılır; öğrenciye okul seçimi açılır.
  function finishWelcome(choice: WelcomeChoice) {
    tap();
    if (choice.segment) {
      answerSegment(choice.segment).catch(() => {});
      // Seçim, kartta yazan koşulla yapıldı: yalnızca toplamlarda, anonim kullanım
      AsyncStorage.setItem('consent', 'yes').catch(() => {});
      setConsent(true);
      if (choice.age || choice.gender) {
        const next: Profile = { ...profile };
        if (choice.age) next.age = choice.age;
        if (choice.gender) next.gender = choice.gender;
        setProfile(next);
        AsyncStorage.setItem('profile', JSON.stringify(next)).catch(() => {});
      }
      // Önce okul seçimini aç, sonra kartı kapat (arada pencere boşluğu olmasın diye bekleme yeri tutulur)
      if (isStudentSegment(choice.segment)) setWelcomeSchoolOpen(true);
    }
    setWelcomeOpen(false);
  }

  function inviteFromWelcome() {
    tap();
    setWelcomeOpen(false);
    const message =
      lang === 'tr'
        ? `Şu an kaç kişi seninle aynı şeyi yapıyor? Şu An'ı indir, birlikte görelim: ${INVITE_URL}`
        : `How many people are doing the same thing as you right now? Get Şu An and let's find out: ${INVITE_URL}`;
    // Kart kapanırken paylaşım menüsü açılınca iOS'ta çakışmasın diye kısa bekleme
    setTimeout(() => Share.share({ message }).catch(() => {}), 450);
  }

  // 1.5.2: ana ekranın sağ üstündeki paylaş simgesi
  function shareApp() {
    tap(true);
    track('app_share', { from: 'home' });
    const message =
      lang === 'tr'
        ? `Şu an ne yapıyorsun? Türkiye'de kaç kişi seninle aynı şeyi yapıyor, gör 👀 Şu An'ı indir: ${INVITE_URL}`
        : `What are you doing right now? See how many people are doing the same 👀 Get Şu An: ${INVITE_URL}`;
    Share.share({ message }).catch(() => {});
  }

  // 1.5.2: "Öğrenci misin?" ekranı okul ya da onay kaydedince bilgileri yeniden oku.
  // An seçiliyse okul hemen sayılsın diye kaydı yeniden gönder.
  const selectedRef = useRef<Activity | null>(null);
  selectedRef.current = selected;
  const profileRef = useRef<Profile>({});
  profileRef.current = profile;
  useEffect(() => {
    return onProfileChanged(() => {
      Promise.all([loadMe(), AsyncStorage.getItem('consent')])
        .then(([m, c]) => {
          setMe(m);
          const ok = c === 'yes';
          setConsent(ok);
          const sel = selectedRef.current;
          const uni =
            m.occupation === STUDENT && m.university && m.university !== UNIVERSITY_OTHER ? m.university : undefined;
          if (sel && ok && uni) {
            pushPresence(sel.id, { ...profileRef.current, campus: uni }, true).catch(() => {});
          }
        })
        .catch(() => {});
    });
  }, []);

  // Paylaş ipucu ("Bu oran hikâyelik!"): gerçek bir oran çıktığında ilk 3 kez, günde en fazla bir kez.
  // Filtre ipucu ya da bildirim kartı açıksa onların bitmesini bekler.
  // Sadece gerçek bir oran varken ("Henüz veri yok" / ilk gelenlerdensin ekranında değil)
  const shareBtnVisible =
    !!selected && !guessing && !!ratio && ratio.enough === true && typeof ratio.pct === 'number' && !ratioError && !loading;
  useEffect(() => {
    if (!shareBtnVisible || filterHint || notifPrompt || sharePreviewOpen || pendingShare || othersOpen) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    AsyncStorage.getItem(SHARE_TIP2_KEY)
      .then(async (raw) => {
        let st = { n: 0, day: '', sup: 0 };
        try {
          if (raw) st = { ...st, ...JSON.parse(raw) };
        } catch {}
        if (cancelled || st.day === today) return;
        // 166o: ilk 3 ipucundan sonra "Şu An'ı birlikte büyütelim" (haftada en fazla bir; 3+ aktif gün,
        // görünen adı olan kişi; ruh hali ve hassas anlarda asla)
        let variant: 'tip' | 'support' = 'tip';
        if (st.n >= SHARE_TIP_MAX) {
          const days = new Set(history.map((h) => new Date(h.at).toDateString())).size;
          if (!selected || selected.mood || isSensitiveActivity(selected.id)) return;
          if (!me.displayName || days < 3 || Date.now() - (st.sup || 0) < SUPPORT_GAP_MS) return;
          variant = 'support';
        }
        const bonus = !(await shareBonusClaimed());
        if (cancelled) return;
        // 1.6.6p: ilk gün paylaş ipucu yok; sonra açılış başına en fazla bir "ara ara" kartı
        if (!(await claimPromptSlot(variant === 'support' ? 'support' : 'sharetip')) || cancelled) return;
        timer = setTimeout(() => {
          if (cancelled || !shareBtnRef.current) return;
          // Başka bir pencere (rozet kutlaması, Günün Sorusu) açıksa bu sefer gösterme
          if (isOverlayBusy('sharetip')) return;
          shareBtnRef.current.measureInWindow((x, y, w, h) => {
            if (cancelled || !w || !h || isOverlayBusy('sharetip')) return;
            const next = variant === 'support' ? { ...st, day: today, sup: Date.now() } : { ...st, n: st.n + 1, day: today };
            AsyncStorage.setItem(SHARE_TIP2_KEY, JSON.stringify(next)).catch(() => {});
            AsyncStorage.setItem(SHARE_TIP_KEY, '1').catch(() => {});
            track(variant === 'support' ? 'support_sheet_shown' : 'insta_tip_shown', { n: st.n + 1, bonus });
            setShareTipVariant(variant);
            setShareTipBonus(bonus);
            setShareTipRect({ x, y, w, h });
          });
        }, 1200);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [shareBtnVisible, filterHint, notifPrompt, sharePreviewOpen, pendingShare, othersOpen]);

  useEffect(() => {
    setOverlayBusy('sharetip', !!shareTipRect);
  }, [shareTipRect]);

  // 1.6.2b: izin ekranı açıkken diğer pencereler (paylaş ipucu) beklesin
  useEffect(() => {
    setOverlayBusy('notifsheet', notifPrompt);
    return () => setOverlayBusy('notifsheet', false);
  }, [notifPrompt]);

  function closeShareTip() {
    tap(true);
    setShareTipRect(null);
  }

  useEffect(() => {
    isDailyMomentEnabled().then(setDailyMomentOn).catch(() => {});
    // 1.5.6: eski sürümde kurulmuş "yeni an" / "kilit bitti" hatırlatmaları varsa iptal et
    cancelMomentEndNotification().catch(() => {});
    cancelLockEndNotification().catch(() => {});
    // 1.5.8: sonuç bildirimini sunucu gönderiyorsa, eski sürümde kurulmuş yerel 21:00 bildirimini temizle (çift bildirim)
    serverResultPushOn()
      .then((on) => (on ? cancelResultNotifications() : undefined))
      .catch(() => {});
  }, []);

  // 1.5.6: Günün Sorusu sonucu kapatılınca "peki şu an ne yapıyorsun?" satırı (an seçilince kalkar)
  const [resultSeen, setResultSeen] = useState<SeenKind | null>(null);
  useEffect(() => onResultSeen((kind) => setResultSeen(kind)), []);

  async function ensureNotifPermission(): Promise<boolean> {
    let ok = await hasNotificationPermission().catch(() => false);
    if (!ok) ok = await requestNotificationPermission().catch(() => false);
    if (!ok) {
      const tr = lang === 'tr';
      Alert.alert(
        tr ? 'Bildirimler kapalı' : 'Notifications are off',
        tr
          ? 'Haber verebilmemiz için telefon ayarlarından Şu An bildirimlerini açman gerekiyor.'
          : 'To let you know, please turn on notifications for Şu An in your phone settings.',
        [
          { text: tx.cancel, style: 'cancel' },
          { text: tr ? 'Ayarlar' : 'Settings', onPress: () => Linking.openSettings().catch(() => {}) },
        ]
      );
    }
    return ok;
  }

  async function toggleDailyMoment(next: boolean) {
    if (next && !(await ensureNotifPermission())) return;
    setDailyMomentOn(next);
    setDailyMomentEnabled(next).catch(() => {});
  }

  async function toggleReminderFromSettings(next: boolean) {
    await toggleEndNotify(next);
  }

  // Kampüs daveti: standart metin + indirme bağlantısı, telefonun paylaşım menüsüyle
  function inviteCampus() {
    if (!campus) return;
    tap();
    const message =
      lang === 'tr'
        ? `${campus} öğrencileri şu an ne yapıyor görmek istiyorum ama yeterli kişi yok 😅 Şu An'ı indir, kampüsümüzün oranı açılsın: ${INVITE_URL}`
        : `I want to see what ${campus} students are doing right now, but not enough of us are on Şu An yet 😅 Download it so our campus unlocks: ${INVITE_URL}`;
    Share.share({ message }).catch(() => {});
  }

  // Sor bildirimine dokunulunca: soru → Şu An sekmesi (aktivite seç), cevap → Arkadaşlar sekmesi
  useEffect(() => {
    return onOpenTab((target) => {
      if (target === 'friends' && !FRIENDS_TAB_ENABLED) return;
      // Davet linki ya da arkadaş bildirimi: an ekranı açıksa önce ana ekrana dön (an kilidi korunur)
      // 1.6.9p: 'now' (Sor, uyanış, dürtme) da ana ekrana döner; açık sonuç ekranında kalınmaz, soru kartı görünür
      if (target === 'friends' || target === 'me' || target === 'inbox' || target === 'polls' || target === 'oknok' || target === 'now') goHome();
      setTab(target);
    });
  }, []);

  // Arkadaşlar özelliği kurulmuş mu? (sekme değiştikçe tazelenir)
  useEffect(() => {
    isFriendsSetup().then(setFriendsSetup).catch(() => {});
  }, [tab]);

  // Android geri tuşu: Arkadaşlar ya da Ben sekmesindeyken önce Şu An sekmesine dön
  useEffect(() => {
    if (tab === 'now' || selected || dashboardOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setTab('now');
      return true;
    });
    return () => sub.remove();
  }, [tab, selected, dashboardOpen]);

  const sortedActivities = useMemo(() => {
    const main = rankMainActivities(new Date(now), liveRows, history);
    const mood = ACTIVITIES.filter((a) => a.mood);
    return [...main, ...mood];
  }, [now, liveRows, history, catalogVer]);

  async function toggleEndNotify(next: boolean) {
    tap(true);
    if (!next) {
      setEndNotify(false);
      AsyncStorage.setItem(END_NOTIFY_KEY, 'no').catch(() => {});
      cancelMomentEndNotification();
      return;
    }
    let ok = await hasNotificationPermission().catch(() => false);
    if (!ok) ok = await requestNotificationPermission().catch(() => false);
    if (!ok) {
      const tr = lang === 'tr';
      Alert.alert(
        tr ? 'Bildirimler kapalı' : 'Notifications are off',
        tr
          ? 'Haber verebilmemiz için telefon ayarlarından Şu An bildirimlerini açman gerekiyor.'
          : 'To let you know, please turn on notifications for Şu An in your phone settings.',
        [
          { text: tx.cancel, style: 'cancel' },
          { text: tr ? 'Ayarlar' : 'Settings', onPress: () => Linking.openSettings().catch(() => {}) },
        ]
      );
      return;
    }
    setEndNotify(true);
    AsyncStorage.setItem(END_NOTIFY_KEY, 'yes').catch(() => {});
    if (lock && lockActive()) scheduleMomentEndNotification(lock.startedAt, lang);
  }

  function updateHistory(fn: (h: MomentEntry[]) => MomentEntry[]) {
    setHistory((prev) => {
      const next = fn(prev).slice(-HISTORY_MAX);
      AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }

  function patchEntry(at: number, patch: Partial<MomentEntry>) {
    updateHistory((h) => h.map((e) => (e.at === at ? { ...e, ...patch } : e)));
  }

  function lockActive(l: MomentLock | null = lock) {
    return !!l && Date.now() - l.startedAt < lockMsFor(l.id);
  }

  // 1.6.6v: kulübe girince anın bu dönem için kilitlenir (2 dk'lık düzeltme hakkı biter)
  useEffect(
    () =>
      onClubEntered(() => {
        setLock((l) => {
          if (!l || l.graceUsed) return l;
          const next = { ...l, graceUsed: true };
          AsyncStorage.setItem(LOCK_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        });
      }),
    []
  );

  function inGrace(l: MomentLock | null = lock) {
    return !!l && !l.graceUsed && Date.now() - l.startedAt < CHANGE_GRACE_MS;
  }

  // Kilitli anın sonucunu yeniden aç (yeni kayıt atmadan, tahmin adımı olmadan)
  function reopenMoment(l: MomentLock) {
    const a = ACTIVITIES_BY_ID[l.id];
    if (!a) return;
    tap();
    setSelected(a);
    setStartedAt(l.startedAt);
    setNow(Date.now());
    setFilter('world');
    setEditing(false);
    setRatio(null);
    setGuessing(false);
    setRefreshKey((k) => k + 1);
  }

  function selectActivity(a: Activity) {
    const t = Date.now();
    // Pencere: normalde yeni an şimdi başlar. Düzeltme hakkı kullanılıyorsa aynı pencere devam eder.
    let windowStart = t;
    let graceUsed = false;
    if (lockActive()) {
      if (lock!.id === a.id) {
        reopenMoment(lock!);
        return;
      }
      if (TESTER) {
        // 1.6.9a: ekip hesabı: beklemeden yeni an, yeni pencere
        cancelMomentEndNotification();
      } else if (!inGrace()) {
        tap(true);
        setLockNotice(true);
        return;
      } else {
        // İlk 2 dakika içinde farklı bir an: tek seferlik düzeltme, pencere sıfırlanmaz
        windowStart = lock!.startedAt;
        graceUsed = true;
        const oldAt = lock!.startedAt;
        updateHistory((h) => h.filter((e) => e.at !== oldAt));
        cancelMomentEndNotification();
      }
    } else if (carry !== null && t - carry < SESSION_MS) {
      // "Aktivitemi değiştir" ile düzeltme yapılmış: aynı pencere devam eder
      windowStart = carry;
      graceUsed = true;
    }
    if (carry !== null) {
      setCarry(null);
      AsyncStorage.removeItem(CARRY_KEY).catch(() => {});
    }
    tap();
    const next: MomentLock = { id: a.id, startedAt: windowStart, graceUsed };
    setLock(next);
    AsyncStorage.setItem(LOCK_KEY, JSON.stringify(next)).catch(() => {});
    const firstToday = !history.some((e) => dayKey(e.at) === dayKey(t));
    updateHistory((h) => [...h, { id: a.id, at: windowStart, guess: null, pct: null }]);
    if (endNotify && !TESTER) scheduleMomentEndNotification(windowStart, lang);
    if (firstToday && computeStreak(history).count >= 1) {
      // Seri bir gün daha uzadı
      setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}), 300);
    }
    setSelected(a);
    setStartedAt(windowStart);
    setNow(t);
    setFilter('world');
    setEditing(false);
    setRatio(null);
    setGuess(null);
    // 1.5.9: aktivite seçiminde tahmin adımı kaldırıldı; oran doğrudan gösterilir.
    // (Günün Sorusu'ndaki "çoğunluk ne dedi" tahmini duruyor.)
    setGuessing(false);
    pushPresence(a.id, fullProfile, consent).then(() => setRefreshKey((k) => k + 1));
    track('activity_pick', { id: a.id, moment: getTodayMoment().isOpen, first_today: firstToday, correction: graceUsed });
    // 1.6.5o: sohbetteki "Önce anını seç" ile geldiyse, oranı kısa görünce aynı sohbete dön
    const backTo = takeReturnChat();
    if (backTo) {
      setTimeout(() => {
        openChatFromNotification(backTo);
        openTabFromNotification('inbox');
      }, 1800);
    }
    setPickPoints(firstToday && !graceUsed);
    if (firstToday) pointsChanged();
    setTimeout(() => checkBadges().catch(() => {}), 2500); // Erkenci / Gece kuşu rozetleri
    answerAsks().catch(() => {}); // Bana "Sor" diyen arkadaşlara "cevap verdi" bildirimi
    shouldAskNotifications().then((ask) => {
      if (!ask) return;
      cancelNotifAsk();
      notifTimer.current = setTimeout(() => {
        notifTimer.current = null;
        // 1.6.2b: paylaş ipucu ya da başka bir pencere açıksa onun kapanmasını bekle (üst üste binmesin)
        notifWait.current = whenOverlayFree(() => {
          notifWait.current = null;
          setNotifPrompt(true);
          track('notif_ask_shown', { source: 'home' });
        });
      }, NOTIF_ASK_DELAY_MS);
    });
  }

  // Ana ekrana dön ama anı kilitli tut
  function goHome() {
    // 1.6.9c: B grubunda an seçildikten sonra ana ekrana dönünce Günün Sorusu
    if (firstAbNow() === 'B') requestGateCheck();
    // 1.5.3: Sonuç ekranından ana ekrana dönüş (öğrenci sorusu ilk açılışta bundan sonra gelir)
    if (selected) markHomeReturn().catch(() => {});
    cancelNotifAsk();
    setNotifPrompt(false);
    setSelected(null);
    setStartedAt(null);
    setEditing(false);
    setFilter('world');
    setRatio(null);
    setGuessing(false);
    setPickPoints(false);
  }

  async function acceptNotifications() {
    tap();
    setNotifPrompt(false);
    const r = await acceptNotifAsk();
    track('notif_ask_answer', { answer: r, source: 'home' });
    if (r === 'granted') {
      // 1.5.8: bildirim kaydı hemen yapılsın; yoksa bu akşamki sonuç bildirimi bir sonraki açılışa kalıyordu
      registerPushToken(true).catch(() => {});
    } else if (r === 'denied') {
      noteNotifHomeDeclined().catch(() => {});
    }
  }

  function declineNotifications() {
    tap(true);
    setNotifPrompt(false);
    track('notif_ask_answer', { answer: 'later', source: 'home' });
    noteNotifHomeDeclined().catch(() => {});
  }

  function changeActivity() {
    cancelNotifAsk();
    // İlk dakikalardaki "yanlış seçim" düzeltmesi geçmişe yazılmasın
    if (lock && inGrace(lock)) {
      const at = lock.startedAt;
      updateHistory((h) => h.filter((e) => e.at !== at));
      cancelMomentEndNotification();
      // Düzeltme hakkı kullanıldı: yeni seçim aynı yarım saatlik pencereye yazılır
      setCarry(at);
      AsyncStorage.setItem(CARRY_KEY, String(at)).catch(() => {});
    }
    setNotifPrompt(false);
    setSelected(null);
    setStartedAt(null);
    setEditing(false);
    setFilter('world');
    setRatio(null);
    setGuess(null);
    setGuessing(false);
    setLock(null);
    AsyncStorage.removeItem(LOCK_KEY).catch(() => {});
  }

  function saveProfile(next: Profile) {
    setProfile(next);
    if (filter === 'city' && next.country !== COUNTRY_TR) setFilter('world');
    AsyncStorage.setItem('profile', JSON.stringify(next));
    setEditing(false);
    if (selected) {
      const t = Date.now();
      setStartedAt(t);
      setNow(t);
      pushPresence(selected.id, campus ? { ...next, campus } : next, consent).then(() => setRefreshKey((k) => k + 1));
    }
  }

  // "Ben" sekmesinden yapılan değişiklikler
  function updateMe(next: Me) {
    const prev = me;
    setMe(next);
    saveMe(next);
    // Arkadaşlar açıksa görünen ad ve ruh hali tercihi sunucuda da güncellenir
    if (friendsSetup) {
      if (next.displayName && next.displayName !== prev.displayName) {
        updateFriendName(next.displayName).catch(() => {});
      }
      if (!!next.moodShare !== !!prev.moodShare) {
        updateMoodShare(!!next.moodShare).catch(() => {});
      }
    }
  }

  // Arkadaş listesinde ikon ve ad göstermek için
  function activityInfo(id: string): ActivityInfo | null {
    const a = ACTIVITIES_BY_ID[id];
    if (!a || isSensitiveActivity(a.id)) return null; // 1.6.0: hassas anlar (İbadet) arkadaşlara görünmez
    return { name: activityName(a.id, lang), Icon: a.icon, fg: a.fg, bg: a.bg };
  }

  function updateProfileFromMe(next: Profile) {
    setProfile(next);
    AsyncStorage.setItem('profile', JSON.stringify(next)).catch(() => {});
  }

  function switchTab(next: TabId) {
    if (next === 'friends' && friendsTip) dismissFriendsTip();
    // 1.6.9a: ekip hesabı sonuç ekranındaki alt menüden geçerken an açık kalır (kilit sürer)
    if (selected) goHome();
    if (next === tab) return;
    tap(true);
    setTab(next);
  }

  function acceptConsent() {
    tap();
    setConsent(true);
    AsyncStorage.setItem('consent', 'yes');
    if (selected) pushPresence(selected.id, fullProfile, true).then(() => setRefreshKey((k) => k + 1));
  }

  // 1.5.8: sonuç ekranındaki karttan yaş / durum girildi (kartta yazan koşulla: anonim, yalnızca toplamlarda)
  function ageFromCard(age: string) {
    AsyncStorage.setItem('consent', 'yes').catch(() => {});
    setConsent(true);
    saveProfile({ ...profile, age });
  }
  function segmentFromCard(seg: Segment) {
    AsyncStorage.setItem('consent', 'yes').catch(() => {});
    setConsent(true);
    answerSegment(seg).catch(() => {}); // Ben sekmesi ve ana ekran, kayıt değişince kendini yeniler
  }

  function chooseFilter(id: FilterId) {
    tap(true);
    setFilterHint(false);
    setFilter(id);
    setEditing(false);
  }

  // "Kayıtlı bilgilerimi sıfırla" (onay Ben sekmesindeki pencerede alınır)
  async function resetAll(deleteFriends: boolean) {
    // Not: 30 dakikalık seçim kilidi bilinçli olarak silinmez (kişisel veri değil, kural sayacı)
    const keepFriends = friendsSetup && !deleteFriends;
    await AsyncStorage.multiRemove(['profile', 'consent', HISTORY_KEY, ME_KEY, 'student_asked_v1', 'campus_league_v1', 'first_result_seen_v1', 'school_reask_v1', 'app_opens_v1']);
    cancelLeagueNotification().catch(() => {});
    // Sıfırlanınca ilk açılış deneyimi de baştan: hoş geldin kartı, paylaş ipucu, filtre ipucu
    await AsyncStorage.multiRemove([WELCOME_KEY, SHARE_TIP_KEY, SHARE_TIP2_KEY, 'filterHintSeen']);
    await resetFirstRun();
    setWelcomeCheck((n) => n + 1);
    if (friendsSetup && deleteFriends) {
      try {
        await deleteFriendData();
      } catch {
        Alert.alert(
          lang === 'tr' ? 'Arkadaşların silinemedi' : "Couldn't delete your friends",
          lang === 'tr'
            ? 'Bağlantı kurulamadı. Diğer bilgilerin silindi; arkadaşlarını silmek için internete bağlıyken tekrar dene.'
            : "Couldn't connect. Your other info was deleted; try again online to delete your friends.",
          [{ text: tx.ok }]
        );
      }
    } else if (!friendsSetup) {
      await AsyncStorage.multiRemove([FRIENDS_SETUP_KEY, FRIEND_MUTES_KEY]);
    }
    await clearPresence();
    // Arkadaşlar kalıyorsa görünen ad ve ruh hali tercihi de kalır
    const kept: Me = keepFriends ? { displayName: me.displayName, moodShare: me.moodShare } : {};
    if (keepFriends) saveMe(kept);
    setMe(kept);
    setFriendsSetup(await isFriendsSetup());
    setProfile({});
    setConsent(false);
    setHistory([]);
    setSelected(null);
    setStartedAt(null);
    setEditing(false);
    setFilter('world');
    setRatio(null);
  }

  // Paylaş butonu: önce önizleme panelini aç
  function openSharePreview() {
    if (!selected) return;
    tap();
    shareBonusClaimed()
      .then((c) => setShareBonusOpen(!c))
      .catch(() => {});
    // 166o: geçerli bir davet zaten varsa kodu önizlemede göster (yenisi paylaş'a basınca açılır)
    if (me.displayName && !(storyLink?.invite && storyLink.until > Date.now())) {
      getMyInvites()
        .then((list) => {
          const now = Date.now();
          const inv = list.find((i) => i.expiresAt > now && i.uses < i.maxUses);
          if (inv) setStoryLink({ url: inviteUrl(inv.code, me.displayName), invite: true, until: inv.expiresAt, code: inv.code });
        })
        .catch(() => {});
    }
    setSharePreviewOpen(true);
  }

  // 1.5.2: hikâyeye eklenecek link. Görünen adı olan (arkadaş özelliğini kuran) kişide kendi davet linki,
  // yoksa indirme linki. Paylaş'a basınca panoya kopyalanır.
  const [storyLink, setStoryLink] = useState<{ url: string; invite: boolean; until: number; code?: string } | null>(null);
  const storyCode = storyLink?.invite && storyLink.until > Date.now() ? storyLink.code ?? null : null;
  // 1.5.7: davet, panel açılınca değil paylaşma düğmesine basılınca oluşturulur
  // (kişi paylaşmadan vazgeçerse Arkadaşlar'da kendi açmadığı bir davet görmesin).
  async function prepareStoryLink(): Promise<{ url: string; invite: boolean }> {
    if (storyLink?.invite && storyLink.until > Date.now()) return storyLink;
    try {
      if (me.displayName) {
        const list = await getMyInvites();
        const now = Date.now();
        let inv = list.find((i) => i.expiresAt > now && i.uses < i.maxUses) ?? null;
        if (!inv) {
          const r = await createInvite();
          if ('invite' in r) inv = r.invite;
        }
        if (inv) {
          const link = { url: inviteUrl(inv.code, me.displayName), invite: true, until: inv.expiresAt, code: inv.code };
          setStoryLink(link);
          return link;
        }
      }
    } catch {}
    return { url: INVITE_URL, invite: false };
  }

  // Önizlemede "Paylaş": görseli panel açıkken üret, paneli kapat,
  // panel tamamen kapanınca paylaşım menüsünü aç. (iOS, panel kapanırken açılan paylaşım menüsünü göstermiyor.)
  async function shareStory() {
    if (!selected || !shareRef.current) return;
    tap();
    // 166o: davet kodu görselde çıksın diye bağlantı yakalamadan önce hazırlanır
    const hadCode = !!storyCode;
    const link = await prepareStoryLink();
    if (link.invite && !hadCode) await new Promise((r) => setTimeout(r, 200));
    let uri: string;
    try {
      // iOS'ta width/height "nokta" cinsinden alınıp ekran ölçeğiyle çarpılıyor
      // (3x ekranda 1080 → 3240 piksel, ~12 MB). Ölçeğe bölerek gerçek 1080x1920 elde ediyoruz.
      const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1;
      uri = await captureRef(shareRef, {
        format: 'jpg',
        quality: 0.92,
        result: 'tmpfile',
        width: Math.round(1080 / scale),
        height: Math.round(1920 / scale),
      });
    } catch {
      setSharePreviewOpen(false);
      Alert.alert(tx.shareErrorTitle, tx.shareErrorText);
      return;
    }
    pendingShareUri.current = uri;
    // Hikâyedeki link etiketine yapıştırmak için linki panoya kopyala (1.6.9l: link anı da taşır, "Birlikte katıl")
    Clipboard.setStringAsync(withMoment(link.url, selected.id, activityName(selected.id, lang))).catch(() => {});
    track('app_share', { from: 'story', invite: link.invite });
    setSharePreviewOpen(false);
    // iOS'ta panelin onDismiss'i tetikler; Android'de ya da tetiklenmezse yedek zamanlayıcı
    setTimeout(openShareSheet, Platform.OS === 'ios' ? 1200 : 450);
  }

  // 1.6.9d: WhatsApp Durumu. Hikâye görseli (1080x1920) paylaşım ekranına gider; link panoya kopyalanır,
  // kısa ipucu: "WhatsApp'ı seç → en üstte 'Durumum'". Doğrudan durum ekranı 1.6.1 mağaza sürümünde (yerel paket).
  async function shareStatus() {
    if (!selected || !shareRef.current) return;
    tap();
    const hadCode = !!storyCode;
    const link = await prepareStoryLink();
    if (link.invite && !hadCode) await new Promise((r) => setTimeout(r, 200));
    let uri: string;
    try {
      const scale = Platform.OS === 'ios' ? PixelRatio.get() : 1;
      uri = await captureRef(shareRef, { format: 'jpg', quality: 0.92, result: 'tmpfile', width: Math.round(1080 / scale), height: Math.round(1920 / scale) });
    } catch {
      setSharePreviewOpen(false);
      Alert.alert(tx.shareErrorTitle, tx.shareErrorText);
      return;
    }
    pendingShareUri.current = uri;
    statusShare.current = true;
    Clipboard.setStringAsync(withMoment(link.url, selected.id, activityName(selected.id, lang))).catch(() => {});
    track('status_share', { invite: link.invite, id: selected.id });
    setSharePreviewOpen(false);
    setStatusTip(true);
    setTimeout(() => {
      setStatusTip(false);
      openShareSheet();
    }, 2200);
  }

  // 1.5.7 "Arkadaşına gönder": yazılı mesaj, bağlantı (varsa kişisel davet bağlantısı) içinde gider.
  async function shareMessage() {
    if (!selected || shareBusy.current) return;
    tap();
    shareBusy.current = true;
    const link = await prepareStoryLink();
    shareBusy.current = false;
    const p = sharePct.current;
    const pctText =
      typeof p === 'number'
        ? lang === 'tr'
          ? `%${p.toFixed(1).replace('.', ',')}`
          : `${p.toFixed(1)}%`
        : null;
    pendingShareMsg.current = momentMessage(activityName(selected.id, lang), pctText, withMoment(link.url, selected.id, activityName(selected.id, lang)), lang);
    track('app_share', { from: 'message', invite: link.invite });
    setSharePreviewOpen(false);
    setTimeout(openShareSheet, Platform.OS === 'ios' ? 1200 : 450);
  }

  async function openShareSheet() {
    const msg = pendingShareMsg.current;
    if (msg) {
      pendingShareMsg.current = null;
      try {
        const r = await Share.share({ message: msg });
        if (r.action !== Share.dismissedAction) {
          track('activity_share', { id: selected?.id ?? null });
          claimShareBonus().catch(() => {});
        }
      } catch {}
      return;
    }
    const uri = pendingShareUri.current;
    if (!uri) return;
    pendingShareUri.current = null;
    try {
      const available = await Sharing.isAvailableAsync();
      if (available) {
        const forStatus = statusShare.current;
        statusShare.current = false;
        await Sharing.shareAsync(uri, {
          mimeType: 'image/jpeg',
          UTI: 'public.jpeg',
          dialogTitle: forStatus ? (lang === 'tr' ? "WhatsApp'ı seç, sonra en üstte 'Durumum'" : "Pick WhatsApp, then 'My status'") : tx.shareDialog,
        });
        track('activity_share', { id: selected?.id ?? null, status: forStatus });
        claimShareBonus().catch(() => {});
      } else {
        Alert.alert(tx.shareUnavailableTitle, tx.shareUnavailableText);
      }
    } catch {
      Alert.alert(tx.shareErrorTitle, tx.shareErrorText);
    }
  }

  function changeLanguage(next: Lang) {
    if (next === lang) return;
    tap(true);
    setLang(next);
    saveLang(next).then(() => scheduleDailyMoments().catch(() => {}));
  }

  function openDashboard() {
    tap();
    setDashboardOpen(true);
    setDashboardLoading(true);
    fetchDashboard().then((rows) => {
      setDashboardRows(rows);
      setDashboardLoading(false);
    });
  }

  // 1.6.9e: pasif anlarda "boş an" kartı (A/B, ekip hep görür)
  const passiveOn = usePassiveCard(selected?.id ?? '', TESTER);
  // 1.6.9l: "Birlikte katıl" linkiyle gelindiyse o anı seç (ana ekran hazır olunca)
  useEffect(() => {
    if (!ready) return;
    return onPendingPick((id) => {
      const a = ACTIVITIES_BY_ID[id];
      if (!a) return;
      setTab('now');
      setTimeout(() => selectActivity(a), 400);
    });
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // 1.6.9h: Rozetler Ben sekmesinden açılır; sekme değişince kapanır
  const [meBadges, setMeBadges] = useState(false);
  // 1.6.9i: hızlı ilk an A/B (yalnız hiç an seçmemiş yeni kullanıcılar). Q: en çok seçilen 5 an + "Tüm anlar"; C: bugünkü ekran
  const [quickAb, setQuickAb] = useState<'Q' | 'C' | 'X' | null>(null);
  const [showAllActs, setShowAllActs] = useState(false);
  // 1.6.9m: ilk oturum sade: an seçtikten sonra sadece canlı hareket + tek ana eylem (selam / boş an kartı)
  const firstSession = history.length <= 1;
  const WORK_ACTS = ['work', 'remote', 'meeting', 'shift', 'off_work', 'break', 'store', 'jobhunt'];
  const worker = history.some((e) => WORK_ACTS.includes(e.id));
  useEffect(() => {
    if (!ready || quickAb) return;
    AsyncStorage.getItem('quick_ab_v1')
      .then((v) => {
        if (v === 'Q' || v === 'C' || v === 'X') {
          setQuickAb(v);
          return;
        }
        const g: 'Q' | 'C' | 'X' = history.length > 0 ? 'X' : Math.random() < 0.5 ? 'Q' : 'C';
        setQuickAb(g);
        AsyncStorage.setItem('quick_ab_v1', g).catch(() => {});
        if (g !== 'X') track('quick_ab', { g });
      })
      .catch(() => setQuickAb('X'));
  }, [ready, quickAb, history.length]);
  useEffect(() => {
    if (tab !== 'me') setMeBadges(false);
  }, [tab]);

  if (!ready || !fontsLoaded) return <SafeAreaView style={styles.safe} />;
  if (!splashDone) return <Splash tx={tx} />;

  if (dashboardOpen) {
    return (
      <DashboardScreen
        totalCount={activeCount ?? 0}
        rows={dashboardRows}
        loading={dashboardLoading}
        onBack={() => setDashboardOpen(false)}
        tx={tx}
        lang={lang}
      />
    );
  }

  if (selected && guessing) {
    return (
      <GuessScreen
        key={selected.id}
        activity={selected}
        lang={lang}
        onSubmit={(v) => {
          setGuess(v);
          setGuessing(false);
          if (lock) patchEntry(lock.startedAt, { guess: v });
        }}
        onSkip={() => {
          setGuess(null);
          setGuessing(false);
        }}
        onBack={goHome}
      />
    );
  }

  // ---- Alt menü (1.6.9a: ekip hesabında sonuç ekranında da kullanılır, o yüzden burada) ----
  const tabBar = (
    <TabBar
      active={tab}
      onChange={switchTab}
      lang={lang}
      showFriends={FRIENDS_TAB_ENABLED}
      showPolls={pollsVisible(lang)}
      showBadges={pollsVisible(lang)}
      bottomInset={insets.bottom}
    />
  );

  if (selected) {
    const { bg, fg } = selected;
    // 1.5.8: şehir, yaş, cinsiyet ve kampüs düğmeleri yalnızca o an oran gösterebilecekse görünür
    // (boş ekrana düşülmesin). Bilgisi girilmemiş olanlar da görünmez; yaş sonuç ekranındaki karttan,
    // diğerleri Ben sekmesinden girilir.
    const visibleFilters = FILTERS.filter(
      (f) =>
        (f.id !== 'city' || profile.country === COUNTRY_TR) &&
        (f.id !== 'campus' || !!campus) &&
        (f.id !== 'country' || countryFilterOn || (abroadCountry && filterEnough.country === true)) &&
        (f.id === 'world' || f.id === 'country' || f.id === filter || filterEnough[f.id] === true)
    );
    const others = computeOthers(othersRows, selected.id, !!selected.mood, othersMin);
    const needsProfile = filter !== 'world';
    const value = needsProfile ? fullProfile[filter as keyof Profile] : undefined;
    const picking = needsProfile && (!value || editing);

    // An boyunca sabit sonuç: bu an için dünya oranı bir kez alındıysa, o an bitene kadar aynı rakam gösterilir
    const frozenPct =
      filter === 'world' && lock
        ? history.find((e) => e.at === lock.startedAt && e.id === selected.id)?.pct ?? null
        : null;
    const isReal = frozenPct !== null || (!!ratio?.enough && typeof ratio.pct === 'number');
    const pct = frozenPct !== null ? frozenPct : isReal ? (ratio!.pct as number) : null;
    const showCompare = guess !== null && filter === 'world';
    const campusFallback = filter === 'campus' && ratio?.fallback === 'campus_all';
    const shareLine = campusFallback
      ? lang === 'tr'
        ? 'Kampüsünden henüz yeterli kişi yok · Şu an üniversiteliler arasında seninle aynı şeyi yapanların oranı'
        : 'Not enough people from your campus yet · Share of university students doing the same as you right now'
      : ratioLine(filter, value, lang, !!selected.mood);

    const elapsed = startedAt ? now - startedAt : 0;
    const sessMs = lockMsFor(selected.id);
    const remainingMin = Math.max(0, Math.ceil((sessMs - elapsed) / 60000));

    let resultShown = false;
    let noData = false;
    let body;
    if (needsProfile && !consent) {
      body = (
        <ConsentCard
          fg={fg}
          tx={tx}
          privacyUrl={PRIVACY_URLS[lang]}
          onAccept={acceptConsent}
          onDecline={() => setFilter('world')}
        />
      );
    } else if (picking && filter === 'country') {
      body = (
        <SearchPicker
          title={tx.pickCountry}
          placeholder={tx.searchCountry}
          options={countryOptions(lang)}
          locale={lang === 'tr' ? 'tr-TR' : 'en-US'}
          onPick={(v) => saveProfile({ ...profile, country: v })}
        />
      );
    } else if (picking && filter === 'age') {
      body = (
        <OptionPicker
          title={tx.pickAge}
          options={AGE_RANGES.map((a) => ({ value: a, label: a }))}
          onPick={(v) => saveProfile({ ...profile, age: v })}
        />
      );
    } else if (picking && filter === 'city') {
      body = (
        <SearchPicker
          title={tx.pickCity}
          placeholder={tx.searchCity}
          options={CITIES.map((c) => ({ value: c, label: c }))}
          locale="tr-TR"
          onPick={(v) => saveProfile({ ...profile, city: v })}
        />
      );
    } else if (picking && filter === 'gender') {
      body = (
        <OptionPicker
          title={tx.pickGender}
          options={GENDER_VALUES.map((g) => ({ value: g, label: genderLabel(g, lang) }))}
          onPick={(v) => saveProfile({ ...profile, gender: v })}
        />
      );
    } else if (loading && frozenPct === null) {
      body = (
        <View style={styles.center}>
          <View style={styles.resultCard}>
            <ActivityIndicator size="large" color={fg} />
          </View>
        </View>
      );
    } else if (ratioError && frozenPct === null) {
      body = (
        <View style={styles.center}>
          <View style={styles.resultCard}>
            <View style={[styles.badge, styles.badgeEst]}>
              <Text style={[styles.badgeText, styles.badgeTextEst]}>{tx.errorBadge}</Text>
            </View>
            <View style={[styles.noDataIcon, { backgroundColor: bg }]}>
              <Ionicons name="cloud-offline-outline" size={30} color={fg} />
            </View>
            <Text style={styles.noDataTitle}>{tx.errorTitle}</Text>
            <Text style={styles.note}>{tx.errorNote}</Text>
            <Pressable
              style={[styles.primaryBtn, { backgroundColor: fg, alignSelf: 'stretch' }]}
              onPress={() => {
                tap();
                setRefreshKey((k) => k + 1);
              }}
            >
              <Text style={styles.primaryBtnText}>{tx.retry}</Text>
            </Pressable>
          </View>
        </View>
      );
    } else if (isReal && pct !== null) {
      resultShown = true;
      body = (
        <View style={styles.center}>
          <View style={[styles.resultCard, showCompare && { paddingVertical: SP.xl }]}>
            <View style={[styles.cardBlob, { backgroundColor: bg }]} />
            <Sparkles key={filter + 'r'} color={fg} />
            <View style={[styles.badge, styles.badgeLive]}>
              <View style={styles.badgeDot} />
              <Text style={[styles.badgeText, styles.badgeTextLive]}>{ratio?.basis === 'hour' ? tx.thisHour : tx.live}</Text>
            </View>
            <CountUp value={pct} color={fg} lang={lang} />
            <Text style={styles.line}>{shareLine}</Text>
            {pickPoints && !showCompare ? (
              <Text style={styles.pickPoints}>
                {lang === 'tr' ? '🎯 +5 puan · günün ilk anı' : '🎯 +5 points · first moment today'}
              </Text>
            ) : null}
            {others && !showCompare ? (
              <OthersPill data={others} fg={fg} bg={bg} lang={lang} onPress={openOthers} />
            ) : null}
            <View style={[styles.peopleRow, (showCompare || !!others) && { display: 'none' }]}>
              <View style={styles.avatarStack}>
                {[PALETTE.amber, PALETTE.indigo, PALETTE.teal].map((c, i) => (
                  <View
                    key={i}
                    style={[styles.avatar, { backgroundColor: c.bg, marginLeft: i === 0 ? 0 : -8 }]}
                  >
                    <Ionicons name="person" size={12} color={c.fg} />
                  </View>
                ))}
              </View>
              <Text style={styles.peopleText}>{ratio?.basis === 'hour' ? tx.amongHour : tx.amongUsers}</Text>
            </View>
            {showCompare ? (
              <GuessCompare key={selected.id + '-' + guess} guess={guess} pct={pct} fg={fg} bg={bg} lang={lang} />
            ) : null}
            {others && showCompare ? (
              <Pressable onPress={openOthers} hitSlop={8} style={os.link} accessibilityRole="button">
                <Text style={[os.linkText, { color: fg }]}>
                  👀{' '}
                  {others.mood
                    ? lang === 'tr'
                      ? 'Diğerleri nasıl?'
                      : 'How are others?'
                    : lang === 'tr'
                      ? 'Diğerleri ne yapıyor?'
                      : 'What are others doing?'}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={fg} />
              </Pressable>
            ) : null}
          </View>
        </View>
      );
    } else if (filter === 'campus') {
      // Kampüste yeterli kişi yok: mesaj + davet
      noData = true;
      body = (
        <View style={styles.center}>
          <View style={styles.resultCard}>
            <View style={[styles.badge, styles.badgeEst]}>
              <Text style={[styles.badgeText, styles.badgeTextEst]} numberOfLines={1}>
                {campus}
              </Text>
            </View>
            <View style={[styles.noDataIcon, { backgroundColor: '#EEF0FF' }]}>
              <LockSimple size={30} color="#3F3BC9" weight="duotone" />
            </View>
            <Text style={styles.noDataTitle}>
              {lang === 'tr' ? 'Kampüsünden henüz yeterli kişi yok' : 'Not enough people from your campus yet'}
            </Text>
            <Text style={styles.note}>
              {lang === 'tr'
                ? 'Kampüsünden yeterli kişi gelince oran burada açılacak. Arkadaşlarını davet et, ilk görenlerden ol.'
                : "Once enough people from your campus join, the percentage will unlock here. Invite your friends and be among the first to see it."}
            </Text>
            <Pressable style={styles.inviteBtn} onPress={inviteCampus} accessibilityRole="button">
              <Text style={styles.inviteText}>{lang === 'tr' ? 'Kampüsünü davet et' : 'Invite your campus'}</Text>
            </Pressable>
          </View>
        </View>
      );
    } else if (filter !== 'world' && value) {
      // 1.5.6: yaş / şehir / cinsiyet / ülke grubunda yeterli kişi yok: gruba özel mesaj,
      // boş bırakmak yerine herkesin ne yaptığına yönlendir
      noData = true;
      const groupName =
        filter === 'country' ? countryLabel(value, lang) : filter === 'gender' ? genderLabel(value, lang) : String(value);
      const title =
        lang === 'tr'
          ? filter === 'age'
            ? `${groupName} yaşta henüz yeterli kişi yok`
            : `${groupName}: henüz yeterli kişi yok`
          : filter === 'age'
            ? `Not enough people aged ${groupName} yet`
            : `${groupName}: not enough people yet`;
      body = (
        <View style={styles.center}>
          <View style={styles.resultCard}>
            <View style={[styles.badge, styles.badgeEst]}>
              <Text style={[styles.badgeText, styles.badgeTextEst]}>{tx.noData}</Text>
            </View>
            <View style={[styles.noDataIcon, { backgroundColor: bg }]}>
              <UsersThree size={32} color={fg} weight="duotone" />
            </View>
            <Text style={[styles.noDataTitle, { textAlign: 'center' }]}>{title}</Text>
            <Text style={styles.note}>
              {lang === 'tr'
                ? 'Bu grupta 8 kişi olunca oran burada açılacak. O zamana kadar herkesin ne yaptığına bakabilirsin.'
                : "The percentage unlocks here once 8 people from this group are active. Until then, see what everyone's doing."}
            </Text>
            {others ? (
              <Pressable style={styles.inviteBtn} onPress={openOthers} accessibilityRole="button">
                <Text style={styles.inviteText}>{lang === 'tr' ? '👀 Diğerleri ne yapıyor?' : "👀 What's everyone doing?"}</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.inviteBtn} onPress={() => setFilter('world')} accessibilityRole="button">
                <Text style={styles.inviteText}>{lang === 'tr' ? 'Herkesin oranını gör' : "See everyone's rate"}</Text>
              </Pressable>
            )}
          </View>
        </View>
      );
    } else {
      noData = true;
      body = (
        <View style={styles.center}>
          <View style={styles.resultCard}>
            <View style={[styles.badge, styles.badgeEst]}>
              <Text style={[styles.badgeText, styles.badgeTextEst]}>{tx.noData}</Text>
            </View>
            <View style={[styles.noDataIcon, { backgroundColor: bg }]}>
              <UsersThree size={32} color={fg} weight="duotone" />
            </View>
            <Text style={styles.noDataTitle}>
              {isNight()
                ? lang === 'tr'
                  ? 'Gece sakin'
                  : 'The night is quiet'
                : lang === 'tr'
                  ? 'İlklerdensin 🌅'
                  : "You're one of the first 🌅"}
            </Text>
            <Text style={styles.note}>
              {isNight()
                ? lang === 'tr'
                  ? 'Bu saatte uyanık olanlar azınlıkta. Ortalık kalabalıklaştıkça oranın burada belirecek.'
                  : "Few people are awake right now. Your ratio will appear here as things get busier."
                : lang === 'tr'
                  ? 'Bugün bu anı henüz az kişi seçti. Şu an en kalabalık yer Günün Sorusu.'
                  : "Only a few people picked this today. Right now the busiest place is the Question of the Day."}
            </Text>
            {/* 1.6.0: az kişi varken kalabalık olan yere, Günün Sorusu'na yönlendir */}
            {pollsVisible(lang) ? (
              <Pressable
                style={styles.inviteBtn}
                onPress={() => {
                  tap(true);
                  goHome();
                  setTab('polls');
                }}
                accessibilityRole="button"
              >
                <Text style={styles.inviteText}>{lang === 'tr' ? "Günün Sorusu'nu cevapla →" : 'Answer the Question of the Day →'}</Text>
              </Pressable>
            ) : null}
            {guess !== null && filter === 'world' ? (
              <Text style={[styles.note, { color: SOFT }]}>
                {lang === 'tr'
                  ? `Tahminin: ${bucketLabel(guess, lang)}. Yeterli kişi toplanınca burada karşılaştıracağız.`
                  : `Your guess: ${bucketLabel(guess, lang)}. We'll compare it here once enough people join.`}
              </Text>
            ) : null}
          </View>
        </View>
      );
    }


    sharePct.current = resultShown && typeof pct === 'number' ? pct : null;
    const story: Story | null = selected
      ? buildStory({
          activityId: selected.id,
          lang,
          pct: resultShown ? pct : null,
          filter,
          value:
            filter === 'world'
              ? null
              : campusFallback
                ? lang === 'tr'
                  ? 'Üniversite'
                  : 'university'
                : (value as string | null | undefined),
        })
      : null;

    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: bg }]}>
        <StatusBar style="dark" />
        <FadeIn style={styles.resultContainer}>
          <View style={styles.topRow}>
            <Pressable
              style={styles.backBtn}
              onPress={() => {
                tap();
                goHome();
              }}
            >
              <Ionicons name="arrow-back" size={20} color={INK} />
            </Pressable>
            <View style={styles.chip}>
              <ActivityIcon activity={selected} size={30} iconSize={18} />
              <Text style={styles.chipText} numberOfLines={1}>
                {activityName(selected.id, lang)}
              </Text>
            </View>
          </View>

          <FilterSegment
            filters={visibleFilters}
            active={filter}
            fg={fg}
            bg={bg}
            profile={fullProfile}
            consent={consent}
            lang={lang}
            hint={filterHint}
            onChoose={chooseFilter}
          />

          {needsProfile && consent && value && !editing && filter !== 'campus' ? (
            <Pressable onPress={() => setEditing(true)}>
              <Text style={[styles.editLink, { color: fg }]}>
                {filter === 'country'
                  ? countryLabel(value, lang)
                  : filter === 'gender'
                    ? genderLabel(value, lang)
                    : value}{' '}
                · {tx.change}
              </Text>
            </Pressable>
          ) : null}

          {picking ? (
            <View style={styles.resultMiddle}>{body}</View>
          ) : (
            <FadeScroll bg={bg}>
              {body}
              {/* 1.6.8d: anın küçük yardımcısı oran kartının hemen altında, tek satır (öneri / tarif / izlediğin / dinlediğin) */}
              {/* 1.6.9i: canlı hareket: son 15 dakikada aynı anı seçenler */}
              {!picking && (resultShown || noData) && !ratioError ? <MomentRecent activityId={selected.id} lang={lang} style={{ marginTop: SP.md }} /> : null}
              {!picking && (resultShown || noData) && !ratioError ? <FamiliarFaces activityId={selected.id} lang={lang} style={{ marginTop: SP.sm }} /> : null}
              {/* 1.6.9k: akşamları yarına söz */}
              {!picking && (resultShown || noData) && !ratioError && !firstSession ? (
                <PromiseSetCard activityId={selected.id} options={sortedActivities.filter((x) => !x.mood).slice(0, 6).map((x) => x.id)} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.9j: arkadaşın da şu an aynı andaysa */}
              {!picking && (resultShown || noData) && !ratioError ? <FriendSameCard activityId={selected.id} lang={lang} style={{ marginTop: SP.md }} /> : null}
              {/* 1.6.9e: pasif anda (P grubu) kart oran kartının hemen altında; öneri kartının yerini alır */}
              {!picking && (resultShown || noData) && !ratioError && passiveOn ? (
                <PassiveCard activityId={selected.id} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {!picking && (resultShown || noData) && !ratioError && !passiveOn && !firstSession ? (
                <MomentExtras activityId={selected.id} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.6k: bildirim izni A/B, B grubu: oran kartının hemen altında küçük izin kartı */}
              {!picking && (resultShown || noData) && !ratioError ? <NotifPickCard lang={lang} style={{ marginTop: SP.md }} /> : null}
              {/* 1.6.0: tepki kutusu ve alt soru / yaş / özet kartı, oran kartının hemen altında (sıra sunucudan) */}
              {!picking && (resultShown || noData) && !ratioError ? (
                <OptionalSlot
                  activityId={selected.id}
                  mood={!!selected.mood}
                  lang={lang}
                  renderExtra={(onDone) => (
                    <ResultExtraCard
                      activityId={selected.id}
                      lang={lang}
                      age={consent ? profile.age : undefined}
                      segment={segmentOf(me)}
                      bottomInset={insets.bottom}
                      onAge={ageFromCard}
                      onSegment={segmentFromCard}
                      onSubAnswered={onDone}
                    />
                  )}
                />
              ) : null}
              {/* 1.6.4x: açık davet: bu anda arkadaşlık teklifi gönderen biri varsa */}
              {!picking && (resultShown || noData) && !ratioError ? (
                <OpenInviteCard activityId={selected.id} activityName={activityName(selected.id, lang)} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.5g: yeni gelen için ilk arkadaş adayları (ilk 48 saat) */}
              {!picking && (resultShown || noData) && !ratioError ? (
                <FirstFriendCard activityId={selected.id} activityName={activityName(selected.id, lang)} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.9y: Birlikte oturumları (ders, kitap, evden çalışma, spor, maç, telefonu bırakalım) */}
              {!picking && (resultShown || noData) && !ratioError && kindForActivity(selected.id) ? (
                <TogetherCard key={`tg-${selected.id}`} kind={kindForActivity(selected.id)!} lang={lang} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.9w: sana benzeyenler: günlük anları benzeyen kişiler, karşılıklı kabulle arkadaşlık */}
              {!picking && (resultShown || noData) && !ratioError && FRIENDS_TAB_ENABLED ? (
                <SimilarPeople mode="strip" lang={lang} reloadKey={selected.id} style={{ marginTop: SP.md }} />
              ) : null}
              {/* 1.6.5w: anda rakip bul: sonuç ekranının en altında, tek satır (alt soruların ve an seçiminin önüne geçmesin) */}
              {!picking && (resultShown || noData) && !ratioError && !passiveOn && !firstSession ? <RandomFindCard compact lang={lang} style={{ marginTop: SP.md }} /> : null}
            </FadeScroll>
          )}


          {/* Selam: kaydırma alanının dışında, her ekran boyunda görünür kalsın */}
          {!picking && (resultShown || noData) && !ratioError ? (
            <SelamCard activityId={selected.id} fg={fg} bg={bg} lang={lang} />
          ) : null}

          {/* Sayaç + hatırlatma tek kutuda; butonlar yan yana (oran kartı sıkışmasın) */}
          {TESTER ? (
            <View style={styles.timerBox}>
              <Text style={styles.timerText} numberOfLines={1}>
                {lang === 'tr'
                  ? `⏱ ${activityName(selected.id, lang)} · ${Math.max(1, Math.floor(elapsed / 60000))} dk'dır bu andasın`
                  : `⏱ ${activityName(selected.id, lang)} · ${Math.max(1, Math.floor(elapsed / 60000))} min in this moment`}
              </Text>
            </View>
          ) : (
          <View style={styles.timerBox}>
            <View style={styles.timerLabels}>
              <Text style={styles.timerText}>
                {lang === 'tr' ? `${Math.max(1, remainingMin)} dk sonra tekrar seçebilirsin` : `Pick again in ${Math.max(1, remainingMin)} min`}
              </Text>
              <Text style={styles.timerText}>{lang === 'tr' ? `${Math.round(sessMs / 60000)} dk` : `${Math.round(sessMs / 60000)} min`}</Text>
            </View>
            <View style={styles.timerTrack}>
              <View
                style={[
                  styles.timerFill,
                  { width: `${Math.max(0, Math.min(100, 100 - (elapsed / sessMs) * 100))}%`, backgroundColor: fg },
                ]}
              />
            </View>
          </View>
          )}

          <View style={[styles.buttonsRow, TESTER && { marginBottom: TAB_BAR_HEIGHT + 8 }]}>
            {resultShown || noData ? (
              <View ref={shareBtnRef} collapsable={false} style={{ flex: 1.6 }}>
                <Pressable
                  style={[styles.primaryAction, { backgroundColor: fg }]}
                  onPress={openSharePreview}
                  accessibilityLabel={selected.mood ? tx.shareMood : tx.shareActivity}
                >
                  <Ionicons name="share-social-outline" size={18} color="#ffffff" />
                  <Text style={styles.primaryActionText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {lang === 'tr' ? 'Arkadaşınla paylaş' : 'Share with a friend'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {TESTER ? (
              <Pressable
                style={[styles.secondaryAction, { flex: 1 }]}
                onPress={() => {
                  tap();
                  goHome();
                }}
                accessibilityLabel={lang === 'tr' ? 'Yeni an seç' : 'Pick a new moment'}
              >
                <Ionicons name="refresh" size={17} color={INK} />
                <Text style={styles.buttonText} numberOfLines={1}>
                  {lang === 'tr' ? 'Yeni an' : 'New moment'}
                </Text>
              </Pressable>
            ) : inGrace() ? (
              <Pressable
                style={[styles.secondaryAction, { flex: 1 }]}
                onPress={() => {
                  tap();
                  changeActivity();
                }}
                accessibilityLabel={selected.mood ? tx.changeMood : tx.changeActivity}
              >
                <Ionicons name="refresh" size={17} color={INK} />
                <Text style={styles.buttonText} numberOfLines={1}>
                  {lang === 'tr' ? 'Değiştir' : 'Change'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.secondaryAction, { flex: 1 }]}
                onPress={() => {
                  tap();
                  goHome();
                }}
                accessibilityLabel={lang === 'tr' ? 'Ana ekrana dön' : 'Back to home'}
              >
                <Ionicons name="home-outline" size={17} color={INK} />
                <Text style={styles.buttonText} numberOfLines={1}>
                  {lang === 'tr' ? 'Ana ekran' : 'Home'}
                </Text>
              </Pressable>
            )}
          </View>
        </FadeIn>
        {/* 1.6.5u: an seçince 2 sn sonra üstte "rakip bekliyor / rakip bul" bilgi kartı (her seçimde bir kez) */}
        {!picking && (resultShown || noData) && !ratioError ? <RandomToast key={`rt:${lock?.startedAt ?? 0}`} onceKey={`rt:${lock?.startedAt ?? 0}`} lang={lang} /> : null}
        {/* 1.6.6n: biri rakip bekliyorsa uygulamayı açan herkese (bugün an seçmişse) bir kez teklif */}
        {!picking ? <RandomToast key="rt:open" onceKey={OPEN_TOAST_KEY} needWaiting delay={3000} lang={lang} /> : null}
        {/* 1.6.6n: davetle gelen yeni kullanıcı: kod panoda varsa "X seni çağırdı", yoksa "Seni bir arkadaşın mı çağırdı?" */}
        <InviteJoinStep lang={lang} />

        <OthersSheet visible={othersOpen} data={others} lang={lang} onClose={() => setOthersOpen(false)} />

        {(resultShown || noData) && story ? (
          <>
            <StoryCard innerRef={shareRef} story={story} code={storyCode} />
            <SharePreviewSheet
              visible={sharePreviewOpen}
              story={story}
              fg={fg}
              bg={bg}
              lang={lang}
              hint={
                me.displayName
                  ? lang === 'tr'
                    ? 'Davet bağlantın mesajın içinde gider: katılan her arkadaş için ikinize de 30 puan. Hikâyede bağlantı kopyalanır, link etiketine yapıştır.'
                    : 'Your invite link goes inside the message: 30 points for both of you for every friend who joins. For stories the link is copied; paste it into a link sticker.'
                  : lang === 'tr'
                    ? 'Bağlantı mesajın içinde gider. Arkadaşlar sekmesinde adını yazarsan katılan her arkadaş için ikinize de 30 puan.'
                    : 'The link goes inside the message. Add your name in the Friends tab to get 30 points each for every friend who joins.'
              }
              bonus={shareBonusOpen}
              code={storyCode}
              onMessage={shareMessage}
              cancelLabel={tx.cancel}
              onShare={shareStory}
              onStatus={shareStatus}
              onClose={() => setSharePreviewOpen(false)}
              onDismiss={() => setTimeout(openShareSheet, 150)}
            />
          </>
        ) : null}

        {notifPrompt ? (
          <NotifSheet
            lang={lang}
            activityLabel={selected ? activityName(selected.id, lang) : null}
            onAccept={acceptNotifications}
            onDecline={declineNotifications}
          />
        ) : null}

        {statusTip ? (
          <View style={styles.statusTip} pointerEvents="none">
            <Text style={styles.statusTipTitle}>{lang === 'tr' ? "WhatsApp'ı seç, en üstte \"Durumum\"a dokun" : 'Pick WhatsApp, then tap "My status"'}</Text>
            <Text style={styles.statusTipText}>{lang === 'tr' ? 'Davet linkin kopyalandı: açıklamaya yapıştır, katılan her arkadaş için ikinize de 30 puan.' : 'Your invite link is copied: paste it as the caption.'}</Text>
          </View>
        ) : null}
        <ShareTipOverlay
          rect={resultShown || noData ? shareTipRect : null}
          fg={fg}
          label={selected.mood ? tx.shareMood : tx.shareActivity}
          lang={lang}
          variant={shareTipVariant}
          bonus={shareTipBonus}
          onClose={closeShareTip}
          onShare={() => {
            if (shareTipVariant === 'support') track('support_sheet_share', {});
            // İpucu penceresi tamamen kapanmadan paylaşım paneli açılırsa iOS paneli göstermiyor; kısa bekleme
            setShareTipRect(null);
            setTimeout(openSharePreview, 450);
          }}
        />
        {TESTER ? tabBar : null}
      </SafeAreaView>
    );
  }

  const showDashboardEntry = activeCount !== null && activeCount >= DASHBOARD_THRESHOLD;
  // 164c: "106 dk önce" yerine "1 sa 46 dk önce"
  const agoText = (ms: number) => {
    const m = Math.max(1, Math.floor(ms / 60000));
    if (m < 60) return lang === 'tr' ? `${m} dk önce` : `${m} min ago`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (lang === 'tr') return r ? `${h} sa ${r} dk önce` : `${h} sa önce`;
    return r ? `${h} h ${r} min ago` : `${h} h ago`;
  };
  const mainActivities = sortedActivities.filter((a) => !a.mood);
  // 1.6.3w: seçili an önerilerde tekrar çıkmasın (yerine sıradaki gelir)
  const curActId = lock && lockActive() ? lock.id : null;
  const topThree = mainActivities.filter((a) => a.id !== curActId).slice(0, 3);
  // 1.6.9i: hızlı ilk an (Q grubu, henüz an seçilmemişken): ilk 5 an öne, gerisi "Tüm anlar" altında
  // 1.6.3b: hızlı ilk an denemesi kapatıldı. Android'de "Tüm anlar"a basınca üst satırdaki kartlar eski (iki sütunluk)
  // genişlikte kalıp taşıyordu, ilk açılış da iPhone'dakinden farklı görünüyordu. Artık herkes tam ekranı görür.
  const quickMode = false && quickAb === 'Q' && history.length === 0 && !showAllActs;
  const quickFive = mainActivities.slice(0, 5);
  const moods = sortedActivities.filter((a) => a.mood);
  const showHeroCount = activeCount !== null && activeCount >= HERO_COUNT_THRESHOLD;
  const part = dayPart(lang);
  const night = isNight(new Date(now));
  const streak = computeStreak(history);
  const lockVisible = !!lock && lockActive() && !!ACTIVITIES_BY_ID[lock.id];
  // 164c: "Bu saatte" kartlarında çıkan anlar aşağıdaki gruplarda tekrar etmez
  const topIds = new Set(topThree.map((a) => a.id));
  // 1.6.4t: Uyuyorum seçtiysen kart uyanış saatine kadar kalır (yeni an seçince biter)
  const lastPick = history.length ? history[history.length - 1] : null;
  const sleepShow =
    !!sleepUntil && sleepUntil > now && !!ACTIVITIES_BY_ID.sleep && lastPick?.id === 'sleep' && sleepUntil - lastPick.at < 13 * 3600 * 1000;
  const cardVisible = lockVisible || sleepShow;
  const cardId = lockVisible ? lock!.id : 'sleep';
  const wakeHHMM = sleepUntil
    ? `${String(new Date(sleepUntil).getHours()).padStart(2, '0')}:${String(new Date(sleepUntil).getMinutes()).padStart(2, '0')}`
    : '';
  const lockLeft = lock ? Math.max(1, Math.ceil((lockMsFor(lock.id) - (Date.now() - lock.startedAt)) / 60000)) : 0;
  const lockAlertSet = !!lock && lockAlertFor === lock.startedAt;

  // ---- Alt menü ----
  const tabBottomSpace = TAB_BAR_HEIGHT + insets.bottom + SP.xxl;

  if (tab === 'me' && meBadges) {
    return (
      <View style={styles.homeRoot}>
        <BadgesTab lang={lang} topInset={insets.top} bottomSpace={tabBottomSpace} onOpenPolls={() => switchTab('polls')} onBack={() => setMeBadges(false)} />
        {tabBar}
      </View>
    );
  }

  if (tab === 'me') {
    const canReset =
      consent || history.length > 0 || Object.values(profile).some(Boolean) || Object.values(me).some(Boolean);
    return (
      <View style={styles.homeRoot}>
        <MeTab
          lang={lang}
          me={me}
          onMeChange={updateMe}
          profile={profile}
          onProfileChange={updateProfileFromMe}
          cities={CITIES}
          ageRanges={AGE_RANGES}
          streak={streak}
          canReset={canReset}
          friendsSetup={friendsSetup}
          onReset={resetAll}
          onLangChange={changeLanguage}
          dailyMomentOn={dailyMomentOn}
          onDailyMomentChange={toggleDailyMoment}
          reminderOn={endNotify}
          onReminderChange={toggleReminderFromSettings}
          privacyUrl={PRIVACY_URLS[lang]}
          topInset={insets.top}
          bottomSpace={tabBottomSpace}
          onOpenBadges={pollsVisible(lang) ? () => setMeBadges(true) : undefined}
          weekHistory={history}
        />
        {tabBar}
      </View>
    );
  }

  // 1.6.0: Rozetler sekmesi Mesaj kutusunun içine taşındı (eski 'badges' de buraya gelir)
  if (tab === 'inbox' || tab === 'badges') {
    return (
      <View style={styles.homeRoot}>
        <InboxTab
          lang={lang}
          topInset={insets.top}
          bottomSpace={tabBottomSpace}
          showBadges={false}
          onOpenNow={() => switchTab('now')}
          onOpenPolls={() => switchTab('polls')}
          bottomInset={insets.bottom}
          myActivityId={lock && Date.now() - lock.startedAt < lockMsFor(lock.id) ? lock.id : null}
          activityInfo={activityInfo}
          onPickActivity={(id) => {
            const a = ACTIVITIES_BY_ID[id];
            if (!a) return;
            setTab('now');
            setTimeout(() => selectActivity(a), 200);
          }}
          onOpenFriends={FRIENDS_TAB_ENABLED ? () => switchTab('friends') : undefined}
          onOpenMe={() => switchTab('me')}
        />
        {tabBar}
      </View>
    );
  }

  // 1.6.5d: OK mu NOK mu sekmesi (Mesajlar ile Anketler arasında)
  if (tab === 'oknok') {
    return (
      <View style={styles.homeRoot}>
        <OkNokTab lang={lang} topInset={insets.top} bottomSpace={tabBottomSpace} />
        {tabBar}
      </View>
    );
  }

  if (tab === 'polls' && pollsVisible(lang)) {
    return (
      <View style={styles.homeRoot}>
        <PollsTab lang={lang} topInset={insets.top} bottomSpace={tabBottomSpace} onOpenMe={() => switchTab('me')} />
        {/* 1.5.4 (26): yeni kullanıcıya Anketler'e ilk girişte hoş geldin puanı */}
        <WelcomePointsHost lang={lang} streak={computeStreak(history)} />
        {tabBar}
      </View>
    );
  }

  if (tab === 'friends' && FRIENDS_TAB_ENABLED) {
    return (
      <View style={styles.homeRoot}>
        <FriendsTab
          lang={lang}
          topInset={insets.top}
          bottomSpace={tabBottomSpace}
          bottomInset={insets.bottom}
          me={me}
          onMeChange={updateMe}
          myActivityId={lock && Date.now() - lock.startedAt < lockMsFor(lock.id) ? lock.id : null}
          activityInfo={activityInfo}
          onPickActivity={(id) => {
            // 1.6.4: "Birlikte yapalım"a evet: o anı seç
            const a = ACTIVITIES_BY_ID[id];
            if (!a) return;
            setTab('now');
            setTimeout(() => selectActivity(a), 200);
          }}
          onOpenMe={() => switchTab('me')}
          onGoNow={() => switchTab('now')}
        />
        {tabBar}
      </View>
    );
  }

  return (
    <View style={styles.homeRoot}>
      <StatusBar style={homeScrolled ? 'dark' : 'light'} />
      <FadeIn style={{ flex: 1 }}>
        <ScrollView
          ref={homeScrollRef}
          contentContainerStyle={{ paddingBottom: tabBottomSpace }}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={32}
          onScroll={(e) => {
            const past = heroH.current > 0 && e.nativeEvent.contentOffset.y > heroH.current - insets.top;
            if (past !== homeScrolled) setHomeScrolled(past);
          }}
        >
          <View
            style={[styles.hero, { paddingTop: insets.top + SP.sm }]}
            onLayout={(e) => {
              heroH.current = e.nativeEvent.layout.height;
            }}
          >
            {/* 1.6.3w: dekoratif insan ikonları kaldırıldı */}
            <View style={styles.heroLiveRow}>
              {showHeroCount ? (
                <>
                  <View style={styles.liveDot} />
                  <Text style={[styles.heroLive, { flexShrink: 1 }]} numberOfLines={1}>
                    {tx.heroCount(formatCount(activeCount!, lang))}
                  </Text>
                </>
              ) : (
                <>
                  <Ionicons name={part.icon} size={14} color={part.color} />
                  <Text style={[styles.heroLive, { flexShrink: 1 }]} numberOfLines={1}>
                    {part.text}
                  </Text>
                </>
              )}
              {/* 1.6.3w: hava aynı satırda: "Perşembe akşamı · İstanbul 10°" */}
              <WeatherLine lang={lang} mode="inline" />
              {/* 1.5.2: uygulamayı paylaş — satırın sağ ucunda, başlığın üstüne binmez */}
              {/* 164c: durum kartında kendi paylaş düğmesi varken üstteki gizlenir (tek paylaş) */}
              {!(cardVisible && lock) ? (
                <Pressable
                  onPress={shareApp}
                  hitSlop={10}
                  style={({ pressed }) => [styles.heroShare, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityLabel={lang === 'tr' ? "Şu An'ı paylaş" : 'Share Şu An'}
                >
                  <Ionicons name="share-outline" size={16} color="#ffffff" />
                </Pressable>
              ) : null}
              {/* 1.6.4u: Ben sağ üstte */}
              <View style={{ marginLeft: 8, zIndex: 2 }}>
                <ProfileButton lang={lang} light onPress={() => switchTab('me')} />
              </View>
            </View>
            {/* 1.6.3w: başlık küçük ve tek: "Şu an ne yapıyorsun?" (vurgu yok) */}
            <Text style={[styles.heroTitle, hs.heroTitleSmall]}>{lang === 'tr' ? 'Şu an ne yapıyorsun?' : 'What are you up to right now?'}</Text>
            {/* 1.6.3v: "şu an en çok" satırı sade ana ekranda kaldırıldı (sonuç ekranında var) */}
            {/* 1.6.3w: hava önerisi (günde bir kez, en fazla 2 satır); hava satırı üstte */}
            <WeatherLine lang={lang} mode="tip" />
            {/* 1.6.3v: Günün Anı / seri / selam / puan hapları kaldırıldı (profil ve rozetlerde) */}
            <PredictionWeeklyHost lang={lang} />
            <PointsMomentHost lang={lang} streak={streak} />
            <TogetherRoomHost lang={lang} />
            <ZamanHost lang={lang} />
            {/* 1.6.3z: genel davet penceresi kaldırıldı (240 gösterim, 12 evet); davet artık doğru anlarda çıkar */}
          </View>

          <View style={styles.homeBody}>
            {cardVisible ? (
              <PressableScale
                wrapStyle={{ marginTop: SP.lg }}
                style={hs.lockCard}
                onPress={() => {
                  if (lock) reopenMoment(lock);
                }}
              >
                <ActivityIcon activity={ACTIVITIES_BY_ID[cardId]} size={32} iconSize={17} />
                <View style={{ flex: 1 }}>
                  {/* 1.6.3w: "Durumun · 47 dk önce" */}
                  <Text style={hs.lockKicker} numberOfLines={1}>
                    {lang === 'tr' ? 'Durumun' : 'Your status'}
                    {lockVisible && lock ? ` · ${agoText(Date.now() - lock.startedAt)}` : ''}
                  </Text>
                  <Text style={hs.lockTitle} numberOfLines={1}>
                    {activityName(cardId, lang)}
                  </Text>
                </View>
                {cardId === 'sleep' && sleepShow ? (
                  <View style={hs.lockTime}>
                    <Ionicons name="sunny-outline" size={13} color={SOFT} />
                    <Text style={hs.lockTimeText}>{lang === 'tr' ? `uyanış ${wakeHHMM}` : `up at ${wakeHHMM}`}</Text>
                  </View>
                ) : null}
                {/* 1.6.3w: görünür "Değiştir": düzeltme süresindeyse listeye götürür, değilse yeni anın ne zaman açılacağını söyler */}
                {lockVisible ? (
                  <Pressable
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={lang === 'tr' ? 'Durumunu değiştir' : 'Change your status'}
                    style={({ pressed }) => [hs.changeBtn, pressed && { opacity: 0.7 }]}
                    onPress={() => {
                      tap(true);
                      // An seçimiyle aynı kural: ekip hesabında kilit yok, diğerlerinde ilk 2 dk düzeltme hakkı
                      const canChange = TESTER || inGrace();
                      track('status_change_tap', { grace: canChange });
                      if (canChange) homeScrollRef.current?.scrollTo({ y: Math.max(0, heroH.current + catalogY.current - 8), animated: true });
                      else setLockNotice(true);
                    }}
                  >
                    <Text style={hs.changeText}>{lang === 'tr' ? 'Değiştir' : 'Change'}</Text>
                  </Pressable>
                ) : null}
                {lock ? (
                  <Pressable
                    hitSlop={8}
                    accessibilityLabel={lang === 'tr' ? 'Anını paylaş' : 'Share your moment'}
                    style={hs.lockShare}
                    onPress={() => {
                      setPendingShare(true);
                      reopenMoment(lock);
                    }}
                  >
                    <Ionicons name="share-outline" size={17} color={ACTIVITIES_BY_ID[cardId].fg} />
                  </Pressable>
                ) : null}
              </PressableScale>
            ) : null}


            <Modal
              visible={lockNotice && lockVisible}
              transparent
              animationType="fade"
              onRequestClose={() => setLockNotice(false)}
              statusBarTranslucent
            >
              <Pressable style={hs.noticeBackdrop} onPress={() => setLockNotice(false)}>
                <Pressable style={hs.noticeCard} onPress={() => {}}>
                  {lockVisible ? (
                    <>
                      <ActivityIcon activity={ACTIVITIES_BY_ID[lock!.id]} size={44} iconSize={22} />
                      <Text style={hs.noticeTitle}>
                        {lang === 'tr' ? `${Math.round(lockMsFor(lock!.id) / 60000)} dakikada bir an` : `One moment every ${Math.round(lockMsFor(lock!.id) / 60000)} min`}
                      </Text>
                      <Text style={hs.noticeText}>
                        {lang === 'tr'
                          ? `Şu an "${activityName(lock!.id, lang)}" anındasın. Yeni bir an seçmek için ${lockLeft} dk kaldı.`
                          : `You're in your "${activityName(lock!.id, lang)}" moment. A new one opens in ${lockLeft} min.`}
                      </Text>
                      <View style={hs.noticeButtons}>
                        <Pressable
                          style={hs.noticeGhost}
                          onPress={() => {
                            tap(true);
                            setLockNotice(false);
                          }}
                        >
                          <Text style={hs.noticeGhostText}>{lang === 'tr' ? 'Tamam' : 'OK'}</Text>
                        </Pressable>
                        <Pressable
                          style={[hs.noticePrimary, { backgroundColor: ACTIVITIES_BY_ID[lock!.id].fg }]}
                          onPress={() => {
                            setLockNotice(false);
                            reopenMoment(lock!);
                          }}
                        >
                          <Text style={hs.noticePrimaryText}>{lang === 'tr' ? 'Anıma dön' : 'My moment'}</Text>
                        </Pressable>
                      </View>
                    </>
                  ) : null}
                </Pressable>
              </Pressable>
            </Modal>


            {/* 1.6.3v: ızgaranın üstünde en fazla tek kart (öncelik sırasıyla; ilk dolu olan gösterilir) */}
            {tab === 'now' && !selected && !dashboardOpen ? (
              <OneSlot>
                {/* 1.6.9k: dün verilen söz zamanı geldiyse · 164b: en üstte (zamanı sınırlı; söz verenlerin yarısından azı görüyordu) */}
                <PromiseDueCard
                  key="promise"
                  lang={lang}
                  style={{ marginTop: SP.md }}
                  onKept={(id) => {
                    const a = ACTIVITIES_BY_ID[id];
                    if (a) selectActivity(a);
                  }}
                />
                {/* 1.6.0b: Mesaj kutusunda yeni bir şey varsa "Sen yokken" kartı (selam satırı bu karta katılır) */}
                <HomeInboxCard
                  key="inbox"
                  lang={lang}
                  active={tab === 'now' && !selected && !dashboardOpen}
                  onOpen={() => switchTab('inbox')}
                  onVisible={setInboxCardOn}
                  style={{ marginTop: SP.md }}
                />
                {/* 1.6.0: mağazada daha yeni sürüm varsa (sunucudan) */}
                <UpdateCard key="update" lang={lang} catalogVer={catalogVer} style={{ marginTop: SP.md }} />
                {/* 1.6.9p: arkadaşın "Şu an ne yapıyorsun?" diye sorduysa */}
                <AskIncomingCard
                  key="ask"
                  lang={lang}
                  activeId={lockVisible ? lock!.id : null}
                  activeMinAgo={lockVisible ? Math.max(1, Math.round((Date.now() - lock!.startedAt) / 60000)) : null}
                  onPickRequest={() => homeScrollRef.current?.scrollTo({ y: Math.max(0, heroH.current + 160), animated: true })}
                  style={{ marginTop: SP.md }}
                />
                <ZamanBanner key="zaman" lang={lang} style={{ marginTop: SP.md }} />
                <TogetherBanner key="together" lang={lang} style={{ marginTop: SP.md }} />
                <ConnectCard key="connect" lang={lang} active={tab === 'now' && !selected && !dashboardOpen} style={{ marginTop: SP.md }} />
                <FirstFriendCard key="firstfriend" activityId={null} lang={lang} style={{ marginTop: SP.md }} />
                <MissedCard key="missed" lang={lang} style={{ marginTop: SP.md }} />
                <SelamBanner key="selam" lang={lang} active={tab === 'now' && !selected && !dashboardOpen && !inboxCardOn} style={{ marginTop: SP.md }} />
                {/* 1.6.9k: hafta içi akşam "Mesai bitti mi?" · 1.6.3u: bugün "Mesaiden çıktım" seçildiyse sorma */}
                {ACTIVITIES_BY_ID['off_work'] && worker && !history.some((e) => e.id === 'off_work' && dayKey(e.at) === dayKey(Date.now())) ? (
                  <OffWorkCard
                    key="offwork"
                    lang={lang}
                    style={{ marginTop: SP.md }}
                    onPick={() => {
                      const a = ACTIVITIES_BY_ID['off_work'];
                      if (a) selectActivity(a);
                    }}
                  />
                ) : null}
                {/* 1.6.9l: Pazar akşamı "Haftan hazır" */}
                <WeekReadyCard key="week" history={history} lang={lang} style={{ marginTop: SP.md }} onOpen={() => switchTab('me')} />
                {/* 1.6.9j: dünden bağ (bugün henüz an seçilmediyse) */}
                {!lockVisible ? (
                  <YesterdayCard
                    key="yesterday"
                    history={history}
                    lang={lang}
                    style={{ marginTop: SP.md }}
                    onPick={(id) => {
                      const a = ACTIVITIES_BY_ID[id];
                      if (a) selectActivity(a);
                    }}
                  />
                ) : null}
                {resultSeen && !lockVisible ? (
                  <View key="seen" style={hs.seenCard}>
                    <Ionicons name="checkmark-circle" size={26} color="#4F46E5" />
                    <View style={{ flex: 1 }}>
                      <Text style={hs.seenTitle}>
                        {resultSeen === 'answer'
                          ? lang === 'tr'
                            ? 'Cevabın alındı.'
                            : 'Answer saved.'
                          : lang === 'tr'
                            ? 'Sonucu gördün.'
                            : "You've seen the result."}
                      </Text>
                      <Text style={hs.seenText}>
                        {lang === 'tr' ? 'Peki şu an ne yapıyorsun? Aşağıdan seç.' : 'So what are you doing right now? Pick below.'}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {showDashboardEntry ? (
                  <Pressable key="dash" style={styles.dashEntry} onPress={openDashboard}>
                    <View style={styles.dashEntryDot} />
                    <Text style={styles.dashEntryText}>{tx.dashEntry(formatCount(activeCount!, lang))}</Text>
                    <Ionicons name="chevron-forward" size={16} color={LOGO_NAVY} />
                  </Pressable>
                ) : null}
              </OneSlot>
            ) : null}
            {/* 1.6.3w: arkadaşların şu an ne yaptığı + tek dokunuşluk hazır tepki */}
            {FRIENDS_TAB_ENABLED && tab === 'now' && !selected && !dashboardOpen ? (
              <FriendsNowRow
                lang={lang}
                myActivityId={lockVisible ? lock!.id : null}
                onFindFriends={() => switchTab('friends')}
                onOpenFriends={() => switchTab('friends')}
                style={{ marginTop: SP.lg }}
              />
            ) : null}
            {quickMode ? (
              <>
                <View style={[styles.sectionHead, lockVisible && { marginTop: SP.md }]}>
                  <Text style={styles.sectionHeadTitle}>{lang === 'tr' ? 'Şu an ne yapıyorsun?' : 'What are you doing right now?'}</Text>
                  <Text style={styles.sectionHeadSub}>{lang === 'tr' ? 'Şu an en çok seçilenler. Birine dokun, yeter.' : 'Most picked right now. Just tap one.'}</Text>
                </View>
                <View style={styles.grid}>
                  {quickFive.map((a, i) => {
                    const wide = i === quickFive.length - 1 && i % 2 === 0;
                    return (
                      <StaggerIn key={'q-' + a.id} delay={i * 30} style={wide ? styles.cardWrapWide : styles.cardWrap}>
                        <PressableScale
                          wrapStyle={styles.cardPress}
                          style={styles.card}
                          onPress={() => {
                            track('quick_pick', { a: a.id, i });
                            selectActivity(a);
                          }}
                        >
                          <ActivityIcon activity={a} size={32} iconSize={18} />
                          <Text style={styles.name} numberOfLines={2}>
                            {activityName(a.id, lang)}
                          </Text>
                        </PressableScale>
                      </StaggerIn>
                    );
                  })}
                </View>
                <Pressable
                  onPress={() => {
                    track('quick_all', {});
                    setShowAllActs(true);
                  }}
                  style={({ pressed }) => [styles.quickAll, pressed && { opacity: 0.8 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.quickAllText}>{lang === 'tr' ? `Tüm anlar (${ACTIVITIES.length}) ▾` : `All moments (${ACTIVITIES.length}) ▾`}</Text>
                </Pressable>
              </>
            ) : (
            <>
            <View
              style={[styles.sectionHead, lockVisible && { marginTop: SP.md }]}
              onLayout={(e) => {
                catalogY.current = e.nativeEvent.layout.y;
              }}
            >
              <Text style={styles.sectionHeadTitle}>{tx.sectionTop}</Text>
              <Text style={styles.sectionHeadSub}>{tx.sectionTopSub}</Text>
            </View>
            <View style={styles.topRow3}>
              {topThree.map((a, i) => (
                <StaggerIn key={'top-' + a.id} delay={i * 30} style={styles.topCardWrap}>
                  <PressableScale
                    wrapStyle={styles.cardPress}
                    style={[styles.topCard, hs.topCardPlain]}
                    onPress={() => selectActivity(a)}
                  >
                    <ActivityIcon activity={a} size={32} iconSize={18} />
                    {/* 164l: tek kelimelik uzun adlar ("Hazırlanıyorum") harf harf bölünmesin: tek satır, sığmazsa yazı küçülür */}
                    <Text
                      style={[styles.topCardName, isLongWord(activityName(a.id, lang)) && styles.topCardNameSmall]}
                      numberOfLines={activityName(a.id, lang).includes(' ') ? 2 : 1}
                      adjustsFontSizeToFit={!activityName(a.id, lang).includes(' ')}
                      minimumFontScale={0.7}
                    >
                      {activityName(a.id, lang)}
                    </Text>
                  </PressableScale>
                </StaggerIn>
              ))}
            </View>

            {groupsForNow().map((g0, gi) => {
              const g = { ...g0, ids: g0.ids.filter((id) => !!ACTIVITIES_BY_ID[id] && !topIds.has(id)) };
              if (!g.ids.length) return null;
              return (
              <View key={g.id}>
                <Text style={styles.groupTitle}>{(lang === 'tr' ? g.tr : g.en).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US')}</Text>
                <View style={styles.grid}>
                  {g.ids.map((id, i) => {
                    const a = ACTIVITIES_BY_ID[id];
                    if (!a) return null;
                    // Tek kalan son kart satırı tam kaplar (uzun ad da sığar)
                    const wide = i === g.ids.length - 1 && i % 2 === 0;
                    return (
                      <StaggerIn key={a.id} delay={90 + gi * 40 + i * 12} style={wide ? styles.cardWrapWide : styles.cardWrap}>
                        <PressableScale wrapStyle={styles.cardPress} style={styles.card} onPress={() => selectActivity(a)}>
                          <ActivityIcon activity={a} size={32} iconSize={18} />
                          <Text style={styles.name} numberOfLines={2}>
                            {activityName(a.id, lang)}
                          </Text>
                        </PressableScale>
                        {newTag && NEW_ACTIVITY_IDS.includes(a.id) ? (
                          <View style={styles.newTag} pointerEvents="none">
                            <Text style={styles.newTagText}>{lang === 'tr' ? 'yeni' : 'new'}</Text>
                          </View>
                        ) : null}
                      </StaggerIn>
                    );
                  })}
                </View>
              </View>
              );
            })}

            <Text style={[styles.groupTitle, { marginBottom: SP.sm + 2 }]}>{tx.sectionMood.toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US')}</Text>
            <View style={styles.moodRow}>
              {moods.map((a) => {
                const Icon = a.icon;
                return (
                  <PressableScale
                    key={a.id}
                    style={styles.moodChip}
                    onPress={() => selectActivity(a)}
                  >
                    <Icon size={17} color={a.fg} weight="duotone" />
                    <Text style={styles.moodText} numberOfLines={1}>
                      {activityName(a.id, lang)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
            </>
            )}

          </View>
        </ScrollView>
      </FadeIn>
      {homeScrolled ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: '#F7F7F9', opacity: 0.97 }}
        />
      ) : null}
      {friendsTip && FRIENDS_TAB_ENABLED ? (
        <View style={[styles.tipWrap, { bottom: TAB_BAR_HEIGHT + insets.bottom + 6 }]} pointerEvents="box-none">
          <View style={styles.tip} accessibilityRole="alert">
            <Text style={styles.tipTitle}>{lang === 'tr' ? 'Yeni: Arkadaşlar' : 'New: Friends'}</Text>
            <Text style={styles.tipText}>
              {lang === 'tr'
                ? 'Yan yana QR okutarak arkadaş ekle, şu an ne yaptıklarını gör.'
                : "Scan a QR code side by side to add friends and see what they're doing right now."}
            </Text>
            <Pressable style={styles.tipOk} onPress={dismissFriendsTip} hitSlop={8} accessibilityRole="button">
              <Text style={styles.tipOkText}>{lang === 'tr' ? 'Anladım' : 'Got it'}</Text>
            </Pressable>
          </View>
          <View style={styles.tipArrow} />
        </View>
      ) : null}
      {tabBar}
      <WelcomeSheet visible={welcomeOpen} lang={lang} onDone={finishWelcome} />
      {welcomeSchoolOpen && !welcomeOpen ? (
        <WelcomeSchoolPicker lang={lang} onClose={() => setWelcomeSchoolOpen(false)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pickPoints: { fontFamily: 'DMSans_500Medium', fontSize: 12.5, color: '#3F3BC9', marginTop: 6, textAlign: 'center' },
  safe: { flex: 1, backgroundColor: '#F7F7F9' },
  bgDecor: { ...ABS_FILL, overflow: 'hidden' },
  blob: { position: 'absolute', borderRadius: 999 },
  container: { padding: SP.xl, paddingBottom: SP.xxl + SP.xs },
  title: { fontFamily: F.bold, fontSize: FS.xxl, color: INK, marginTop: SP.sm, letterSpacing: -0.5 },
  titleAccent: { color: BRAND },
  subtitle: { fontFamily: F.regular, fontSize: FS.base, color: SOFT, marginTop: SP.xs, marginBottom: SP.lg },
  dashEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EAF1FF',
    borderRadius: 999,
    paddingVertical: SP.sm + 2,
    paddingHorizontal: SP.md,
    marginBottom: SP.lg,
    gap: SP.xs,
  },
  dashEntryDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  dashEntryText: { flex: 1, fontFamily: F.medium, fontSize: FS.sm, color: LOGO_NAVY, marginLeft: SP.xs },
  homeRoot: { flex: 1, backgroundColor: '#F7F7F9' },
  hero: {
    backgroundColor: LOGO_NAVY,
    paddingHorizontal: SP.xl,
    paddingBottom: SP.lg,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    overflow: 'hidden',
  },
  heroPeople: { position: 'absolute', right: -6, bottom: 18, width: 150, height: 124 },
  heroLiveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroShare: {
    marginLeft: 'auto',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#22C55E' },
  heroLive: { fontFamily: F.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.75)' },
  heroTitle: {
    fontFamily: F.bold,
    fontSize: FS.xxl,
    color: '#ffffff',
    lineHeight: 34,
    marginTop: SP.sm,
    letterSpacing: -0.5,
  },
  heroAccent: { color: '#A5B4FC' },
  momentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingVertical: SP.sm,
    paddingHorizontal: SP.md,
    marginTop: SP.lg,
  },
  momentText: { fontFamily: F.medium, fontSize: FS.sm, color: '#ffffff' },
  homeBody: { paddingHorizontal: SP.xl, paddingTop: SP.xs },
  sectionTitle: {
    fontFamily: F.bold,
    fontSize: FS.md,
    color: '#2A2A33',
    marginTop: SP.xl,
    marginBottom: SP.md,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: SP.lg, marginBottom: SP.sm + 2 },
  sectionHeadTitle: { fontFamily: F.bold, fontSize: FS.md, color: '#2A2A33' },
  sectionHeadSub: { fontFamily: F.medium, fontSize: FS.xs, color: FAINT, flexShrink: 1, textAlign: 'right', marginLeft: SP.sm }, // 1.6.3b: uzun alt yazı Android'de ekrandan taşmasın
  groupTitle: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8, color: '#2F3447', marginTop: SP.lg, marginBottom: SP.sm, marginLeft: 2 },
  cardWrapWide: { width: '100%' },
  newTag: { position: 'absolute', top: -6, right: 8, backgroundColor: '#F4B88A', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1.5 },
  newTagText: { fontFamily: F.bold, fontSize: 9, color: LOGO_NAVY },
  topRow3: { flexDirection: 'row', gap: SP.sm, width: '100%' },
  quickAll: { alignSelf: 'center', marginTop: SP.lg, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1.5, borderColor: '#D6DAE6', backgroundColor: '#ffffff' },
  quickAllText: { fontFamily: F.bold, fontSize: 14, color: '#2F3447' },
  topCardWrap: { flex: 1, minWidth: 0 },
  topCard: {
    height: 96, // 1.5.6: üç kart eşit boyda; ikon üstte sabit, ad altında (tek ya da iki satır)
    borderRadius: SP.lg,
    paddingTop: SP.md,
    paddingHorizontal: SP.sm,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  topCardNameSmall: { fontSize: 12, letterSpacing: -0.2 },
  topCardName: {
    fontFamily: F.bold,
    fontSize: FS.sm,
    color: INK,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: SP.xs + 2,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: SP.sm },
  cardWrap: { width: '48.8%' },
  cardPress: { width: '100%' },
  card: {
    backgroundColor: '#ffffff',
    minHeight: 50,
    borderRadius: SP.lg,
    paddingVertical: SP.sm,
    paddingHorizontal: SP.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm + 1,
    ...SOFT_SHADOW,
  },
  name: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: FS.sm,
    color: INK,
    lineHeight: 17,
  },
  moodRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SP.sm },
  moodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: 999,
    paddingVertical: SP.sm + 1,
    paddingHorizontal: SP.md + 2,
    ...SOFT_SHADOW,
  },
  moodText: { fontFamily: F.medium, fontSize: FS.sm, color: INK },
  footerLinks: { alignItems: 'center', marginTop: SP.xxl, gap: SP.sm },
  langRow: { flexDirection: 'row', alignItems: 'center', marginTop: SP.sm },
  langItem: { flexDirection: 'row', alignItems: 'center' },
  langSep: { fontFamily: F.regular, fontSize: FS.sm, color: FAINT, marginHorizontal: SP.sm },
  langText: { fontFamily: F.regular, fontSize: FS.sm, color: FAINT },
  langTextActive: { fontFamily: F.bold, color: INK },
  resetLink: {
    fontFamily: F.regular,
    fontSize: FS.sm,
    color: FAINT,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },

  splashSafe: { flex: 1, backgroundColor: LOGO_NAVY },
  splashCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SP.xxl + SP.sm },
  splashQuestion: {
    fontFamily: F.bold,
    fontSize: 24,
    color: '#ffffff',
    textAlign: 'center',
    lineHeight: 32,
  },
  splashHint: {
    fontFamily: F.regular,
    fontSize: FS.base,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    marginTop: SP.sm + SP.xs,
  },

  resultContainer: { flex: 1, padding: SP.xl, paddingBottom: SP.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: SP.sm + 2 },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    ...SOFT_SHADOW,
  },
  segmentTitle: {
    marginTop: SP.lg,
    marginLeft: SP.xs,
    marginBottom: SP.sm,
    fontFamily: F.medium,
    fontSize: FS.sm,
    color: SOFT,
  },
  segment: {
    flexDirection: 'row',
    gap: 2,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 4,
    ...SOFT_SHADOW,
  },
  segmentCell: { flex: 1 },
  segmentHalo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 18 },
  segmentBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingTop: SP.sm,
    paddingBottom: SP.sm - 1,
    borderRadius: 18,
  },
  segmentPlus: {
    position: 'absolute',
    top: -4,
    right: -8,
    width: 13,
    height: 13,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
  },
  segmentPlusText: { fontFamily: F.bold, fontSize: 9, lineHeight: 10 },
  segmentText: { fontFamily: F.medium, fontSize: FS.xs, color: SOFT },
  segmentTextActive: { color: '#ffffff' },
  cardBlob: { position: 'absolute', right: -24, top: -24, width: 120, height: 120, borderRadius: 60, opacity: 0.7 },
  badgeDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#22C55E', marginRight: 6 },
  peopleRow: { flexDirection: 'row', alignItems: 'center', marginTop: SP.lg },
  avatarStack: { flexDirection: 'row', marginRight: SP.sm },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  peopleText: { fontFamily: F.regular, fontSize: FS.xs, color: FAINT },
  noDataIcon: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SP.xs,
  },
  noDataTitle: { fontFamily: F.bold, fontSize: FS.xl, color: INK, marginTop: SP.md },
  inviteBtn: {
    marginTop: SP.md,
    backgroundColor: '#EEF0FF',
    borderRadius: 999,
    paddingVertical: 12,
    paddingHorizontal: 20,
    minHeight: 44,
    justifyContent: 'center',
  },
  inviteText: { fontFamily: F.bold, fontSize: FS.sm + 1, color: '#3F3BC9' },
  tipWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  tip: {
    width: 260,
    backgroundColor: '#17284D',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 4,
    shadowColor: '#0F1A33',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  tipTitle: { fontFamily: F.bold, fontSize: 14, color: '#FFFFFF' },
  tipText: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: '#C9D3EE' },
  tipOk: { alignSelf: 'flex-end', paddingVertical: 4, paddingHorizontal: 4 },
  tipOkText: { fontFamily: F.bold, fontSize: 13, color: '#A5B4FC' },
  tipArrow: {
    width: 16,
    height: 16,
    backgroundColor: '#17284D',
    transform: [{ rotate: '45deg' }],
    marginTop: -9,
    elevation: 15,
  },
  timerLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  resultMiddle: { flex: 1, marginTop: SP.sm },
  resultScroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: SP.sm },
  buttonsCol: { gap: SP.sm + 2 },
  primaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SP.sm,
    borderRadius: SP.lg,
    paddingVertical: SP.md + 3,
  },
  primaryActionText: { fontFamily: F.medium, fontSize: FS.md, color: '#ffffff' },
  secondAction: { backgroundColor: '#F0F1F4', marginTop: SP.sm + 2 },
  statusTip: { position: 'absolute', left: 20, right: 20, top: '38%', backgroundColor: '#0F2A52', borderRadius: 20, padding: 18, alignItems: 'center' },
  statusTipTitle: { fontFamily: 'DMSans_700Bold', fontSize: 17, color: '#ffffff', textAlign: 'center' },
  statusTipText: { fontFamily: 'DMSans_500Medium', fontSize: 13.5, color: '#C7D2FE', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  secondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ffffff',
    borderRadius: SP.lg,
    paddingVertical: SP.md + 3,
    paddingHorizontal: SP.sm,
    ...SOFT_SHADOW,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm,
    backgroundColor: '#ffffff',
    borderRadius: 999,
    paddingLeft: SP.xs + 1,
    paddingRight: SP.md + 2,
    paddingVertical: SP.xs + 1,
    flexShrink: 1,
    ...SOFT_SHADOW,
  },
  chipText: { flexShrink: 1, fontFamily: F.bold, fontSize: FS.lg, color: INK, marginRight: SP.xs },

  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm, marginTop: SP.xl - SP.xs },
  filterBtn: {
    paddingVertical: SP.sm + SP.xs,
    paddingHorizontal: SP.lg,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    ...SOFT_SHADOW,
  },
  filterText: { fontFamily: F.medium, fontSize: FS.base, color: SOFT },
  filterTextActive: { color: '#ffffff' },
  editLink: {
    fontFamily: F.medium,
    fontSize: FS.base,
    marginTop: SP.md,
    textDecorationLine: 'underline',
  },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  resultCard: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingVertical: SP.lg, // 1.6.0b: tepki kutusu yukarı gelsin diye 28 → 16
    paddingHorizontal: SP.xxl,
    alignItems: 'center',
    overflow: 'hidden',
    ...CARD_SHADOW,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: SP.md,
    paddingVertical: SP.xs,
    marginBottom: SP.md,
  },
  badgeLive: { backgroundColor: '#E3F6E8' },
  badgeEst: { backgroundColor: '#F0F1F3' },
  badgeText: { fontFamily: F.medium, fontSize: FS.xs },
  badgeTextLive: { color: '#1f7a3d' },
  badgeTextEst: { color: '#44464C' },
  line: {
    fontFamily: F.regular,
    fontSize: FS.lg,
    color: SOFT,
    textAlign: 'center',
    marginTop: SP.md + SP.xs,
    lineHeight: 24,
  },
  note: {
    fontFamily: F.regular,
    fontSize: FS.xs,
    color: FAINT,
    marginTop: SP.md,
    textAlign: 'center',
    lineHeight: 17,
  },
  primaryBtn: {
    borderRadius: SP.md + SP.xs,
    paddingVertical: SP.md + 1,
    paddingHorizontal: SP.xl + SP.xs,
    marginTop: SP.lg + SP.xs,
    alignItems: 'center',
  },
  primaryBtnText: { fontFamily: F.medium, color: '#ffffff', fontSize: FS.md },
  ghostBtn: { paddingVertical: SP.md, alignItems: 'center', marginTop: SP.xs },
  ghostBtnText: { fontFamily: F.regular, color: SOFT, fontSize: FS.md },

  notifBackdrop: {
    ...ABS_FILL,
    backgroundColor: 'rgba(15,42,82,0.35)',
    justifyContent: 'center',
    paddingHorizontal: SP.xl,
  },
  notifCard: {
    backgroundColor: '#ffffff',
    borderRadius: 28,
    paddingHorizontal: SP.xxl,
    paddingTop: SP.xxl,
    paddingBottom: SP.md,
    alignItems: 'center',
    ...CARD_SHADOW,
  },
  notifIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SP.lg,
  },
  notifTitle: { fontFamily: F.bold, fontSize: FS.xl, color: INK, textAlign: 'center' },
  notifText: {
    fontFamily: F.regular,
    fontSize: FS.md,
    color: SOFT,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: SP.sm,
  },
  notifSub: {
    fontFamily: F.medium,
    fontSize: FS.sm,
    color: FAINT,
    textAlign: 'center',
    marginTop: SP.md,
  },
  notifBtn: { alignSelf: 'stretch' },

  consentOuter: { flex: 1, justifyContent: 'center' },
  consentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 28,
    padding: SP.xxl - SP.xs,
    ...CARD_SHADOW,
  },
  consentText: { fontFamily: F.regular, fontSize: FS.md, color: '#333', lineHeight: 22, marginBottom: SP.sm + SP.xs },
  privacyLink: {
    fontFamily: F.medium,
    fontSize: FS.sm,
    textDecorationLine: 'underline',
    marginBottom: SP.xs,
  },

  pickerOuter: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 28,
    padding: SP.xl,
    marginTop: SP.xs,
    ...CARD_SHADOW,
  },
  pickerTitle: { fontFamily: F.bold, fontSize: FS.xl, color: INK, marginBottom: SP.md },
  row: {
    paddingVertical: SP.md + 3,
    paddingHorizontal: SP.lg,
    borderRadius: SP.md + 2,
    backgroundColor: '#F5F6F8',
    marginBottom: SP.sm,
  },
  rowText: { fontFamily: F.regular, fontSize: FS.md + 1, color: INK },
  input: {
    fontFamily: F.regular,
    backgroundColor: '#F5F6F8',
    borderRadius: SP.md + 2,
    paddingHorizontal: SP.lg,
    paddingVertical: SP.md + 1,
    fontSize: FS.md + 1,
    marginBottom: SP.sm + 2,
  },

  timerBox: {
    marginBottom: SP.md,
    marginTop: SP.sm + 2,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    paddingHorizontal: SP.md,
    paddingTop: SP.sm + 2,
    paddingBottom: SP.xs,
  },
  timerText: { fontFamily: F.regular, fontSize: FS.xs, color: SOFT, marginBottom: SP.xs + 2 },
  timerTrack: { height: 6, backgroundColor: '#EEF0F3', borderRadius: 3 },
  timerFill: { height: 6, borderRadius: 3 },

  buttonsRow: { flexDirection: 'row', gap: SP.sm + 2 },
  button: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderRadius: SP.md + 2,
    paddingVertical: SP.md + 3,
    alignItems: 'center',
    justifyContent: 'center',
    ...SOFT_SHADOW,
  },
  shareBtn: {},
  buttonText: { fontFamily: F.medium, fontSize: FS.md, color: INK },

  shareCardWrap: { position: 'absolute', top: -10000, left: 0 },
  // Hikâye kartı: 360x640 çizilir, 1080x1920 olarak kaydedilir (3x)
  story: {
    width: STORY_W,
    height: STORY_H,
    overflow: 'hidden',
    backgroundColor: STORY_BG,
    paddingHorizontal: 30,
    paddingTop: 83,
  },
  storyBgSvg: { position: 'absolute', top: 0, left: 0 },
  storyTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  storyWhen: { fontFamily: F.medium, fontSize: 12, color: 'rgba(255,255,255,0.6)' },
  storyBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  storyBadgeText: { fontFamily: F.bold, fontSize: 11.5, color: '#ffffff' },
  storyEmoji: { marginTop: 22, fontSize: 48, lineHeight: 60 },
  storyQuestion: {
    marginTop: 12,
    fontFamily: F.bold,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.4,
    color: 'rgba(255,255,255,0.58)',
  },
  storyAnswer: {
    marginTop: 10,
    fontFamily: F.bold,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: -0.8,
    color: '#ffffff',
  },
  storyAnswerNoData: { fontSize: 30, lineHeight: 34 },
  // Sayı: sarı vurgu (Stil 1)
  storyHighlight: { color: STORY_ACCENT },
  storySlogan: { marginTop: 18, fontFamily: F.bold, fontSize: 16, lineHeight: 21, color: STORY_ACCENT },
  storyCta: { marginTop: 26, fontFamily: F.medium, fontSize: 12.5, lineHeight: 18, color: '#ffffff' },
  storyCtaBold: { fontFamily: F.bold },
  storyHandle: { marginTop: 2, fontFamily: F.bold, fontSize: 13, color: STORY_ACCENT },
  storyBrand: {
    position: 'absolute',
    left: 30,
    bottom: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  storyBrandText: { fontFamily: F.bold, fontSize: 12.5, color: '#ffffff' },
  // 166o: davet kodu kutusu (sağ alt)
  storyCode: {
    position: 'absolute',
    right: 30,
    bottom: 70,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: STORY_ACCENT,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  storyCodeLabel: { fontFamily: F.medium, fontSize: 10.5, color: 'rgba(255,255,255,0.75)' },
  storyCodeText: { marginTop: 1, fontFamily: F.bold, fontSize: 22, letterSpacing: 3, color: STORY_ACCENT },

  // Paylaşım önizleme paneli
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,20,30,0.45)' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: SP.xl,
    paddingTop: SP.sm + 2,
    paddingBottom: SP.xxl + SP.sm,
  },
  sheetHandle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#d4d4d8', marginBottom: SP.lg },
  sheetTitle: { textAlign: 'center', fontFamily: F.bold, fontSize: 19, color: INK, marginBottom: SP.lg },
  previewFrame: {
    alignSelf: 'center',
    width: PREVIEW_W,
    height: Math.round(STORY_H * PREVIEW_SCALE),
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: STORY_BG,
  },
  previewInner: {
    position: 'absolute',
    width: STORY_W,
    height: STORY_H,
    left: (PREVIEW_W - STORY_W) / 2,
    top: (STORY_H * PREVIEW_SCALE - STORY_H) / 2,
    transform: [{ scale: PREVIEW_SCALE }],
  },
  sheetHint: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SP.sm,
    marginVertical: SP.md + 2,
    paddingVertical: SP.sm + 2,
    paddingHorizontal: SP.md + 2,
    backgroundColor: '#F4F4F5',
    borderRadius: 14,
  },
  sheetHintText: { flex: 1, fontFamily: F.regular, fontSize: 13.5, lineHeight: 19, color: SOFT },
  sheetCancel: { alignItems: 'center', paddingTop: SP.md },
  sheetCancelText: { fontFamily: F.medium, fontSize: 15, color: FAINT },

  dashSafe: { flex: 1, backgroundColor: LOGO_NAVY },
  dashContainer: { flex: 1, padding: SP.xl },
  dashHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: SP.lg },
  dashBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dashHeaderTitle: { fontFamily: F.bold, fontSize: FS.lg, color: '#ffffff' },
  dashHeroCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 24,
    paddingVertical: SP.xl,
    alignItems: 'center',
    marginBottom: SP.xl,
  },
  dashHeroLabel: {
    fontFamily: F.bold,
    fontSize: FS.xs,
    color: 'rgba(255,255,255,0.6)',
    letterSpacing: 1,
    marginBottom: SP.xs,
  },
  dashHeroSub: {
    fontFamily: F.regular,
    fontSize: FS.sm,
    color: 'rgba(255,255,255,0.7)',
    marginTop: SP.xs,
    textAlign: 'center',
    paddingHorizontal: SP.xl,
  },
  dashSectionTitle: {
    fontFamily: F.bold,
    fontSize: FS.md,
    color: '#ffffff',
    marginBottom: SP.md,
  },
  dashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    padding: SP.md,
    marginBottom: SP.sm,
  },
  dashRowName: { fontFamily: F.medium, fontSize: FS.base, color: '#ffffff', marginBottom: SP.xs },
  dashBarTrack: { height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.15)' },
  dashBarFill: { height: 5, borderRadius: 3 },
  dashRowCount: { fontFamily: F.bold, fontSize: FS.base, color: '#ffffff', marginLeft: SP.md },
  dashEmptyText: {
    fontFamily: F.regular,
    fontSize: FS.base,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginTop: SP.xxl,
  },
});

// ---- 1.3.0 (9): Hoş geldin kartı, paylaş ipucu, boş ekran ----
const VIOLET = '#3F3BC9';
const ws = StyleSheet.create({
  segGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm, marginTop: SP.md },
  segBtn: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SP.sm,
    borderRadius: 16,
    paddingVertical: SP.md + 2,
    paddingHorizontal: SP.md,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#E4E6EE',
  },
  segBtnOn: { borderColor: VIOLET, backgroundColor: '#EEF0FF' },
  segEmoji: { fontSize: 20 },
  segText: { flex: 1, fontFamily: F.bold, fontSize: FS.base, color: INK },
  profileBox: { marginTop: SP.lg, paddingTop: SP.lg, borderTopWidth: 1, borderTopColor: '#E9EAF0' },
  profileKicker: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, color: SOFT },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm, marginTop: SP.sm },
  chip: { borderRadius: 999, paddingVertical: 8, paddingHorizontal: 13, borderWidth: 1.5, borderColor: '#E4E6EE', backgroundColor: '#ffffff' },
  chipOn: { borderColor: VIOLET, backgroundColor: VIOLET },
  chipText: { fontFamily: F.medium, fontSize: FS.sm + 1, color: INK },
  chipTextOn: { color: '#ffffff' },
  privacy: { fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: SOFT, marginTop: SP.lg },
  skip: { alignSelf: 'center', paddingTop: SP.md },
  skipText: { fontFamily: F.medium, fontSize: FS.sm + 1, color: SOFT },
  studentBox: { marginTop: SP.xl, backgroundColor: '#F6F6FB', borderRadius: 18, padding: SP.lg },
  studentQ: { fontFamily: F.bold, fontSize: FS.md, color: '#16233F' },
  studentSub: { fontFamily: F.regular, fontSize: FS.sm, lineHeight: 18, color: SOFT, marginTop: 4 },
  studentRow: { flexDirection: 'row', gap: SP.sm, marginTop: SP.md },
  studentBtn: { flex: 1, borderRadius: 14, paddingVertical: SP.md, alignItems: 'center', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#E4E6EE' },
  studentYes: { backgroundColor: '#EEF0FF', borderColor: '#EEF0FF' },
  studentYesText: { fontFamily: F.bold, fontSize: FS.base, color: VIOLET },
  studentNoOn: { borderColor: VIOLET },
  studentNoText: { fontFamily: F.medium, fontSize: FS.base, color: INK },
  backdrop: { flex: 1, backgroundColor: 'rgba(8,14,36,0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: SP.xxl,
    paddingTop: SP.md,
    paddingBottom: SP.xxxl,
    maxHeight: '92%',
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#D9DBE1', marginBottom: SP.lg },
  emoji: { fontSize: 44, marginBottom: SP.sm },
  title: { fontFamily: F.bold, fontSize: 26, lineHeight: 33, color: '#16233F' },
  titleAccent: { color: VIOLET },
  body: { fontFamily: F.regular, fontSize: FS.md, lineHeight: 22, color: SOFT, marginTop: SP.md, marginBottom: SP.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: SP.md, marginTop: SP.md },
  rowIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#EEF0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowEmoji: { fontSize: 15 },
  rowText: { flex: 1, fontFamily: F.regular, fontSize: FS.md, lineHeight: 21, color: INK, paddingTop: 4 },
  primary: {
    marginTop: SP.lg,
    backgroundColor: VIOLET,
    borderRadius: 18,
    paddingVertical: SP.lg,
    alignItems: 'center',
  },
  primaryText: { fontFamily: F.bold, fontSize: FS.lg, color: '#ffffff' },
  secondary: {
    marginTop: SP.sm + 2,
    backgroundColor: '#EEF0FF',
    borderRadius: 18,
    paddingVertical: SP.lg - 2,
    alignItems: 'center',
  },
  secondaryText: { fontFamily: F.bold, fontSize: FS.md, color: VIOLET },

  dim: { flex: 1, backgroundColor: 'rgba(8,14,36,0.62)' },
  tipArea: {
    position: 'absolute',
    top: 0,
    left: SP.xl,
    right: SP.xl,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  tip: {
    alignSelf: 'stretch',
    backgroundColor: '#17284D',
    borderRadius: 20,
    paddingVertical: SP.lg,
    paddingHorizontal: SP.lg + 2,
    gap: 6,
  },
  tipTitle: { fontFamily: F.bold, fontSize: FS.lg, color: '#ffffff' },
  tipText: { fontFamily: F.regular, fontSize: FS.base, lineHeight: 20, color: '#C9D3EE' },
  tipOk: {
    alignSelf: 'flex-end',
    marginTop: SP.sm,
    backgroundColor: '#A5B4FC',
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 18,
  },
  tipOkText: { fontFamily: F.bold, fontSize: FS.base, color: '#16233F' },
  tipArrow: {
    width: 16,
    height: 16,
    backgroundColor: '#17284D',
    transform: [{ rotate: '45deg' }],
    marginTop: -9,
  },
  ring: {
    position: 'absolute',
    padding: 6,
    borderRadius: SP.lg + 6,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },

  momentPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SP.md,
    backgroundColor: '#F4F5F8',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  momentPillText: { fontFamily: F.regular, fontSize: FS.sm, color: SOFT },
  momentPillStrong: { fontFamily: F.bold },
});
