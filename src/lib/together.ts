// 1.6.9y: "Birlikte" oturumları. Herkes kendi yerinde, aynı saatte aynı şeyi yapar. Konuşma yok:
// canlı katılımcılar, hazır tezahüratlar, sonunda ortak başarı. Kurallar sunucuda.
import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';

export type TogetherKind = 'study' | 'reading' | 'remote' | 'sport' | 'match' | 'phone';
export type KindDef = { id: TogetherKind; emoji: string; tr: string; en: string; verbTr: string; verbEn: string; acts: string[]; cheers: string[] };

export const KINDS: KindDef[] = [
  { id: 'study', emoji: '📚', tr: 'Ders çalışma', en: 'Study', verbTr: 'ders çalışıyoruz', verbEn: 'studying', acts: ['study'], cheers: ['hadi', 'mola', 'son', 'bravo'] },
  { id: 'reading', emoji: '📖', tr: 'Kitap okuma', en: 'Reading', verbTr: 'kitap okuyoruz', verbEn: 'reading', acts: ['reading'], cheers: ['hadi', 'mola', 'son', 'bravo'] },
  { id: 'remote', emoji: '💻', tr: 'Evden çalışma', en: 'Remote work', verbTr: 'çalışıyoruz', verbEn: 'working', acts: ['remote', 'work'], cheers: ['hadi', 'mola', 'son', 'bravo'] },
  { id: 'sport', emoji: '🏃', tr: 'Spor', en: 'Workout', verbTr: 'spor yapıyoruz', verbEn: 'working out', acts: ['sport', 'walk'], cheers: ['hadi', 'su', 'son', 'bravo'] },
  { id: 'match', emoji: '⚽', tr: 'Maç izleme', en: 'Match', verbTr: 'maç izliyoruz', verbEn: 'watching the match', acts: ['match'], cheers: ['gol', 'penalti', 'hakem', 'kurtaris'] },
  { id: 'phone', emoji: '📵', tr: 'Telefonu bırakalım', en: 'Phone down', verbTr: 'telefonu bıraktık', verbEn: 'phones down', acts: ['scrolling', 'lying'], cheers: ['hadi', 'son', 'bravo'] },
];
export const CHEERS: Record<string, { emoji: string; tr: string; en: string }> = {
  hadi: { emoji: '💪', tr: 'Hadi!', en: 'Go!' },
  mola: { emoji: '☕', tr: 'Moladayım', en: 'On a break' },
  son: { emoji: '🔥', tr: 'Son düzlük!', en: 'Final stretch!' },
  bravo: { emoji: '👏', tr: 'Bravo', en: 'Bravo' },
  su: { emoji: '💧', tr: 'Su için!', en: 'Drink water!' },
  gol: { emoji: '⚽', tr: 'GOL!', en: 'GOAL!' },
  penalti: { emoji: '😱', tr: 'Penaltı!', en: 'Penalty!' },
  hakem: { emoji: '🙄', tr: 'Hakem!', en: 'Ref!' },
  kurtaris: { emoji: '🧤', tr: 'Ne kurtarış!', en: 'What a save!' },
};
export function kindDef(k: string): KindDef | null {
  return KINDS.find((x) => x.id === k) ?? null;
}
export function kindForActivity(actId: string | null | undefined): KindDef | null {
  if (!actId) return null;
  return KINDS.find((k) => k.acts.includes(actId)) ?? null;
}
export function kindName(k: KindDef, lang: Lang) {
  return (lang as string) === 'tr' ? k.tr : k.en;
}

export type Who = { me?: boolean; name?: string; age?: string | null; occ?: string | null };
export type SessionRow = {
  id: number;
  kind: TogetherKind;
  startsAt: number;
  endsAt: number;
  durMin: number;
  live: boolean;
  fixed: boolean;
  friendsOnly: boolean;
  n: number;
  friends: number;
  joined: boolean;
};
export type SessionList = { items: SessionRow[]; today: number };
export type RoomState = {
  id: number;
  kind: TogetherKind;
  startsAt: number;
  endsAt: number;
  durMin: number;
  skew: number; // sunucu saati - telefon saati (ms)
  joined: boolean;
  done: boolean;
  joinedAt: number | null;
  members: { who: Who; brk: boolean; done: boolean }[];
  n: number;
  doneN: number;
  cheers: { c: string; who: Who; at: number }[];
  today: number;
};
export type Mine = { id: number; kind: TogetherKind; startsAt: number; endsAt: number; n: number; skew: number } | null;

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
function parseWho(w: any): Who {
  if (!w || typeof w !== 'object') return {};
  return { me: w.me === true, name: typeof w.name === 'string' ? w.name : undefined, age: typeof w.age === 'string' ? w.age : null, occ: typeof w.occ === 'string' ? w.occ : null };
}

export async function listSessions(kind: TogetherKind | null): Promise<SessionList | null> {
  const r = await rpc<any>('together_list', { p_kind: kind });
  if (!r || !Array.isArray(r.items)) return null;
  return {
    today: Number(r.today) || 0,
    items: r.items
      .map((x: any) => ({
        id: Number(x.id),
        kind: x.kind,
        startsAt: ts(x.starts_at),
        endsAt: ts(x.ends_at),
        durMin: Number(x.dur_min) || 0,
        live: x.live === true,
        fixed: x.fixed === true,
        friendsOnly: x.friends_only === true,
        n: Number(x.n) || 0,
        friends: Number(x.friends) || 0,
        joined: x.joined === true,
      }))
      .filter((x: SessionRow) => x.id > 0 && !!kindDef(x.kind)),
  };
}
export type JoinError = 'over' | 'limit' | 'network';
export async function joinSession(id: number): Promise<true | JoinError> {
  const r = await rpc<any>('together_join', { p_id: id });
  if (r?.ok) {
    changed();
    return true;
  }
  return r?.error === 'over' || r?.error === 'limit' ? r.error : 'network';
}
export async function leaveSession(id: number): Promise<boolean> {
  const r = await rpc<any>('together_leave', { p_id: id });
  changed();
  return !!r?.ok;
}
export type CreateError = 'limit' | 'need_moment' | 'bad' | 'network';
export async function createSession(kind: TogetherKind, inMin: number, dur: number, friendsOnly: boolean): Promise<{ id: number } | CreateError> {
  const r = await rpc<any>('together_create', { p_kind: kind, p_in_min: inMin, p_dur: dur, p_friends_only: friendsOnly });
  if (r?.ok) {
    changed();
    return { id: Number(r.id) };
  }
  return r?.error === 'limit' || r?.error === 'need_moment' || r?.error === 'bad' ? r.error : 'network';
}
export async function getRoom(id: number): Promise<RoomState | null> {
  const r = await rpc<any>('together_state', { p_id: id });
  if (!r || r.error) return null;
  return {
    id: Number(r.id),
    kind: r.kind,
    startsAt: ts(r.starts_at),
    endsAt: ts(r.ends_at),
    durMin: Number(r.dur_min) || 0,
    skew: ts(r.now) ? ts(r.now) - Date.now() : 0,
    joined: r.joined === true,
    done: r.done === true,
    joinedAt: r.joined_at ? ts(r.joined_at) : null,
    members: (Array.isArray(r.members) ? r.members : []).map((m: any) => ({ who: parseWho(m.who), brk: m.brk === true, done: m.done === true })),
    n: Number(r.n) || 0,
    doneN: Number(r.done_n) || 0,
    cheers: (Array.isArray(r.cheers) ? r.cheers : []).map((c: any) => ({ c: String(c.c), who: parseWho(c.who), at: ts(c.at) })),
    today: Number(r.today) || 0,
  };
}
export async function sendCheer(id: number, cheer: string): Promise<true | 'slow' | 'error'> {
  const r = await rpc<any>('together_cheer', { p_id: id, p_cheer: cheer });
  if (r?.ok) return true;
  return r?.error === 'slow' ? 'slow' : 'error';
}
export async function finishSession(id: number): Promise<{ ok: true; count: number; doneN: number } | { ok: false; error: string }> {
  const r = await rpc<any>('together_done', { p_id: id });
  if (r?.ok) {
    changed();
    return { ok: true, count: Number(r.count) || 1, doneN: Number(r.done_n) || 1 };
  }
  return { ok: false, error: String(r?.error ?? 'network') };
}
export async function getMine(): Promise<Mine> {
  const r = await rpc<any>('together_mine');
  if (!r || !r.id) return null;
  return { id: Number(r.id), kind: r.kind, startsAt: ts(r.starts_at), endsAt: ts(r.ends_at), n: Number(r.n) || 0, skew: ts(r.now) ? ts(r.now) - Date.now() : 0 };
}

// değişince kart / şerit / oda tazelensin
const listeners = new Set<() => void>();
export function onTogetherChange(cb: () => void): () => void {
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

// odayı her yerden aç (kart, şerit, bildirim)
let pendingRoom: number | null = null;
const roomListeners = new Set<(id: number) => void>();
export function openTogetherRoom(id: number): void {
  if (roomListeners.size) roomListeners.forEach((f) => f(id));
  else pendingRoom = id;
}
export function onOpenTogetherRoom(cb: (id: number) => void): () => void {
  roomListeners.add(cb);
  if (pendingRoom) {
    const id = pendingRoom;
    pendingRoom = null;
    setTimeout(() => cb(id), 300);
  }
  return () => {
    roomListeners.delete(cb);
  };
}

const OCC: Record<string, { tr: string; en: string }> = {
  uni: { tr: 'Öğrenci', en: 'Student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğr.', en: 'Work + study' },
  home: { tr: 'Evde', en: 'At home' },
};
export function whoLabel(w: Who, lang: Lang): string {
  const tr = (lang as string) === 'tr';
  if (w.me) return tr ? 'Sen' : 'You';
  if (w.name) return w.name;
  const o = w.occ && OCC[w.occ] ? (tr ? OCC[w.occ].tr : OCC[w.occ].en) : null;
  return [w.age?.replace('-', '–'), o].filter(Boolean).join(' · ') || (tr ? 'Biri' : 'Someone');
}
export function clock(ms: number): string {
  const d = new Date(ms + 3 * 3600 * 1000); // İstanbul
  return d.toISOString().slice(11, 16);
}
export function durLabel(min: number, lang: Lang): string {
  const tr = (lang as string) === 'tr';
  if (min === 75) return tr ? '25 dk × 3' : '25 min × 3';
  if (min >= 60 && min % 60 === 0) return tr ? `${min / 60} saat` : `${min / 60} h`;
  return tr ? `${min} dk` : `${min} min`;
}
