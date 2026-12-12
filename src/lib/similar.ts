// 1.6.9w: "Sana benzeyenler". Son 7 günde benzer anları benzer saatlerde seçen kişiler (sunucu hesaplar).
// Kartta yalnızca yaş aralığı, meslek ve ortak anlar görünür; ad ancak iki taraf da kabul edince açılır.
import { getCatalog } from '@/lib/catalog';
import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';

export type SimilarCommon = { a: string; dp: 'night' | 'morning' | 'noon' | 'evening' | null };
export type SimilarItem = {
  u: string;
  age: string | null;
  occ: string | null;
  incoming: boolean; // karşı taraf seni kabul etti
  sent: boolean; // sen kabul ettin, onu bekliyorsun
  common: SimilarCommon[];
};
export type SimilarList = { state: 'ok' | 'profile' | 'nopicks' | 'auth' | 'error'; count: number; items: SimilarItem[] };
export type SimilarAnswer =
  | { ok: true; matched: true; name: string; age: string | null; occ: string | null; count: number }
  | { ok: true; matched: false }
  | { ok: false; error: 'profile' | 'gone' | 'already' | 'limit' | 'daily' | 'network' };

const OCC: Record<string, { tr: string; en: string }> = {
  uni: { tr: 'Üniversite öğrencisi', en: 'University student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğrenci', en: 'Working student' },
  home: { tr: 'Evde', en: 'At home' },
};
const DP: Record<string, { tr: string; en: string }> = {
  night: { tr: 'gece', en: 'at night' },
  morning: { tr: 'sabah', en: 'in the morning' },
  noon: { tr: 'öğlen', en: 'in the afternoon' },
  evening: { tr: 'akşam', en: 'in the evening' },
};

export function similarWho(it: { age: string | null; occ: string | null }, lang: Lang): string {
  const tr = (lang as string) === 'tr';
  const o = it.occ && OCC[it.occ] ? (tr ? OCC[it.occ].tr : OCC[it.occ].en) : null;
  return [it.age?.replace('-', '–'), o].filter(Boolean).join(' · ') || (tr ? 'Sana benzeyen biri' : 'Someone like you');
}

export function commonLine(c: SimilarCommon, lang: Lang): string {
  const tr = (lang as string) === 'tr';
  const a = getCatalog()?.activities.find((x) => x.id === c.a);
  const emoji = a?.emoji || '✨';
  const name = a ? (tr ? a.tr : a.en) : c.a;
  const dp = c.dp && DP[c.dp] ? (tr ? DP[c.dp].tr : DP[c.dp].en) : null;
  return `${emoji} ${name}${dp ? ` · ${dp}` : ''}`;
}

export function commonEmojis(list: SimilarCommon[]): string {
  const cat = getCatalog();
  return list
    .map((c) => cat?.activities.find((x) => x.id === c.a)?.emoji || '✨')
    .slice(0, 3)
    .join(' ');
}

let cache: { at: number; data: SimilarList } | null = null;
const listeners = new Set<() => void>();
export function onSimilarChange(cb: () => void): () => void {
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

export async function getSimilar(force = false): Promise<SimilarList> {
  if (!force && cache && Date.now() - cache.at < 60_000) return cache.data;
  try {
    if (!(await ensureSession())) return { state: 'error', count: 0, items: [] };
    const { data, error } = await supabase.rpc('get_similar_people', { p_limit: 40 });
    if (error || !data) return cache?.data ?? { state: 'error', count: 0, items: [] };
    const st = (data as any).state;
    const items: SimilarItem[] = Array.isArray((data as any).items)
      ? (data as any).items.map((r: any) => ({
          u: String(r.u),
          age: typeof r.age === 'string' ? r.age : null,
          occ: typeof r.occ === 'string' ? r.occ : null,
          incoming: r.incoming === true,
          sent: r.sent === true,
          common: Array.isArray(r.common) ? r.common.map((c: any) => ({ a: String(c.a), dp: c.dp ?? null })) : [],
        }))
      : [];
    const out: SimilarList = {
      state: st === 'ok' || st === 'profile' || st === 'nopicks' || st === 'auth' ? st : 'error',
      count: Number((data as any).count) || 0,
      items,
    };
    cache = { at: Date.now(), data: out };
    return out;
  } catch {
    return cache?.data ?? { state: 'error', count: 0, items: [] };
  }
}

export async function answerSimilar(u: string, yes: boolean): Promise<SimilarAnswer> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('similar_answer', { p_other: u, p_yes: yes });
    if (error || !data) return { ok: false, error: 'network' };
    const r: any = data;
    // 1.7.0c: yalnızca sunucu kabul ettiyse listede "Teklif gitti" görünsün (günlük sınırda gitmemiş teklif "gitti" görünüyordu)
    if (cache && (r.ok || !yes)) {
      cache.data = {
        ...cache.data,
        items: yes
          ? cache.data.items.map((x) => (x.u === u ? { ...x, sent: true } : x)).filter((x) => !(r.matched && x.u === u))
          : cache.data.items.filter((x) => x.u !== u),
        count: Math.max(0, cache.data.count - (!yes || r.matched ? 1 : 0)),
      };
    }
    changed();
    if (r.ok && r.matched)
      return {
        ok: true,
        matched: true,
        name: String(r.name ?? ''),
        age: typeof r.age === 'string' ? r.age : null,
        occ: typeof r.occ === 'string' ? r.occ : null,
        count: Number(r.count) || 1,
      };
    if (r.ok) return { ok: true, matched: false };
    const e = r.error;
    return { ok: false, error: e === 'profile' || e === 'gone' || e === 'already' || e === 'limit' || e === 'daily' ? e : 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export function clearSimilarCache() {
  cache = null;
}

// Bildirimden ya da sonuç ekranındaki "Tümünü gör"den gelindiyse Arkadaşlar > Sana benzeyenler açılsın
let wantSeg = false;
const segListeners = new Set<() => void>();
export function requestSimilarSeg(): void {
  wantSeg = true;
  segListeners.forEach((f) => f());
}
export function takeSimilarSeg(): boolean {
  const v = wantSeg;
  wantSeg = false;
  return v;
}
export function onSimilarSegRequest(cb: () => void): () => void {
  segListeners.add(cb);
  return () => {
    segListeners.delete(cb);
  };
}
