// 1.6.5c: Arkadaşlarına toplu sor ("Ne yapıyorsun?")
// Kurallar sunucuda: an seçmeyen soramaz · tek seferde 3 kişi · günde 2 kez · bir kişi günde en fazla 2 soru alır.
import { ensureSession, supabase } from '@/lib/supabase';

export type NudgeCandidate = { id: string; name: string; blocked: boolean };
export type NudgeAsked = { id: string; name: string; answered: boolean; activity: string | null };
export type NudgeState = {
  activity: string | null; // benim şu anki anım (yoksa soramam)
  preview: string | null; // arkadaşa gidecek bildirim metni
  used: number;
  maxBatches: number;
  perBatch: number;
  candidates: NudgeCandidate[];
  asked: NudgeAsked[];
};
export type NudgeSkip = { id: string; name: string | null; reason: 'picked' | 'already' | 'closed' | 'limit' | 'not_friend' };
export type NudgeSendResult =
  | { ok: true; sent: number; skipped: NudgeSkip[]; used: number }
  | { ok: false; error: 'no_moment' | 'used' | 'empty' | 'too_many' | 'network' };

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function getNudgeState(): Promise<NudgeState | null> {
  try {
    const r = await rpc<any>('get_nudge_state');
    if (!r) return null;
    return {
      activity: typeof r.activity === 'string' ? r.activity : null,
      preview: typeof r.preview === 'string' ? r.preview : null,
      used: Number(r.used) || 0,
      maxBatches: Number(r.max_batches) || 2,
      perBatch: Number(r.per_batch) || 3,
      candidates: Array.isArray(r.candidates)
        ? r.candidates.map((c: any) => ({ id: String(c.id), name: String(c.name ?? ''), blocked: c.blocked === true }))
        : [],
      asked: Array.isArray(r.asked)
        ? r.asked.map((a: any) => ({
            id: String(a.id),
            name: String(a.name ?? ''),
            answered: a.answered === true,
            activity: typeof a.activity === 'string' ? a.activity : null,
          }))
        : [],
    };
  } catch {
    return null;
  }
}

export async function sendNudge(targets: string[]): Promise<NudgeSendResult> {
  try {
    const r = await rpc<any>('send_friend_nudge', { p_targets: targets });
    if (r?.ok) {
      return {
        ok: true,
        sent: Number(r.sent) || 0,
        used: Number(r.used) || 0,
        skipped: Array.isArray(r.skipped)
          ? r.skipped.map((s: any) => ({ id: String(s.id), name: typeof s.name === 'string' ? s.name : null, reason: s.reason }))
          : [],
      };
    }
    const e = r?.error;
    return { ok: false, error: e === 'no_moment' || e === 'used' || e === 'empty' || e === 'too_many' ? e : 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}
