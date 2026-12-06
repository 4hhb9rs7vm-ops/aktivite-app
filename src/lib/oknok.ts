// 1.6.5a: OK mu NOK mu? Günde 5 kart, herkese aynı. Arkadaşlar birbirinin cevabını görür.
import { dropShared, shared } from '@/lib/shared';
import { ensureSession, supabase } from '@/lib/supabase';

export type OkNokFriendAnswer = { id: string; name: string; ok: boolean };
export type OkNokCard = {
  id: string;
  emoji: string;
  tr: string;
  en: string;
  mine: boolean | null;
  okN: number;
  total: number;
  friends: OkNokFriendAnswer[];
};
export type OkNokFriendScore = { id: string; name: string; same: number; common: number };
export type OkNokToday = {
  day: string;
  streak: number; // art arda 5/5 bitirilen gün sayısı
  cards: OkNokCard[];
  friends: OkNokFriendScore[];
  idle: { id: string; name: string }[];
};
export type OkNokMatch = { cand: string; n: number; likedMe: boolean };

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

function parseToday(r: any): OkNokToday | null {
  if (!r || !Array.isArray(r.cards)) return null;
  return {
    day: String(r.day ?? ''),
    streak: Number(r.streak) || 0,
    cards: r.cards.map((c: any) => ({
      id: String(c.id),
      emoji: String(c.emoji ?? ''),
      tr: String(c.tr ?? ''),
      en: String(c.en ?? ''),
      mine: typeof c.mine === 'boolean' ? c.mine : null,
      okN: Number(c.ok_n) || 0,
      total: Number(c.total) || 0,
      friends: Array.isArray(c.friends)
        ? c.friends.map((f: any) => ({ id: String(f.id), name: String(f.name ?? ''), ok: f.ok === true }))
        : [],
    })),
    friends: Array.isArray(r.friends)
      ? r.friends.map((f: any) => ({
          id: String(f.id),
          name: String(f.name ?? ''),
          same: Number(f.same) || 0,
          common: Number(f.common) || 0,
        }))
      : [],
    idle: Array.isArray(r.idle) ? r.idle.map((f: any) => ({ id: String(f.id), name: String(f.name ?? '') })) : [],
  };
}

// 1.6.5d: alt menüdeki nokta için değişiklik bildirimi
const listeners = new Set<() => void>();
export function onOkNokChanged(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export async function okNokPending(): Promise<boolean> {
  const d = await getOkNokToday();
  return !!d && d.cards.length > 0 && d.cards.some((c) => c.mine === null);
}

export async function getOkNokToday(): Promise<OkNokToday | null> {
  try {
    return parseToday(await shared('oknok', () => rpc('get_oknok_today')));
  } catch {
    return null;
  }
}

export async function answerOkNok(card: string, ok: boolean): Promise<OkNokToday | null> {
  try {
    dropShared('oknok');
    const r = parseToday(await rpc('answer_oknok', { p_card: card, p_ok: ok }));
    listeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
    return r;
  } catch {
    return null;
  }
}

export async function getOkNokMatch(): Promise<OkNokMatch | null> {
  try {
    const r = await rpc<any>('get_oknok_match');
    if (!r?.cand) return null;
    return { cand: String(r.cand), n: Number(r.n) || 5, likedMe: r.liked_me === true };
  } catch {
    return null;
  }
}

export type OkNokMatchResult =
  | { ok: true; matched: boolean; name: string | null }
  | { ok: false; error: 'profile' | 'gone' | 'already' | 'limit' | 'network' };

export async function answerOkNokMatch(cand: string, yes: boolean): Promise<OkNokMatchResult> {
  try {
    const r = await rpc<any>('answer_oknok_match', { p_cand: cand, p_yes: yes });
    if (r?.ok) return { ok: true, matched: r.matched === true, name: typeof r.name === 'string' ? r.name : null };
    const e = r?.error;
    return { ok: false, error: e === 'profile' || e === 'gone' || e === 'already' || e === 'limit' ? e : 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}
