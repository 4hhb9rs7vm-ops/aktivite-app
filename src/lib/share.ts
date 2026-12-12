// 1.6.9q: Kişi isterse şehrini ve durumunu (öğrenci/çalışıyor...) arkadaşlarına gösterir.
// Varsayılan kapalı. Sunucuda friend_profiles.share_city / share_seg; null = gizli. Sadece arkadaşlar görür.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ensureSession, supabase } from '@/lib/supabase';

export const TR_CITIES = [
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

// 1.6.9s: Türkçe harf farkına takılmayan arama (i/ı/İ/I, ş/s, ç/c, ö/o, ü/u, ğ/g, â/a)
export function normTr(v: string): string {
  return v
    .toLocaleLowerCase('tr')
    .replace(/[ıi̇]/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ğ/g, 'g')
    .replace(/[âà]/g, 'a')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
}
export const POPULAR_CITIES = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya'];

// 1.6.3z: country = gösterilecek ülke kodu (sunucu karar verir: yurt dışındaki arkadaş ya da yurt dışından bakan için)
export type Share = { city: string | null; seg: string | null; country?: string | null };

const listeners = new Set<() => void>();
export function onShareChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

let mine: Share | null = null;
export async function getMyShare(force = false): Promise<Share> {
  if (mine && !force) return mine;
  try {
    if (!(await ensureSession())) return { city: null, seg: null };
    const { data } = await supabase.rpc('get_my_share');
    mine = { city: typeof data?.city === 'string' ? data.city : null, seg: typeof data?.seg === 'string' ? data.seg : null };
    return mine;
  } catch {
    return { city: null, seg: null };
  }
}

export async function setMyShare(next: Partial<Share>): Promise<boolean> {
  try {
    const cur = await getMyShare();
    const merged: Share = { city: 'city' in next ? next.city ?? null : cur.city, seg: 'seg' in next ? next.seg ?? null : cur.seg };
    if (!(await ensureSession())) return false;
    const { data } = await supabase.rpc('set_share_profile', { p_city: merged.city, p_seg: merged.seg });
    if (!data?.ok) return false;
    mine = merged;
    listeners.forEach((f) => f());
    return true;
  } catch {
    return false;
  }
}

const cardCache = new Map<string, { at: number; v: Share | null }>();
export async function getFriendCard(friendId: string): Promise<Share | null> {
  const c = cardCache.get(friendId);
  if (c && Date.now() - c.at < 5 * 60 * 1000) return c.v;
  try {
    if (!(await ensureSession())) return null;
    const { data } = await supabase.rpc('get_friend_card', { p_friend: friendId });
    const v: Share | null = data
      ? {
          city: typeof data.city === 'string' ? data.city : null,
          seg: typeof data.seg === 'string' ? data.seg : null,
          country: typeof data.country === 'string' && /^[A-Z]{2}$/.test(data.country) ? data.country : null,
        }
      : null;
    cardCache.set(friendId, { at: Date.now(), v });
    return v;
  } catch {
    return null;
  }
}

// 1.6.3z: telefonun ülke kodu sunucuya yazılır (günde en fazla bir kez, değiştiyse). Konum izni yok.
const COUNTRY_SYNC_KEY = 'country_sync_v1';
export async function syncMyCountry(code: string): Promise<void> {
  try {
    if (!/^[A-Z]{2}$/.test(code)) return;
    const day = new Date().toISOString().slice(0, 10);
    const raw = await AsyncStorage.getItem(COUNTRY_SYNC_KEY);
    if (raw === `${code}|${day}`) return;
    if (!(await ensureSession())) return;
    const { error } = await supabase.rpc('set_my_country', { p_code: code });
    if (!error) await AsyncStorage.setItem(COUNTRY_SYNC_KEY, `${code}|${day}`);
  } catch {}
}

// Profildeki (oranlar için anonim kullanılan) şehir; sohbetteki soruda hazır seçili gelir
export async function profileCity(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem('profile');
    const p = raw ? JSON.parse(raw) : null;
    return typeof p?.city === 'string' && p.city ? p.city : null;
  } catch {
    return null;
  }
}

// Sohbetteki "şehrini göster" sorusu: "Şimdi değil" ya da × derse 30 gün sorulmaz
const PROMPT_KEY = 'share_city_prompt_v1';
export async function canAskCity(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(PROMPT_KEY);
    return !v || Date.now() - Number(v) > 30 * 24 * 3600 * 1000;
  } catch {
    return true;
  }
}
export async function snoozeCityAsk(): Promise<void> {
  await AsyncStorage.setItem(PROMPT_KEY, String(Date.now())).catch(() => {});
}
