// 1.5.6: Bildirim iznini doğru anda isteme.
// Günün Sorusu cevaplanınca "Sonuç 21:00'de açıklanacak, haber verelim mi?" diye sorulur.
// 1.6.2: Kartın görülmesi artık "soruldu" sayılmaz; yalnızca "Şimdi değil"e basılırsa sayılır.
//   - Küçük kart (sonuç, soru, anketler): günde en fazla bir kez görünür, en fazla 7 kez.
//     "Şimdi değil" denirse en erken 3 gün sonra, en fazla 3 ret.
//   - Ana ekrandaki büyük izin ekranı (an seçince): küçük kart görüldü diye bastırılmaz.
//     Yalnızca son 20 saatte bir kartta "Şimdi değil" denmişse beklenir. Reddedilirse 3 gün sonra,
//     en fazla 3 kez.
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getNotifications, hasNotificationPermission, requestNotificationPermission, scheduleDailyMoments } from '@/lib/notifications';
import { getNotifyMode, setNotifyMode } from '@/lib/inbox';

const KEY = 'notif_ask_v2'; // küçük kartlar: { shown, lastShown, declined, lastDeclined }
const HOME_KEY = 'notif_home_v1'; // büyük ekran: { n, last }
const HOME_ASKED_KEY = 'notif_asked_v2'; // izin verildi işareti (index.tsx ile aynı anahtar)

const DAY_MS = 24 * 60 * 60 * 1000;
const SHOW_GAP_MS = 20 * 60 * 60 * 1000;
const DECLINE_GAP_MS = 3 * DAY_MS;
const MAX_SHOWS = 7;
const MAX_DECLINES = 3;
const HOME_MAX = 3;

type Saved = { shown: number; lastShown: number; declined: number; lastDeclined: number };
type HomeSaved = { n: number; last: number };

async function read(): Promise<Saved> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') {
      return {
        shown: Number(v.shown) || 0,
        lastShown: Number(v.lastShown) || 0,
        declined: Number(v.declined) || 0,
        lastDeclined: Number(v.lastDeclined) || 0,
      };
    }
  } catch {}
  return { shown: 0, lastShown: 0, declined: 0, lastDeclined: 0 };
}

async function write(s: Saved): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
}

async function readHome(): Promise<HomeSaved> {
  try {
    const raw = await AsyncStorage.getItem(HOME_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') return { n: Number(v.n) || 0, last: Number(v.last) || 0 };
  } catch {}
  return { n: 0, last: 0 };
}

// Küçük kart şimdi gösterilebilir mi?
export async function canAskNotif(): Promise<boolean> {
  if (Platform.OS === 'web' || !getNotifications()) return false;
  try {
    if (await hasNotificationPermission()) return false;
    const s = await read();
    const now = Date.now();
    if (s.shown >= MAX_SHOWS || s.declined >= MAX_DECLINES) return false;
    if (s.lastShown && now - s.lastShown < SHOW_GAP_MS) return false;
    if (s.lastDeclined && now - s.lastDeclined < DECLINE_GAP_MS) return false;
    return true;
  } catch {
    return false;
  }
}

// Küçük kart görüldü (sayılmaz, yalnızca günde bir kez göstermek için)
export async function noteNotifAsk(): Promise<void> {
  const s = await read();
  await write({ ...s, shown: s.shown + 1, lastShown: Date.now() });
}

// Bir kartta "Şimdi değil" dendi
export async function noteNotifDeclined(): Promise<void> {
  const s = await read();
  await write({ ...s, declined: s.declined + 1, lastDeclined: Date.now() });
}

// Son 20 saatte bir kartta "Şimdi değil" dendi mi? (o zaman büyük ekran aynı gün tekrar sormaz)
export async function notifAskedRecently(): Promise<boolean> {
  const s = await read();
  return !!s.lastDeclined && Date.now() - s.lastDeclined < SHOW_GAP_MS;
}

// Ana ekrandaki büyük izin ekranı şimdi gösterilebilir mi?
export async function canAskNotifHome(): Promise<boolean> {
  // 1.6.5g: ana ekrandaki büyük izin ekranı kapatıldı (%6 evet). İzin bağlamlı anlarda istenir.
  if (Date.now() > 0) return false;
  if (Platform.OS === 'web' || !getNotifications()) return false;
  try {
    if (await hasNotificationPermission()) {
      AsyncStorage.setItem(HOME_ASKED_KEY, 'yes').catch(() => {});
      scheduleDailyMoments().catch(() => {});
      return false;
    }
    if (await notifAskedRecently()) return false;
    const h = await readHome();
    if (h.n >= HOME_MAX) return false;
    if (h.last && Date.now() - h.last < DECLINE_GAP_MS) return false;
    return true;
  } catch {
    return false;
  }
}

// Büyük ekranda "Şimdi değil" ya da izin penceresinde ret
export async function noteNotifHomeDeclined(): Promise<void> {
  const h = await readHome();
  await AsyncStorage.setItem(HOME_KEY, JSON.stringify({ n: h.n + 1, last: Date.now() })).catch(() => {});
}

// "Haber ver": izin iste. Sistem penceresi artık çıkamıyorsa (bir kez kalıcı reddedilmiş) Ayarlar'ı aç.
// 'granted': izin alındı · 'settings': Ayarlar açıldı · 'denied': kullanıcı pencerede reddetti
export async function acceptNotifAsk(firstMode: 'limited' | 'instant' = 'limited'): Promise<'granted' | 'settings' | 'denied'> {
  const Notifications = getNotifications();
  if (!Notifications) return 'denied';
  let canAsk = true;
  try {
    const cur = await Notifications.getPermissionsAsync();
    if (cur.status === 'granted') canAsk = true;
    else canAsk = cur.canAskAgain !== false;
  } catch {}
  if (!canAsk) {
    Linking.openSettings().catch(() => {});
    return 'settings';
  }
  const ok = await requestNotificationPermission().catch(() => false);
  if (!ok) return 'denied';
  AsyncStorage.setItem(HOME_ASKED_KEY, 'yes').catch(() => {});
  scheduleDailyMoments().catch(() => {});
  // 1.6.0c: henüz seçim yapmadıysa Mesaj kutusu bildirimi "Günde 2" olarak açılır
  getNotifyMode()
    .then((m) => (m === null ? setNotifyMode(firstMode) : null))
    .catch(() => {});
  return 'granted';
}

// 1.6.4b: Bağlamlı sorular (soru, arkadaşa mesaj, arkadaşlık teklifi gönderince).
// Kişi bir şey bekliyor, en isabetli an bu. Küçük kartlardan ayrı sayılır:
// izin varsa ya da Mesaj kutusu bildirimini bilerek kapattıysa çıkmaz; "Şimdi değil" denirse 2 gün sorulmaz, en fazla 4 ret.
// Son 20 saatte başka bir kartta "Şimdi değil" dendiyse de çıkmaz (aynı gün üst üste sormamak için).
const CTX_KEY = 'notif_ctx_v1'; // { n, last }
const CTX_GAP_MS = 2 * DAY_MS;
const CTX_MAX = 4;

async function readCtx(): Promise<HomeSaved> {
  try {
    const raw = await AsyncStorage.getItem(CTX_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') return { n: Number(v.n) || 0, last: Number(v.last) || 0 };
  } catch {}
  return { n: 0, last: 0 };
}

export async function canAskNotifContext(): Promise<boolean> {
  if (Platform.OS === 'web' || !getNotifications()) return false;
  try {
    const [perm, mode] = await Promise.all([hasNotificationPermission().catch(() => false), getNotifyMode()]);
    if (mode === undefined || mode === 'off') return false; // bağlantı yok ya da bilerek kapattı
    if (perm && mode) return false; // zaten açık
    if (perm && !mode) return true; // izin var ama Mesaj kutusu bildirimi seçilmemiş: tek dokunuşla açılır
    if (await notifAskedRecently()) return false;
    const c = await readCtx();
    if (c.n >= CTX_MAX) return false;
    if (c.last && Date.now() - c.last < CTX_GAP_MS) return false;
    return true;
  } catch {
    return false;
  }
}

// 1.6.6k: son 20 saatte bağlamlı bir kartta "Şimdi değil" dendi mi? (B grubunda Günün Sorusu aynı gün tekrar sormasın)
export async function ctxDeclinedRecently(): Promise<boolean> {
  const c = await readCtx();
  return !!c.last && Date.now() - c.last < SHOW_GAP_MS;
}

export async function noteNotifContextDeclined(): Promise<void> {
  const c = await readCtx();
  await AsyncStorage.setItem(CTX_KEY, JSON.stringify({ n: c.n + 1, last: Date.now() })).catch(() => {});
}
