// 1.6.6v: Kulüpler. Her an için bir kulüp; sadece o anki anının kulübüne girilir (kulüp an seçtirmez).
// Sayı gösterilmez: yoğunluk (Sakin / Hareketli / Kalabalık) ve oranlar. Veriler sunucuda 2 dakikada bir
// tek seferde hazırlanır (club_snapshots); burada tek istekle okunur.
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

export type ClubDensity = 'calm' | 'busy' | 'crowd';
export type ClubOpt = { key: string; tr: string; en: string };
export type ClubTapDef = { key: string; e: string };
export type ClubShare = { key: string; share: number; tr?: string; en?: string };
export type Club = {
  id: string;
  activity: string;
  acts: string[]; // 1.6.6y: kulübün kapsadığı anlar (boş = Meydan: kulübü olmayan tüm anlar)
  emoji: string;
  nameTr: string;
  nameEn: string;
  vibeTr: string;
  vibeEn: string;
  mode: 'quiet' | 'social';
  qTr: string | null;
  qEn: string | null;
  opts: ClubOpt[];
  taps: ClubTapDef[];
  color: string;
  density: ClubDensity;
  teams: ClubShare[] | null; // anın ikinci sorusunun bugünkü dağılımı (3 kişiden azsa null)
  q: ClubShare[] | null; // kulüp sorusunun dağılımı
  topTaps: string[] | null; // en çok kullanılan sessiz tepkiler
  entered: boolean;
  myAnswer: string | null;
  myTaps: string[];
};
export type ClubsState = { myActivity: string | null; clubs: Club[] };

function parseShares(x: any): ClubShare[] | null {
  if (!Array.isArray(x) || !x.length) return null;
  return x
    .map((s: any) => ({ key: String(s?.key ?? ''), share: Number(s?.share) || 0, tr: typeof s?.tr === 'string' ? s.tr : undefined, en: typeof s?.en === 'string' ? s.en : undefined }))
    .filter((s: ClubShare) => s.key);
}

export async function getClubs(): Promise<ClubsState | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_clubs');
    if (error || !data || (data as any).error) return null;
    const r = data as any;
    const clubs: Club[] = (Array.isArray(r.clubs) ? r.clubs : []).map((c: any) => ({
      id: String(c.id),
      activity: String(c.activity),
      acts: Array.isArray(c.acts) ? c.acts.map(String) : [],
      emoji: String(c.emoji ?? ''),
      nameTr: String(c.name_tr ?? ''),
      nameEn: String(c.name_en ?? ''),
      vibeTr: String(c.vibe_tr ?? ''),
      vibeEn: String(c.vibe_en ?? ''),
      mode: c.mode === 'quiet' ? 'quiet' : 'social',
      qTr: typeof c.q_tr === 'string' ? c.q_tr : null,
      qEn: typeof c.q_en === 'string' ? c.q_en : null,
      opts: Array.isArray(c.opts) ? c.opts.map((o: any) => ({ key: String(o.key), tr: String(o.tr ?? ''), en: String(o.en ?? '') })) : [],
      taps: Array.isArray(c.taps) ? c.taps.map((o: any) => ({ key: String(o.key), e: String(o.e ?? '') })) : [],
      color: typeof c.color === 'string' ? c.color : '#4F46E5',
      density: c.data?.density === 'crowd' ? 'crowd' : c.data?.density === 'busy' ? 'busy' : 'calm',
      teams: parseShares(c.data?.teams),
      q: parseShares(c.data?.q),
      topTaps: Array.isArray(c.data?.taps) ? c.data.taps.map(String) : null,
      entered: c.entered === true,
      myAnswer: typeof c.my_answer === 'string' ? c.my_answer : null,
      myTaps: Array.isArray(c.my_taps) ? c.my_taps.map(String) : [],
    }));
    return { myActivity: typeof r.my_activity === 'string' ? r.my_activity : null, clubs };
  } catch {
    return null;
  }
}

async function call(fn: string, args: Record<string, unknown>): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { data, error } = await supabase.rpc(fn, args);
    return !error && (data as any)?.ok === true;
  } catch {
    return false;
  }
}

// Kulübe giriş: anın bu dönem için kilitlenir (2 dk'lık düzeltme hakkı biter). Ana ekran dinler.
const enterListeners = new Set<() => void>();
export function onClubEntered(cb: () => void): () => void {
  enterListeners.add(cb);
  return () => {
    enterListeners.delete(cb);
  };
}
export async function clubEnter(id: string): Promise<boolean> {
  const ok = await call('club_enter', { p_club: id });
  track('club_enter', { club: id, ok });
  if (ok)
    enterListeners.forEach((f) => {
      try {
        f();
      } catch {}
    });
  return ok;
}
export async function clubAnswer(id: string, key: string): Promise<boolean> {
  const ok = await call('club_answer', { p_club: id, p_key: key });
  track('club_answer', { club: id, key, ok });
  return ok;
}
export async function clubTap(id: string, key: string): Promise<boolean> {
  const ok = await call('club_tap', { p_club: id, p_key: key });
  track('club_tap', { club: id, key, ok });
  return ok;
}

// ---- 1.6.6x: kulüp duvarı + saatin sorusu ----
export type ClubLine = { key: string; tr: string; en: string };
export type ClubPost = {
  id: number;
  tr: string;
  en: string;
  nick: string;
  mine: boolean;
  mins: number;
  emojis: { key: string; many: boolean }[];
  topReply: { key: string; many: boolean } | null;
  myEmoji: string | null;
  myReply: string | null;
};
export type ClubQuestion = {
  key: string;
  tr: string;
  en: string;
  opts: { key: string; tr: string; en: string }[];
  results: { key: string; share: number }[] | null;
  my: string | null;
  minsLeft: number;
};
export type ClubWall = {
  lines: ClubLine[];
  replies: ClubLine[];
  postsLeft: number;
  posts: ClubPost[];
  question: ClubQuestion | null;
  prev: { tr: string; en: string; win: { tr: string; en: string } | null } | null;
};

export async function getClubWall(id: string): Promise<ClubWall | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_club_wall', { p_club: id });
    if (error || !data || (data as any).error) return null;
    const r = data as any;
    const line = (x: any): ClubLine => ({ key: String(x?.key ?? ''), tr: String(x?.tr ?? ''), en: String(x?.en ?? '') });
    return {
      lines: Array.isArray(r.lines) ? r.lines.map(line) : [],
      replies: Array.isArray(r.replies) ? r.replies.map(line) : [],
      postsLeft: Number(r.posts_left) || 0,
      posts: Array.isArray(r.posts)
        ? r.posts.map((p: any) => ({
            id: Number(p.id),
            tr: String(p.tr ?? ''),
            en: String(p.en ?? ''),
            nick: String(p.nick ?? ''),
            mine: p.mine === true,
            mins: Number(p.mins) || 0,
            emojis: Array.isArray(p.emojis) ? p.emojis.map((e: any) => ({ key: String(e.key), many: e.many === true })) : [],
            topReply: p.top_reply ? { key: String(p.top_reply.key), many: p.top_reply.many === true } : null,
            myEmoji: typeof p.my_emoji === 'string' ? p.my_emoji : null,
            myReply: typeof p.my_reply === 'string' ? p.my_reply : null,
          }))
        : [],
      question: r.question
        ? {
            key: String(r.question.key),
            tr: String(r.question.tr ?? ''),
            en: String(r.question.en ?? ''),
            opts: Array.isArray(r.question.opts) ? r.question.opts.map(line) : [],
            results: Array.isArray(r.question.results) ? r.question.results.map((x: any) => ({ key: String(x.key), share: Number(x.share) || 0 })) : null,
            my: typeof r.question.my === 'string' ? r.question.my : null,
            minsLeft: Number(r.question.mins_left) || 0,
          }
        : null,
      prev: r.prev ? { tr: String(r.prev.tr ?? ''), en: String(r.prev.en ?? ''), win: r.prev.win ? { tr: String(r.prev.win.tr ?? ''), en: String(r.prev.win.en ?? '') } : null } : null,
    };
  } catch {
    return null;
  }
}
export type ClubActError = 'limit' | 'dup' | 'own' | 'not_your_moment' | 'network';
async function act(fn: string, args: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: ClubActError }> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return { ok: false, error: 'network' };
    if ((data as any)?.ok) return { ok: true };
    const e = (data as any)?.error;
    return { ok: false, error: ['limit', 'dup', 'own', 'not_your_moment'].includes(e) ? e : 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}
export function clubPost(id: string, line: string) {
  track('club_post', { club: id, line });
  return act('club_post', { p_club: id, p_line: line });
}
export function clubReact(post: number, kind: 'emoji' | 'reply', key: string) {
  track('club_react', { kind, key });
  return act('club_react', { p_post: post, p_kind: kind, p_key: key });
}
export function clubVote(id: string, opt: string) {
  track('club_vote', { club: id, opt });
  return act('club_vote', { p_club: id, p_opt: opt });
}
// 1.6.9d: şikâyet nedeni ölçülür (ad / avatar mı, içerik mi)
export function clubReport(post: number, reason: 'name' | 'rude' = 'rude') {
  track('club_report', { reason });
  return act('club_report', { p_post: post });
}

// 1.6.7: "yazına tepki geldi" bildirimine dokununca Mesajlar › Kulüpler açılsın
let wantClubsSeg = false;
const segListeners = new Set<() => void>();
export function requestClubsSeg(): void {
  wantClubsSeg = true;
  segListeners.forEach((f) => {
    try {
      f();
    } catch {}
  });
}
export function takeClubsSeg(): boolean {
  const v = wantClubsSeg;
  wantClubsSeg = false;
  return v;
}
export function onClubsSegRequest(cb: () => void): () => void {
  segListeners.add(cb);
  return () => {
    segListeners.delete(cb);
  };
}
