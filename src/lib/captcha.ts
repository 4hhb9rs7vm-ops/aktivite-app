// 1.6.1: Bot koruması (Cloudflare Turnstile, görünmez mod).
// 7 Aralık'ta bir program dakikada yüzlerce misafir hesap açtı. Supabase'de CAPTCHA açılınca yeni misafir
// hesap yalnızca geçerli bir Turnstile jetonuyla açılabilir. Jetonu, ekranda görünmeyen bir web penceresi
// (components/CaptchaHost.tsx) üretir; buradaki getCaptchaToken() o pencereyi açtırıp sonucu bekler.
// Web penceresi modülü (react-native-webview) yalnızca 1.6.3 ve sonraki mağaza sürümlerinde var; eski
// sürümde jeton istenmez (null döner) ve giriş eskisi gibi denenir.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';

export const TURNSTILE_URL = 'https://4hhb9rs7vm-ops.github.io/aktivite-app/ts/index.html';
const TIMEOUT_MS = 15000; // görünmez doğrulama genelde 1-3 sn; yavaş telefonda ilk yükleme için 15 sn pay
const MIN_NATIVE = [1, 6, 3]; // webview modülü 1.6.3 mağaza sürümüyle geldi (1.6.2 ve öncesinde yok)

// Telefondaki yüklü uygulamanın (mağaza/APK) sürümü. expoConfig.version OTA ile gelen sürümü gösterir, kullanılmaz.
// 1.6.3b: Constants.nativeAppVersion bu Expo sürümünde boş geliyor; asıl kaynak expo-application'ın yerel modülü.
// Modül yoksa (eski kurulum) '0' döner, yani yeni özellikler kapalı kalır.
export function nativeVersion(): string {
  try {
    const App: any = requireOptionalNativeModule('ExpoApplication');
    const v = App?.nativeApplicationVersion;
    if (typeof v === 'string' && v) return v;
  } catch {}
  const c = (Constants as any).nativeAppVersion;
  return typeof c === 'string' && c ? c : '0';
}

export function nativeAtLeast(min: number[]): boolean {
  const v = nativeVersion()
    .split('.')
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < min.length; i++) {
    const a = v[i] ?? 0;
    if (a !== min[i]) return a > min[i];
  }
  return true;
}

let supportedCache: boolean | null = null;
export function captchaSupported(): boolean {
  if (supportedCache !== null) return supportedCache;
  let ok = false;
  try {
    if (nativeAtLeast(MIN_NATIVE)) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      ok = !!require('react-native-webview')?.WebView;
    }
  } catch {
    ok = false;
  }
  supportedCache = ok;
  return ok;
}

type Waiter = (token: string | null) => void;
let waiters: Waiter[] = [];
let hostListener: ((active: boolean) => void) | null = null;
let hostMounted = false;

// CaptchaHost bu fonksiyonla kendini kaydeder; jeton istenince pencereyi açar.
export function registerCaptchaHost(fn: ((active: boolean) => void) | null) {
  hostListener = fn;
  hostMounted = !!fn;
  if (fn && waiters.length) fn(true);
}

// 1.6.3b: jeton alınamazsa nedeni (ölçüm için): unsupported, timeout, load, http, error:<kod>, parse
let lastReason = '';
export function lastCaptchaReason(): string {
  return lastReason;
}

// CaptchaHost sonucu buraya iletir (jeton ya da hata için null + neden).
export function resolveCaptcha(token: string | null, reason = '') {
  lastReason = token ? 'ok' : reason || 'error';
  const list = waiters;
  waiters = [];
  hostListener?.(false);
  list.forEach((w) => {
    try {
      w(token);
    } catch {}
  });
}

// Yeni misafir hesap açmadan önce çağrılır. Desteklenmiyorsa, zaman aşımında ya da hata olursa null döner.
export function getCaptchaToken(): Promise<string | null> {
  if (!captchaSupported()) {
    lastReason = 'unsupported:' + nativeVersion() + ':' + Platform.OS;
    return Promise.resolve(null);
  }
  return new Promise<string | null>((resolve) => {
    let done = false;
    const finish: Waiter = (t) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(t);
    };
    const timer = setTimeout(() => {
      waiters = waiters.filter((w) => w !== finish);
      if (!waiters.length) hostListener?.(false);
      lastReason = hostMounted ? 'timeout' : 'timeout:nohost';
      finish(null);
    }, TIMEOUT_MS);
    waiters.push(finish);
    if (hostMounted) hostListener?.(true);
  });
}
