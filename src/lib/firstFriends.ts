// 1.6.5g: İlk arkadaşını bul (yeni gelen) + "Sen yokken" (bildirim izni olmayana kaçırdıkları)
import { ensureSession, supabase } from '@/lib/supabase';

export type FirstFriendCand = { cand: string; liked: boolean; mins: number; activity: string | null };
export type FirstFriendResult =
  | { ok: true; matched: boolean; name: string | null }
  | { ok: false; error: 'profile' | 'gone' | 'already' | 'limit' | 'daily' | 'network' };
export type MissedSummary = { people: number; offers: number; selams: number; msgs: number; asks: number; likes: number };

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function getFirstFriends(activity: string | null): Promise<FirstFriendCand[]> {
  try {
    const r = await rpc<any>('get_first_friends', { p_activity: activity });
    if (!Array.isArray(r)) return [];
    return r.map((c: any) => ({
      cand: String(c.cand),
      liked: c.liked === true,
      mins: Number(c.mins) || 1,
      activity: typeof c.activity === 'string' ? c.activity : null,
    }));
  } catch {
    return [];
  }
}

export async function answerFirstFriend(cand: string, yes: boolean, activity: string | null): Promise<FirstFriendResult> {
  try {
    const r = await rpc<any>('answer_first_friend', { p_cand: cand, p_yes: yes, p_activity: activity });
    if (r?.ok) return { ok: true, matched: r.matched === true, name: typeof r.name === 'string' ? r.name : null };
    const e = r?.error;
    return { ok: false, error: e === 'profile' || e === 'gone' || e === 'already' || e === 'limit' || e === 'daily' ? e : 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function getMissedSummary(): Promise<MissedSummary | null> {
  try {
    const r = await rpc<any>('get_missed_summary', { p_since: null });
    if (!r) return null;
    return {
      people: Number(r.people) || 0,
      offers: Number(r.offers) || 0,
      selams: Number(r.selams) || 0,
      msgs: Number(r.msgs) || 0,
      asks: Number(r.asks) || 0,
      likes: Number(r.likes) || 0,
    };
  } catch {
    return null;
  }
}
