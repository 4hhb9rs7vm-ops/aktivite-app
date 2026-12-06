// 1.6.0: Aktivite listesi, gruplar, alt sorular ve hazır tepkiler sunucudan gelir (get_catalog).
// Yeni aktivite, alt soru ya da tepki eklemek için build gerekmez; SQL ile cat_* tablolarına satır eklenir.
// Uygulama son katalogu telefonda saklar; sunucuya ulaşamazsa saklanan, o da yoksa uygulamadaki gömülü liste kullanılır.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';

export type Palette = 'indigo' | 'teal' | 'amber' | 'rose';
export type CatGroup = { id: string; tr: string; en: string };
export type CatActivity = {
  id: string;
  group: string | null;
  tr: string;
  en: string;
  emoji: string | null;
  palette: Palette;
  sort: number;
  mood: boolean;
  sensitive: boolean;
  world: number;
  peaks: { hour: number; spread: number }[];
  isNew: boolean;
  lockMin?: number; // 1.6.1: an kilidi (dk). Mola / çay 15, yemek / telefon 20, diğerleri 30
  // 1.6.4r: listede görünme saatleri (İstanbul saati değil, telefonun saati). null: her zaman. Ör. Uyuyorum 21–05
  fromH?: number | null;
  toH?: number | null;
  also: string[]; // 1.6.7: başka gruplarda da görünsün (ör. spor hem Evde hem Dışarıda)
};
// 1.6.3: cevap seçeneği de saate/güne bağlı olabilir (yalnızca tepki cevaplarında kullanılır)
export type CatOption = { key: string; tr: string; en: string; fromH?: number | null; toH?: number | null; dows?: number[] | null };
// 1.6.1: sticky → kişiye ait soru (takım, iş alanı, platform): bir kez sorulur, sonra son cevap kendiliğinden gider
export type CatSub = { activity: string; q_tr: string; q_en: string; group_tr: string; group_en: string; options: CatOption[]; sticky?: boolean };
export type CatReaction = {
  scope: string; // aktivite id, 'mood' ya da '*'
  key: string;
  emoji: string;
  tr: string;
  en: string;
  kind: 'react' | 'ask';
  replies: CatOption[] | null;
  // 1.6.0c: saate/güne göre tepki (Günaydın, İyi geceler, Hafta bitti…). İstanbul saati; null: her zaman
  fromH: number | null;
  toH: number | null;
  dows: number[] | null; // 0: Pazar … 6: Cumartesi
};
export type CatSettings = {
  reactionFirst: boolean; // kaydırılabilir kartta önce tepki mi (yoksa önce alt soru)
  latestVersion: number; // mağazadaki son sürüm (1.6.0 = 10600)
  minVersion: number; // bunun altındakilere ısrarlı uyarı (0: kapalı)
};
// 1.6.1: Plan anı seçenekleri (cat_plans). activities: o planla eşleşen anlar (boşsa eşleşme aranmaz)
export type CatPlan = { key: string; emoji: string; tr: string; en: string; activities: string[] };
export type Catalog = {
  groups: CatGroup[];
  activities: CatActivity[];
  subs: CatSub[];
  reactions: CatReaction[];
  settings: CatSettings;
  plans?: CatPlan[];
};

const KEY = 'catalog_v1';
const ID_RE = /^[a-z_]{2,24}$/;
const KEY_RE = /^[a-z0-9_]{1,24}$/;
const PALETTES: Palette[] = ['indigo', 'teal', 'amber', 'rose'];

let current: Catalog | null = null;

const str = (v: unknown, max = 80): string | null => (typeof v === 'string' && v.trim() && v.length <= max ? v : null);

function options(v: unknown): CatOption[] | null {
  if (!Array.isArray(v)) return null;
  const out: CatOption[] = [];
  for (const o of v) {
    const key = str(o?.key, 24);
    const tr = str(o?.tr);
    const en = str(o?.en);
    if (!key || !KEY_RE.test(key) || !tr || !en) continue;
    const h = (x: unknown) => (typeof x === 'number' && x >= 0 && x <= 24 ? x : null);
    const dows = Array.isArray(o?.dows) ? o.dows.map(Number).filter((n: number) => n >= 0 && n <= 6) : null;
    const fromH = h(o?.from_h);
    const toH = h(o?.to_h);
    if (fromH !== null || (dows && dows.length)) out.push({ key, tr, en, fromH, toH, dows: dows && dows.length ? dows : null });
    else out.push({ key, tr, en });
  }
  return out.length ? out : null;
}

// Sunucudan ya da telefondan gelen veriyi doğrula; bozuk satırları at. Kullanılamazsa null.
export function sanitizeCatalog(d: any): Catalog | null {
  if (!d || typeof d !== 'object') return null;
  const groups: CatGroup[] = [];
  for (const g of Array.isArray(d.groups) ? d.groups : []) {
    const id = str(g?.id, 24);
    const tr = str(g?.tr);
    const en = str(g?.en);
    if (id && ID_RE.test(id) && tr && en) groups.push({ id, tr, en });
  }
  const groupIds = new Set(groups.map((g) => g.id));
  const activities: CatActivity[] = [];
  for (const a of Array.isArray(d.activities) ? d.activities : []) {
    const id = str(a?.id, 24);
    const tr = str(a?.tr);
    const en = str(a?.en);
    if (!id || !ID_RE.test(id) || !tr || !en) continue;
    const peaks = Array.isArray(a.peaks)
      ? a.peaks
          .map((p: any) => ({ hour: Number(p?.hour), spread: Number(p?.spread) }))
          .filter((p: { hour: number; spread: number }) => Number.isFinite(p.hour) && Number.isFinite(p.spread) && p.spread > 0)
      : [];
    const group = str(a.group, 24);
    activities.push({
      id,
      group: group && groupIds.has(group) ? group : null,
      tr,
      en,
      emoji: str(a.emoji, 16),
      palette: PALETTES.includes(a.palette) ? a.palette : 'indigo',
      sort: Number(a.sort) || 0,
      mood: a.mood === true,
      sensitive: a.sensitive === true,
      world: Number(a.world) > 0 ? Number(a.world) : 3,
      peaks: peaks.length ? peaks : [{ hour: 12, spread: 6 }],
      isNew: a.is_new === true,
      lockMin: Number(a.lock_min) >= 5 && Number(a.lock_min) <= 120 ? Number(a.lock_min) : 30,
      fromH: typeof a.from_h === 'number' && a.from_h >= 0 && a.from_h <= 24 ? a.from_h : null,
      toH: typeof a.to_h === 'number' && a.to_h >= 0 && a.to_h <= 24 ? a.to_h : null,
      also: Array.isArray(a.also) ? a.also.map(String).filter((g: string) => groupIds.has(g)) : [],
    });
  }
  const subs: CatSub[] = [];
  for (const s of Array.isArray(d.subs) ? d.subs : []) {
    const activity = str(s?.activity, 24);
    const opts = options(s?.options);
    const q_tr = str(s?.q_tr);
    const q_en = str(s?.q_en);
    const group_tr = str(s?.group_tr);
    const group_en = str(s?.group_en);
    if (activity && opts && q_tr && q_en && group_tr && group_en) subs.push({ activity, q_tr, q_en, group_tr, group_en, options: opts, sticky: s?.sticky === true });
  }
  const reactions: CatReaction[] = [];
  for (const r of Array.isArray(d.reactions) ? d.reactions : []) {
    const scope = str(r?.scope, 24);
    const key = str(r?.key, 24);
    const emoji = str(r?.emoji, 16);
    const tr = str(r?.tr);
    const en = str(r?.en);
    if (!scope || !key || !KEY_RE.test(key) || !emoji || !tr || !en) continue;
    const h = (v: unknown) => (typeof v === 'number' && v >= 0 && v <= 24 ? v : null);
    const dows = Array.isArray(r.dows) ? r.dows.map(Number).filter((n: number) => n >= 0 && n <= 6) : null;
    reactions.push({
      scope,
      key,
      emoji,
      tr,
      en,
      kind: r.kind === 'ask' ? 'ask' : 'react',
      replies: options(r.replies),
      fromH: h(r.from_h),
      toH: h(r.to_h),
      dows: dows && dows.length ? dows : null,
    });
  }
  // Güvenlik: liste bariz eksikse (yanlış bir SQL sonrası) uygulamanın gömülü listesiyle devam et
  if (activities.filter((a) => !a.mood && a.group).length < 5 || groups.length < 1) return null;
  const st = d.settings && typeof d.settings === 'object' ? d.settings : {};
  const settings: CatSettings = {
    reactionFirst: st.slot_reaction_first === undefined ? true : Number(st.slot_reaction_first) !== 0,
    latestVersion: Number(st.latest_version) || 0,
    minVersion: Number(st.min_version) || 0,
  };
  const plans: CatPlan[] = [];
  for (const p of Array.isArray(d.plans) ? d.plans : []) {
    const key = str(p?.key, 24);
    const emoji = str(p?.emoji, 16);
    const tr = str(p?.tr);
    const en = str(p?.en);
    if (!key || !KEY_RE.test(key) || !emoji || !tr || !en) continue;
    const acts = Array.isArray(p.activities) ? p.activities.filter((x: unknown) => typeof x === 'string' && ID_RE.test(x)) : [];
    plans.push({ key, emoji, tr, en, activities: acts });
  }
  return { groups, activities, subs, reactions, settings, plans };
}

// '1.5.9' -> 10509 (sunucudaki app_version_code ile aynı)
export function versionCode(v: string | null | undefined): number {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v ?? '');
  return m ? Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]) : 0;
}

export function getCatalog(): Catalog | null {
  return current;
}

export async function loadCachedCatalog(): Promise<Catalog | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const c = raw ? sanitizeCatalog(JSON.parse(raw)) : null;
    if (c) current = c;
    return c;
  } catch {
    return null;
  }
}

// Sunucudan taze katalog. Değişmediyse null döner (gereksiz yeniden çizim olmasın).
export async function refreshCatalog(): Promise<Catalog | null> {
  try {
    const { data, error } = await supabase.rpc('get_catalog', { p_v: 2 });
    if (error || !data) return null;
    const c = sanitizeCatalog(data);
    if (!c) return null;
    const raw = JSON.stringify(data);
    const old = await AsyncStorage.getItem(KEY).catch(() => null);
    current = c;
    if (old === raw) return null;
    await AsyncStorage.setItem(KEY, raw).catch(() => {});
    return c;
  } catch {
    return null;
  }
}

export function isSensitiveActivity(id: string): boolean {
  return !!current?.activities.find((a) => a.id === id)?.sensitive;
}

// Bir aktivitenin bütün tepkileri, saatten bağımsız (sunucudaki reaction_scope ile aynı kural)
function allReactionsFor(activityId: string): CatReaction[] {
  if (!current) return [];
  const a = current.activities.find((x) => x.id === activityId);
  if (!a || a.sensitive) return [];
  const own = current.reactions.filter((r) => r.scope === activityId);
  if (own.length) return own;
  return current.reactions.filter((r) => r.scope === (a.mood ? 'mood' : '*'));
}

// İstanbul saati ve günü (telefonun saat diliminden bağımsız)
function istanbulNow(): { h: number; dow: number } {
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  return { h: d.getUTCHours(), dow: d.getUTCDay() };
}

export function isTimedReaction(r: CatReaction): boolean {
  return r.fromH !== null || r.dows !== null;
}

// Saati gelmiş mi: 23–4 gibi gece yarısını aşan aralıklar da olur
export function reactionInTime(r: CatReaction): boolean {
  const { h, dow } = istanbulNow();
  if (r.dows && !r.dows.includes(dow)) return false;
  if (r.fromH === null || r.toH === null) return true;
  return r.fromH <= r.toH ? h >= r.fromH && h < r.toH : h >= r.fromH || h < r.toH;
}

// Saat başı değişen sıra: aynı saatte herkes aynı seçimi görür, saat değişince başka biri gelir
function hourSeed(activityId: string): number {
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  let x = Math.floor(d.getTime() / 3600000);
  for (const ch of activityId) x = (x * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return x;
}

// Tepki kutusunda gösterilecekler.
// 1.6.3: soru en fazla bir tane: saati gelmiş saatli sorular önce, yoksa saatsizlerden saat başı biri.
//   Tepkiler: saatsizlerin hepsi, saati gelmiş saatlilerden saat başı biri. Gönderilen (keep) her zaman kalır.
export function reactionsFor(activityId: string, keep?: string | null): CatReaction[] {
  const all = allReactionsFor(activityId);
  const seed = hourSeed(activityId);
  const pick = <T,>(list: T[]): T | null => (list.length ? list[seed % list.length] : null);
  const asks = all.filter((r) => r.kind === 'ask' && reactionInTime(r));
  const timedAsks = asks.filter(isTimedReaction);
  const ask = pick(timedAsks.length ? timedAsks : asks);
  const timedReact = pick(all.filter((r) => r.kind === 'react' && isTimedReaction(r) && reactionInTime(r)));
  return all.filter((r) => {
    if (r.key === keep) return true;
    if (r.kind === 'ask') return r === ask;
    if (!isTimedReaction(r)) return true;
    return r === timedReact;
  });
}

// 1.6.3: cevaplanırken gösterilecek seçenekler: saati gelmemiş cevaplar çıkmaz
export function repliesNow(r: CatReaction): CatOption[] | null {
  if (!r.replies) return null;
  const { h, dow } = istanbulNow();
  const ok = (o: CatOption) => {
    if (o.dows && !o.dows.includes(dow)) return false;
    if (o.fromH === null || o.fromH === undefined || o.toH === null || o.toH === undefined) return true;
    return o.fromH <= o.toH ? h >= o.fromH && h < o.toH : h >= o.fromH || h < o.toH;
  };
  const list = r.replies.filter(ok);
  return list.length ? list : r.replies;
}

// Mesaj kutusu ve bildirimler için: saati geçmiş olsa da bul
export function findReaction(activityId: string, key: string): CatReaction | null {
  return allReactionsFor(activityId).find((r) => r.key === key) ?? null;
}
