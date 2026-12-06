// 1.6.8a: Anın içinde küçük yardımcılar. İçerik bizim (Türkçe), sunucudaki tablolardan gelir.
// Sıkılıyorum / Boş boş oturuyorum / Erteliyorum → 3 kısa öneri. Yemek yapıyorum → istenince tarif.
import { ensureSession, supabase } from '@/lib/supabase';

export const SUGGEST_ACTS = ['bored', 'nothing', 'procrastinating'];
export const RECIPE_ACTS = ['cook'];

export type Suggestion = { key: string; emoji: string; tr: string; en: string; dur: number | null; action: string | null };
export type SuggestStat = { key: string; emoji: string; tr: string; en: string; pct: number };
export type SuggestBox = { items: Suggestion[]; picked: string | null; stats: SuggestStat[] | null };
export type Recipe = {
  key: string;
  emoji: string;
  tr: string;
  en: string;
  mins: number | null;
  serves: number | null;
  ing: string[];
  steps: string[];
  n: number; // bugün bunu seçen kişi
  mine: string | null; // bugün benim seçtiğim tarif
};
export type RecipeTop = { key: string; emoji: string; tr: string; en: string; n: number };

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

async function rpc(fn: string, args?: Record<string, unknown>): Promise<any> {
  if (!(await ensureSession())) return null;
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return null;
  return data;
}

export async function getSuggestions(activity: string, seen: string[] = []): Promise<SuggestBox | null> {
  try {
    const d = await rpc('get_extra_suggestions', { p_activity: activity, p_seen: seen });
    if (!d) return null;
    return {
      items: arr(d.items)
        .map((x: any) => ({ key: str(x?.key), emoji: str(x?.emoji), tr: str(x?.tr), en: str(x?.en), dur: Number(x?.dur) || null, action: x?.action ? str(x.action) : null }))
        .filter((x: Suggestion) => x.key),
      picked: d.picked ? str(d.picked) : null,
      stats: Array.isArray(d.stats)
        ? d.stats.map((x: any) => ({ key: str(x?.key), emoji: str(x?.emoji), tr: str(x?.tr), en: str(x?.en), pct: Number(x?.pct) || 0 }))
        : null,
    };
  } catch {
    return null;
  }
}

function parseRecipe(d: any): Recipe | null {
  if (!d || !d.key) return null;
  return {
    key: str(d.key),
    emoji: str(d.emoji),
    tr: str(d.tr),
    en: str(d.en),
    mins: Number(d.mins) || null,
    serves: Number(d.serves) || null,
    ing: arr(d.ing).map(String),
    steps: arr(d.steps).map(String),
    n: Number(d.n) || 0,
    mine: d.mine ? str(d.mine) : null,
  };
}

export async function getRecipe(seen: string[] = [], key: string | null = null): Promise<Recipe | null> {
  try {
    return parseRecipe(await rpc('get_recipe', { p_seen: seen, p_key: key }));
  } catch {
    return null;
  }
}

export async function getRecipeTop(): Promise<RecipeTop | null> {
  try {
    const d = await rpc('get_recipe_top');
    if (!d || !d.key) return null;
    return { key: str(d.key), emoji: str(d.emoji), tr: str(d.tr), en: str(d.en), n: Number(d.n) || 0 };
  } catch {
    return null;
  }
}

// Seçimi kaydet (günde bir öneri + bir tarif; yenisi eskisinin yerine geçer). Bugün bunu seçen kişi sayısını döner
export async function chooseExtra(kind: 'sug' | 'recipe', key: string): Promise<number | null> {
  try {
    const d = await rpc('choose_extra', { p_kind: kind, p_key: key });
    return d?.ok ? Number(d.n) || 1 : null;
  } catch {
    return null;
  }
}
