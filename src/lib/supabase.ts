import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

import { getCaptchaToken, lastCaptchaReason } from './captcha';

export const supabase = createClient(
  'https://ibnvwdcrxpxcquzvveue.supabase.co',
  'sb_publishable_5yJrrpfjymf4ZzFv9BXx5Q_05uwKbkR',
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);

// supabase-js'in oturumu sakladığı anahtar (sb-<proje>-auth-token)
const AUTH_KEY = 'sb-ibnvwdcrxpxcquzvveue-auth-token';

// Telefonda kayıtlı bir oturum var mı (süresi dolmuş olsa bile)
async function hasStoredSession(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_KEY);
    if (!raw) return false;
    const v = JSON.parse(raw);
    return !!(v?.refresh_token || v?.currentSession?.refresh_token);
  } catch {
    // Okunamadıysa "var" say: yeni hesap açıp eskisini ezmektense sonra tekrar denemek daha güvenli
    return true;
  }
}

// Geçici hata mı (ağ yok, zaman aşımı, sunucu 5xx)? Öyleyse hesabı koru, sonra tekrar dene.
// Sunucu açıkça reddettiyse (geçersiz/eski yenileme anahtarı) oturum ölüdür.
function isTransient(err: unknown): boolean {
  const e = err as { name?: string; status?: number; message?: string } | null;
  if (!e) return false;
  if (e.name === 'AuthRetryableFetchError') return true;
  if (typeof e.status !== 'number' || e.status === 0 || e.status >= 500) return true;
  const msg = (e.message ?? '').toLowerCase();
  return msg.includes('network') || msg.includes('fetch') || msg.includes('timeout');
}

// Anonim oturum: tüm uygulama tek bir oturum açma isteğini paylaşır
// (aynı anda iki istek gidip iki ayrı anonim kullanıcı oluşmasın diye).
// 1.6.0c: Ağ zayıfken oturum yenileme başarısız olunca eskiden hemen yeni anonim hesap açılıyordu;
// kişi serisini, puanlarını ve arkadaşlarını kaybediyordu. Artık telefonda kayıtlı bir oturum varsa
// yeni hesap açılmaz; yenileme sonra tekrar denenir. Yeni hesap yalnızca hiç oturum yoksa ya da
// sunucu eski oturumun kesin olarak geçersiz olduğunu söylerse açılır.
let sessionPromise: Promise<boolean> | null = null;
export function ensureSession(): Promise<boolean> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const { data, error } = await supabase.auth.getSession();
      if (data.session) return true;
      if (await hasStoredSession()) {
        if (error && isTransient(error)) return false; // ağ sorunu: hesabı koru, sonra tekrar dene
        const r = await supabase.auth.refreshSession();
        if (r.data.session) return true;
        if (r.error && isTransient(r.error)) return false;
      }
      // 1.6.1: bot koruması. Jeton alınabildiyse gönderilir; alınamadıysa (eski sürüm, ağ sorunu)
      // jetonsuz denenir. Sunucuda CAPTCHA açıksa jetonsuz deneme reddedilir ve sonra tekrar denenir.
      const captchaToken = await getCaptchaToken().catch(() => null);
      const { error: e2 } = await supabase.auth.signInAnonymously(captchaToken ? { options: { captchaToken } } : undefined);
      // Ölçüm: doğrulama jetonu alınabildi mi (yalnızca hesap açılabildiyse yazılabilir)
      if (!e2)
        setTimeout(() => {
          try {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('./analytics').track('captcha_signup', { token: !!captchaToken, why: captchaToken ? 'ok' : lastCaptchaReason() });
          } catch {}
        }, 4000);
      return !e2;
    })()
      .catch(() => false)
      .then((ok) => {
        if (!ok) sessionPromise = null;
        return ok;
      });
  }
  return sessionPromise;
}
