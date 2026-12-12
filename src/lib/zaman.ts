// 1.7.0q: "⚡ Şu An zamanı". Her gün rastgele bir saatte (10:00–21:00) herkese aynı anda tek bildirim.
// 5 dakika içinde seçen "tam zamanında" sayılır; seçim normal günün anından ayrıdır. Sonuç 21:30'da kesinleşir.
// Saat sunucuda tutulur; başlamadan önce telefona hiçbir zaman bilgisi gelmez.
import { getCatalog, type CatActivity } from '@/lib/catalog';
import { activityName, type Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';

export type ZamanFriend = {
  userId: string;
  name: string;
  avatar: any;
  picked: boolean;
  activityId: string | null;
  hidden: boolean;
  late: boolean;
};
export type ZamanResult = { id: string; n: number; pct: number };
export type ZamanState = {
  day: string;
  phase: 'before' | 'live' | 'late';
  startsAt: number;
  endsAt: number;
  finalAt: number;
  final: boolean;
  liveN: number;
  streak: number;
  mine: { activityId: string; onTime: boolean } | null;
  sameN: number;
  total: number;
  results: ZamanResult[];
  friends: ZamanFriend[];
  skew: number; // sunucu saati - telefon saati (ms), sayaç için
  loadedAt: number;
  secondsLeft: number;
};

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return null;
    return data as T;
  } catch {
    return null;
  }
}
const ts = (v: any) => (typeof v === 'string' ? Date.parse(v) : 0);

function parse(r: any): ZamanState | null {
  if (!r || !r.ok) return null;
  const now = Date.now();
  return {
    day: String(r.day ?? ''),
    phase: r.phase === 'live' || r.phase === 'late' ? r.phase : 'before',
    startsAt: ts(r.starts_at),
    endsAt: ts(r.ends_at),
    finalAt: ts(r.final_at),
    final: !!r.final,
    liveN: Number(r.live_n) || 0,
    streak: Number(r.streak) || 0,
    mine: r.mine && r.mine.activity_id ? { activityId: String(r.mine.activity_id), onTime: !!r.mine.on_time } : null,
    sameN: Number(r.same_n) || 0,
    total: Number(r.total) || 0,
    results: Array.isArray(r.results) ? r.results.map((x: any) => ({ id: String(x.id), n: Number(x.n) || 0, pct: Number(x.pct) || 0 })) : [],
    friends: Array.isArray(r.friends)
      ? r.friends.map((f: any) => ({
          userId: String(f.user_id),
          name: String(f.name ?? ''),
          avatar: f.avatar ?? null,
          picked: !!f.picked,
          activityId: f.activity_id ? String(f.activity_id) : null,
          hidden: !!f.hidden,
          late: !!f.late,
        }))
      : [],
    skew: 0,
    loadedAt: now,
    secondsLeft: Number(r.seconds_left) || 0,
  };
}

let cache: ZamanState | null = null;
export function zamanCached(): ZamanState | null {
  return cache;
}

export async function getZaman(): Promise<ZamanState | null> {
  const s = parse(await rpc('zaman_state'));
  if (s) {
    cache = s;
    changed();
  }
  return s;
}

export type PickResult = { ok: true; state: ZamanState | null; badge: string | null; isNew: boolean } | { ok: false; error: string };
export async function pickZaman(activityId: string, via: string): Promise<PickResult> {
  const r = await rpc<any>('zaman_pick', { p_activity: activityId, p_via: via });
  if (!r) return { ok: false, error: 'network' };
  if (!r.ok) return { ok: false, error: String(r.error ?? 'error') };
  const st = parse(r.state);
  if (st) {
    cache = st;
    changed();
  }
  return { ok: true, state: st, badge: r.badge ? String(r.badge) : null, isNew: !!r.new };
}

// Ekranda kalan saniye (sunucunun verdiği değerden, telefon saatine güvenmeden geri sayar)
export function secondsLeft(s: ZamanState): number {
  return Math.max(0, s.secondsLeft - Math.floor((Date.now() - s.loadedAt) / 1000));
}

export function clockOf(ms: number): string {
  const d = new Date(ms + 3 * 3600 * 1000); // İstanbul
  return d.toISOString().slice(11, 16);
}
export function mmss(sec: number): string {
  const m = Math.floor(sec / 60);
  const x = sec % 60;
  return `${m}:${x < 10 ? '0' : ''}${x}`;
}

export function actEmoji(id: string): string {
  return getCatalog()?.activities.find((a) => a.id === id)?.emoji ?? '⭐';
}
export function actLabel(id: string, lang: Lang): string {
  return activityName(id, lang);
}

// Hızlı seçim için o saatte en olası anlar (katalogdaki dünya payı × saat tepe noktası)
function visibleNow(a: CatActivity, h: number): boolean {
  if (a.fromH == null || a.toH == null) return true;
  return a.fromH <= a.toH ? h >= a.fromH && h < a.toH : h >= a.fromH || h < a.toH;
}
export function zamanChoices(): { quick: CatActivity[]; all: CatActivity[] } {
  const c = getCatalog();
  if (!c) return { quick: [], all: [] };
  const h = new Date().getHours();
  const all = c.activities.filter((a) => visibleNow(a, h)).sort((a, b) => a.sort - b.sort);
  const score = (a: CatActivity) => {
    const peak = a.peaks?.length
      ? Math.max(...a.peaks.map((p) => Math.exp(-Math.pow(Math.min(Math.abs(h - p.hour), 24 - Math.abs(h - p.hour)), 2) / (2 * Math.pow(Math.max(1, p.spread), 2)))))
      : 0.5;
    return (a.world || 0.01) * (0.3 + peak);
  };
  const quick = all
    .filter((a) => !a.sensitive && !a.mood)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 6);
  return { quick, all };
}

// ekranı her yerden aç (bildirim, ana sayfa şeridi)
let pendingOpen: string | null = null;
const openListeners = new Set<(via: string) => void>();
export function openZaman(via: string): void {
  if (openListeners.size) openListeners.forEach((f) => f(via));
  else pendingOpen = via;
}
export function onOpenZaman(cb: (via: string) => void): () => void {
  openListeners.add(cb);
  if (pendingOpen) {
    const v = pendingOpen;
    pendingOpen = null;
    setTimeout(() => cb(v), 300);
  }
  return () => {
    openListeners.delete(cb);
  };
}

const listeners = new Set<() => void>();
export function onZamanChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
function changed() {
  listeners.forEach((f) => {
    try {
      f();
    } catch {}
  });
}
