// 1.6.5h: Arkadaş oyunları: Taş Kağıt Makas (ilk 3), XOX, Sayı Tut (ilk 2 tur). Kurallar sunucuda.
import { ensureSession, supabase } from '@/lib/supabase';

export type GameKind = 'rps' | 'xox' | 'num';
export type RpsPick = 'r' | 'p' | 's';
export type Game = {
  id: number;
  kind: GameKind;
  status: 'invited' | 'active' | 'done' | 'declined' | 'expired' | 'cancelled';
  mineInvite: boolean;
  seen: boolean; // 1.6.9d: davet karşı tarafça görüldü (yalnızca davet edene anlamlı)
  myTurn: boolean;
  winner: 'me' | 'them' | null;
  updatedAt: string;
  state: any; // türüne göre (sunucu gizli bilgileri saklar)
};
export type GamesState = {
  meMoment: boolean;
  levels: Partial<Record<GameKind, number>>; // 1.6.5h: sadece benim sayılan kazançlarım (başkası görmez)
  invitesLeft: number;
  scores: Partial<Record<GameKind, { me: number; them: number }>>;
  games: Game[];
};
export type GameError = 'no_moment' | 'daily' | 'not_friend' | 'gone' | 'wait' | 'bad' | 'not_active' | 'network';

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export async function getGames(friend: string): Promise<GamesState | null> {
  try {
    const r = await rpc<any>('get_games', { p_friend: friend });
    if (!r || r.error) return null;
    return {
      meMoment: r.me_moment === true,
      levels: r.levels && typeof r.levels === 'object' ? r.levels : {},
      invitesLeft: Number(r.invites_left) || 0,
      scores: r.scores && typeof r.scores === 'object' ? r.scores : {},
      games: Array.isArray(r.games)
        ? r.games.map((g: any) => ({
            id: Number(g.id),
            kind: g.kind,
            status: g.status,
            mineInvite: g.mine_invite === true,
            seen: g.seen === true,
            myTurn: g.my_turn === true,
            winner: g.winner === 'me' || g.winner === 'them' ? g.winner : null,
            updatedAt: String(g.updated_at ?? ''),
            state: g.state ?? {},
          }))
        : [],
    };
  } catch {
    return null;
  }
}

function err(e: unknown): GameError {
  const s = typeof e === 'string' ? e : '';
  return (['no_moment', 'daily', 'not_friend', 'gone', 'wait', 'bad', 'not_active'] as string[]).includes(s) ? (s as GameError) : 'network';
}

export async function inviteGame(friend: string, kind: GameKind, rematchOf?: number): Promise<{ ok: true; id: number } | { ok: false; error: GameError }> {
  try {
    const r = await rpc<any>('game_invite', { p_friend: friend, p_kind: kind, p_rematch_of: rematchOf ?? null });
    if (r?.ok) return { ok: true, id: Number(r.id) };
    return { ok: false, error: err(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// 1.6.9d: davet görüldü (davet edilen tarafta, kart/bildirim açılınca)
export async function markGameSeen(id: number): Promise<void> {
  try {
    await rpc('game_seen', { p_id: id });
  } catch {}
}

// 1.6.9d: davet kartını her ekranın üstünde açmak için
export type GameInviteReq = { id: number; friend: string; kind: string; name: string; src: 'tap' | 'live' };
type InviteListener = (r: GameInviteReq) => void;
const inviteListeners = new Set<InviteListener>();
export function onGameInvite(fn: InviteListener): () => void {
  inviteListeners.add(fn);
  return () => {
    inviteListeners.delete(fn);
  };
}
export function showGameInvite(r: GameInviteReq): void {
  inviteListeners.forEach((fn) => {
    try {
      fn(r);
    } catch {}
  });
}
// Bildirim verisinden davet çıkar (oyun bilgisi yoksa null)
export function inviteFromData(d: any, src: 'tap' | 'live'): GameInviteReq | null {
  const id = Number(d?.game);
  if (!d || d.type !== 'inbox' || !id || typeof d.friend !== 'string') return null;
  return { id, friend: d.friend, kind: String(d.kind ?? 'rps'), name: typeof d.name === 'string' ? d.name : '', src };
}

export async function respondGame(id: number, accept: boolean): Promise<{ ok: true } | { ok: false; error: GameError }> {
  try {
    const r = await rpc<any>('game_respond', { p_id: id, p_accept: accept });
    if (r?.ok) return { ok: true };
    return { ok: false, error: err(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function moveGame(id: number, move: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: GameError }> {
  try {
    const r = await rpc<any>('game_move', { p_id: id, p_move: move });
    if (r?.ok) return { ok: true };
    return { ok: false, error: err(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export const GAME_META: Record<GameKind, { emoji: string; tr: string; en: string }> = {
  rps: { emoji: '✊✋✌️', tr: 'Taş Kağıt Makas', en: 'Rock Paper Scissors' },
  xox: { emoji: '❌⭕', tr: 'XOX', en: 'Tic-Tac-Toe' },
  num: { emoji: '🔢', tr: 'Sayı Tut', en: 'Guess the Number' },
};

// 1.6.5l: her oyunun kendi rengi
export const GAME_COLORS: Record<GameKind, string> = { rps: '#F0602F', xox: '#5B5BE6', num: '#0FA58C' };

// 1.6.5h: seviye (sadece kişinin kendisi görür). Puan getiren kazançlar sayılır.
export const LEVELS = [
  { min: 1, emoji: '🥉', tr: 'Çaylak', en: 'Rookie' },
  { min: 5, emoji: '🥈', tr: 'Usta', en: 'Pro' },
  { min: 15, emoji: '🥇', tr: 'Şampiyon', en: 'Champion' },
  { min: 40, emoji: '💎', tr: 'Efsane', en: 'Legend' },
];
export function levelOf(wins: number): { idx: number; next: number | null } {
  let idx = -1;
  LEVELS.forEach((l, i) => {
    if (wins >= l.min) idx = i;
  });
  return { idx, next: idx + 1 < LEVELS.length ? LEVELS[idx + 1].min : null };
}
export function levelText(kind: GameKind, wins: number, tr: boolean): string {
  const { idx, next } = levelOf(wins);
  const e = GAME_META[kind].emoji;
  if (idx < 0) return tr ? `${e} henüz seviye yok` : `${e} no level yet`;
  const L = LEVELS[idx];
  return `${e} ${L.emoji} ${tr ? L.tr : L.en}${next ? ` ${wins}/${next}` : ''}`;
}

// 1.6.5l: Mesajlar'ın üstü: sırası bende olan oyunlar ve bana gelen davetler
export type GameTurn = { friend: string; name: string; kind: GameKind; invite: boolean; me: number | null; them: number | null; random: boolean; game: number };
export async function getMyGameTurns(): Promise<GameTurn[]> {
  try {
    const r = await rpc<any>('get_my_game_turns');
    if (!Array.isArray(r)) return [];
    return r.map((x: any) => ({
      friend: x.friend ? String(x.friend) : '',
      name: String(x.name ?? ''),
      random: x.random === true, // 1.6.5r: rastgele (isimsiz) oyun
      game: Number(x.game) || 0,
      kind: x.kind,
      invite: x.invite === true,
      me: typeof x.me === 'number' ? x.me : null,
      them: typeof x.them === 'number' ? x.them : null,
    }));
  } catch {
    return [];
  }
}

// ---- 1.6.5r: Davet geri al (karşı taraf kabul etmeden) ----
// 1.6.6e: Oyundan çık (çıkan kaybeder, rakibe haber gider)
export async function forfeitGame(id: number): Promise<{ ok: true } | { ok: false; error: GameError }> {
  try {
    const r = await rpc<any>('game_forfeit', { p_id: id });
    return r?.ok ? { ok: true } : { ok: false, error: 'gone' as GameError };
  } catch {
    return { ok: false, error: 'network' as GameError };
  }
}

export async function cancelGame(id: number): Promise<boolean> {
  try {
    const r = await rpc<any>('game_cancel', { p_id: id });
    return r?.ok === true;
  } catch {
    return false;
  }
}

// ---- 1.6.5r: Anda rakip bul (rastgele, isimsiz oyun) ----
// Kurallar sunucuda: bugün an seçmiş olmak, günde 3 rastgele oyun, son 60 dk'da aynı oyunu arayan biri (önce aynı an).
export type RandomGame = Game & {
  oppAct: string | null; // rakibin eşleşme anındaki anı (isim yok)
  remMe: boolean | null; // rövanş: ben ne dedim
  remThem: boolean | null;
  friends: boolean; // rövanşla arkadaş olduysak
  friendId: string | null;
  friendName: string | null;
  bot: boolean; // 1.6.6c: Şu An Bot ile oyun
  rxThem: string | null; // 1.6.6g: rakibin son emoji tepkisi
  rxThemAt: number | null;
  createdAt: number; // 1.6.6q: rakip gelmezse botla devam süresi için
};
export type RandomState = {
  meMoment: boolean;
  profile: boolean;
  left: number;
  queued: GameKind | null;
  queuedSince: number | null; // 1.6.6c: aramaya başlama zamanı (ms)
  waiting: Partial<Record<GameKind, number>>; // 1.6.5r2: şu an rakip arayanlar (ben hariç)
  games: RandomGame[];
};
export type RandomError = 'no_moment' | 'daily' | 'profile' | 'limit' | 'gone' | 'bad' | 'network';

function parseGame(g: any): Game {
  return {
    id: Number(g.id),
    kind: g.kind,
    status: g.status,
    mineInvite: g.mine_invite === true,
    seen: g.seen === true,
    myTurn: g.my_turn === true,
    winner: g.winner === 'me' || g.winner === 'them' ? g.winner : null,
    updatedAt: String(g.updated_at ?? ''),
    state: g.state ?? {},
  };
}

export async function getRandomState(): Promise<RandomState | null> {
  try {
    const r = await rpc<any>('get_random_state');
    if (!r) return null;
    return {
      meMoment: r.me_moment === true,
      profile: r.profile === true,
      left: Number(r.left) || 0,
      queued: r.queued && ['rps', 'xox', 'num'].includes(r.queued.kind) ? r.queued.kind : null,
      queuedSince: r.queued && r.queued.since ? Date.parse(r.queued.since) || null : null,
      waiting: r.waiting && typeof r.waiting === 'object' ? r.waiting : {},
      games: Array.isArray(r.games)
        ? r.games.map((g: any) => ({
            ...parseGame(g),
            oppAct: typeof g.opp_act === 'string' ? g.opp_act : null,
            remMe: typeof g.rem_me === 'boolean' ? g.rem_me : null,
            remThem: typeof g.rem_them === 'boolean' ? g.rem_them : null,
            friends: g.friends === true,
            friendId: typeof g.friend_id === 'string' ? g.friend_id : null,
            friendName: typeof g.friend_name === 'string' ? g.friend_name : null,
            bot: g.bot === true,
            rxThem: typeof g.rx_them === 'string' ? g.rx_them : null,
            rxThemAt: g.rx_them_at ? Date.parse(g.rx_them_at) || null : null,
            createdAt: Date.parse(g.created_at ?? '') || 0,
          }))
        : [],
    };
  } catch {
    return null;
  }
}

function rerr(e: unknown): RandomError {
  const s = typeof e === 'string' ? e : '';
  return (['no_moment', 'daily', 'profile', 'limit', 'gone', 'bad'] as string[]).includes(s) ? (s as RandomError) : 'network';
}

export async function randomFind(kind: GameKind): Promise<{ ok: true; id: number | null; waiting: boolean } | { ok: false; error: RandomError }> {
  try {
    const r = await rpc<any>('random_find', { p_kind: kind });
    if (r?.ok) return { ok: true, id: r.id ? Number(r.id) : null, waiting: r.waiting === true };
    return { ok: false, error: rerr(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// 1.6.6g: rastgele oyunda sabit emoji tepki (yazı yok)
export const GAME_EMOJIS = ['👏', '😂', '😮', '🔥', '🤝', '⏳'] as const;
export async function gameReact(gameId: number, emoji: string): Promise<boolean> {
  try {
    const r = await rpc<any>('game_react', { p_id: gameId, p_emoji: emoji });
    return r?.ok === true;
  } catch {
    return false;
  }
}

// 1.6.6e: rastgele oyunda rakibi engelle / şikayet et (rakip isimsiz: oyun üzerinden)
export async function blockRandom(gameId: number, reason: 'harassment' | 'other' | null): Promise<boolean> {
  try {
    const r = await rpc<any>('block_random', { p_game: gameId, p_reason: reason });
    return r?.ok === true;
  } catch {
    return false;
  }
}

// 1.6.6c: 60 sn rakip gelmezse "Şu An Bot'u ile oyna" (açıkça bot; arama arka planda sürer, günlük hakkı düşmez)
export async function randomBot(kind: GameKind): Promise<{ ok: true; id: number } | { ok: false; error: RandomError }> {
  try {
    const r = await rpc<any>('random_bot', { p_kind: kind });
    if (r?.ok) return { ok: true, id: Number(r.id) };
    return { ok: false, error: rerr(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// 1.6.6q: rakip ilk 2,5 dk içinde 60 sn, sonra 90 sn oynamazsa oyun kaldığı yerden Şu An Bot'u ile sürer (kişi seçer)
export function takeoverWaitSec(g: { createdAt: number }, now: number): number {
  return now - g.createdAt < 150000 ? 60 : 90;
}
export async function botTakeover(id: number): Promise<boolean> {
  try {
    const r = await rpc<any>('game_bot_takeover', { p_id: id });
    return r?.ok === true;
  } catch {
    return false;
  }
}

export async function randomCancel(): Promise<void> {
  try {
    await rpc('random_cancel');
  } catch {}
}

export async function randomRematch(
  id: number,
  yes: boolean
): Promise<{ ok: true; friends: boolean; friend: string | null; name: string | null } | { ok: false; error: RandomError }> {
  try {
    const r = await rpc<any>('random_rematch', { p_id: id, p_yes: yes });
    if (r?.ok) return { ok: true, friends: r.friends === true, friend: r.friend ? String(r.friend) : null, name: r.name ? String(r.name) : null };
    return { ok: false, error: rerr(r?.error) };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// Rastgele oyun ekranını her yerden açmak için (sonuç kartı, Mesajlar, bildirim)
let pendingRandom: { kind: GameKind | null } | null = null;
const randomListeners = new Set<(kind: GameKind | null) => void>();
export function openRandomGames(kind: GameKind | null = null): void {
  if (randomListeners.size) randomListeners.forEach((f) => f(kind));
  else pendingRandom = { kind };
}
export function onOpenRandomGames(cb: (kind: GameKind | null) => void): () => void {
  randomListeners.add(cb);
  if (pendingRandom) {
    const p = pendingRandom;
    pendingRandom = null;
    cb(p.kind);
  }
  return () => {
    randomListeners.delete(cb);
  };
}
