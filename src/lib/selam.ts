// Selam: aynı aktiviteyi yapanlara anonim "selam".
// - Gün içinde gönderilir (her aktivite için günde bir kez).
// - 1.5.9: gelen selamlar gün içinde hemen görünür (ana ekrandaki hap, an ekranındaki kart, "yeni selam" şeridi).
//   Akşam 21:00 sonuç ekranındaki toplu şerit yine 5 ve üstünde çıkar.
// - Kimin kime selam verdiği tutulmaz; sadece "bu gün bu aktivitede kaç selam var".
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureSession, supabase } from '@/lib/supabase';
import { isBeforeResults, istanbulToday, istanbulYesterday } from '@/lib/dailyQuestion';
import { isWithinFirstDays } from '@/lib/firstRun';

const SENT_KEY = 'selam_sent_v1'; // { 'YYYY-MM-DD': ['coffee', 'work'] }
const RECEIVED_KEY = 'selam_received_v1'; // { 'YYYY-MM-DD': 214 }  (günlük toplam, rozet ve sayaç için)
const HISTORY_KEY = 'moment_history_v1'; // index.tsx'teki an geçmişi (sadece telefonda)

export const SELAM_MIN = 5; // bunun altındaki selam sayısı gösterilmez

// 1.6.3t: yeni kullanıcı (kurulumun ilk 3 günü) selam sayısını "1", "2", "3+" olarak görür; 0 ise hiçbir şey.
// İlk girişte "56 kişi selam verdi" sahte gibi hissettiriyordu. Sayılar (görüldü/yeni, rozet) gerçek kalır, sadece gösterim değişir.
const NEW_USER_DAYS = 3;
let capOn = false;
const capReady: Promise<boolean> = isWithinFirstDays(NEW_USER_DAYS)
  .then((v) => (capOn = v))
  .catch(() => false);
export function selamCapReady(): Promise<boolean> {
  return capReady;
}
export function fmtSelam(n: number, lang: string): string {
  if (capOn && n >= 3) return '3+';
  return n.toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
}
async function selamMin(): Promise<number> {
  return (await capReady) ? 1 : SELAM_MIN;
}

type Listener = () => void;
const listeners = new Set<Listener>();
export function onSelamChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// Bugün bu aktiviteye selam verdim mi?
export async function hasSentSelam(activityId: string): Promise<boolean> {
  const all = await readJson<Record<string, string[]>>(SENT_KEY, {});
  return (all[istanbulToday()] ?? []).includes(activityId);
}

// Toplam gönderilen selam (rozetler için)
export async function sentSelamTotal(): Promise<number> {
  const all = await readJson<Record<string, string[]>>(SENT_KEY, {});
  return Object.values(all).reduce((n, list) => n + (Array.isArray(list) ? list.length : 0), 0);
}

// Selam gönder. Başarılıysa (ya da bugün zaten gönderilmişse) true.
export async function sendSelam(activityId: string): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { error } = await supabase.from('selams').insert({ activity_id: activityId });
    if (error && error.code !== '23505') return false; // 23505 = bugün zaten gönderilmiş
    const day = istanbulToday();
    const all = await readJson<Record<string, string[]>>(SENT_KEY, {});
    const list = new Set(all[day] ?? []);
    list.add(activityId);
    all[day] = [...list];
    await AsyncStorage.setItem(SENT_KEY, JSON.stringify(all)).catch(() => {});
    emit();
    return true;
  } catch {
    return false;
  }
}

type HistoryEntry = { id: string; at: number };

// O gün (İstanbul günü) seçtiğim aktiviteler
async function activitiesOn(day: string): Promise<string[]> {
  const h = await readJson<HistoryEntry[]>(HISTORY_KEY, []);
  const ids = new Set<string>();
  for (const e of Array.isArray(h) ? h : []) {
    if (e && typeof e.at === 'number' && istanbulToday(new Date(e.at)) === day) ids.add(e.id);
  }
  return [...ids].slice(0, 20);
}

export type SelamSummary = {
  day: string;
  total: number;
  byActivity: { id: string; count: number }[]; // çoktan aza
};

// Bir günün gelen selamları, saat ve alt sınır gözetmeden (toplam 0 da olabilir). Hata olursa null.
async function loadSummary(day: string): Promise<SelamSummary | null> {
  try {
    const acts = await activitiesOn(day);
    if (acts.length === 0) return null;
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('selam_received', { p_day: day, p_activities: acts });
    if (error || !Array.isArray(data)) return null;
    const rows = (data as { activity_id: string; cnt: number }[])
      .map((r) => ({ id: r.activity_id, count: Number(r.cnt) || 0 }))
      .filter((r) => r.count > 0)
      .sort((a, b) => b.count - a.count);
    const total = rows.reduce((n, r) => n + r.count, 0);

    // Günlük toplamı telefonda sakla (Rozetler'deki "bugüne kadar aldığın selam" sayacı için)
    const rec = await readJson<Record<string, number>>(RECEIVED_KEY, {});
    if ((rec[day] ?? 0) !== total) {
      rec[day] = total;
      await AsyncStorage.setItem(RECEIVED_KEY, JSON.stringify(rec)).catch(() => {});
    }
    // 1.6.4g: yeni seçilen anın o güne kadarki selamları "son girişinden beri yeni" sayılmaz.
    // Bir an bugün ilk kez görülünce o anki sayısı "görüldü" tabanına eklenir; sonra gelenler yeni sayılır.
    if (day === istanbulToday()) await (absorbLock = absorbLock.then(() => absorbNew(day, acts, rows)).catch(() => {}));
    return { day, total, byActivity: rows };
  } catch {
    return null;
  }
}

// Aynı anda birden çok ekran özet çekerse taban iki kez eklenmesin diye sırayla
let absorbLock: Promise<void> = Promise.resolve();
async function absorbNew(day: string, acts: string[], rows: { id: string; count: number }[]): Promise<void> {
  {
      const known = await readJson<{ day?: string; acts?: Record<string, number> }>(KNOWN_KEY, {});
      const map: Record<string, number> = known.day === day && known.acts ? { ...known.acts } : {};
      let absorb = 0;
      let changed = false;
      for (const id of acts) {
        if (map[id] !== undefined) continue;
        const c = rows.find((r) => r.id === id)?.count ?? 0;
        map[id] = c;
        absorb += c;
        changed = true;
      }
      if (changed) await AsyncStorage.setItem(KNOWN_KEY, JSON.stringify({ day, acts: map })).catch(() => {});
      if (absorb > 0) {
        const seen = await readJson<{ day?: string; total?: number }>(SEEN_KEY, {});
        const base = seen.day === day ? Number(seen.total) || 0 : 0;
        await AsyncStorage.setItem(SEEN_KEY, JSON.stringify({ day, total: base + absorb })).catch(() => {});
      }
  }
}
const SEEN_KEY = 'selam_seen_v1'; // { day: 'YYYY-MM-DD', total: 12 }
const KNOWN_KEY = 'selam_known_v1'; // { day, acts: { aktivite: ilk görüldüğündeki sayı } }

// Akşam sonuç ekranındaki toplu şerit: 21:00'den önce bugün için null, 5'in altındaysa null.
export async function fetchSelamSummary(day: string): Promise<SelamSummary | null> {
  if (day === istanbulToday() && isBeforeResults()) return null;
  const s = await loadSummary(day);
  return s && s.total >= (await selamMin()) ? s : null;
}

// 1.5.9: bugünün selamları, beklemeden (toplam 0 da olabilir)
export async function fetchSelamLive(): Promise<SelamSummary | null> {
  return loadSummary(istanbulToday());
}

// 1.5.9: bugün bu aktivitede bana gelen selam sayısı (an ekranındaki kart için). Bilinmiyorsa null.
export async function fetchSelamCount(activityId: string): Promise<number | null> {
  const s = await fetchSelamLive();
  if (!s) return null;
  return s.byActivity.find((r) => r.id === activityId)?.count ?? 0;
}

// Ana ekran hapı için: bugün en az bir selam geldiyse bugünün sayısı (canlı);
// henüz gelmediyse ve saat 21:00'den önceyse dünün toplamı (5 ve üstü).
export async function fetchLatestSelamSummary(): Promise<SelamSummary | null> {
  const today = await fetchSelamLive();
  if (today && today.total > 0) return today;
  if (!isBeforeResults()) return null;
  const y = await loadSummary(istanbulYesterday());
  return y && y.total >= (await selamMin()) ? y : null;
}

// 1.5.9: "son girişinden beri N yeni selam". Görülen son toplam telefonda tutulur (gün değişince sıfırlanır).
export async function newSelamsSince(total: number): Promise<number> {
  const seen = await readJson<{ day?: string; total?: number }>(SEEN_KEY, {});
  const base = seen.day === istanbulToday() ? Number(seen.total) || 0 : 0;
  return Math.max(0, total - base);
}
export async function markSelamsSeen(total: number): Promise<void> {
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify({ day: istanbulToday(), total })).catch(() => {});
  emit();
}

// Bugüne kadar alınan toplam selam (telefonda biriken günlük toplamlardan)
export async function receivedSelamTotal(): Promise<number> {
  const rec = await readJson<Record<string, number>>(RECEIVED_KEY, {});
  return Object.values(rec).reduce((n, v) => n + (Number(v) || 0), 0);
}
