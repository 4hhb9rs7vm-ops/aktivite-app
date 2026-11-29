// 1.6.4: Arkadaşlar arası hazır mesajlar (serbest yazı yok). Kurallar sunucuda; burada yalnızca gösterim.
import { ensureSession, supabase } from '@/lib/supabase';

export type FmsgKind = 'together' | 'check' | 'support' | 'hello';
export type FmsgReply = { key: string; tr: string; en: string };
export type FmsgDef = {
  key: string;
  kind: FmsgKind;
  emoji: string;
  tr: string;
  en: string;
  replies: FmsgReply[];
  fromH: number | null;
  toH: number | null;
  dows: number[] | null;
  forActs: string[] | null; // null: her an, ['_none']: arkadaşın anı yokken
  pick: string | null;
};
export type FmsgItem = {
  id: number;
  mine: boolean;
  key: string;
  reply: string | null;
  at: string;
  repliedAt: string | null;
  reactOnMsg: string | null; // alıcının mesaja bıraktığı emoji
  reactOnReply: string | null; // gönderenin cevaba bıraktığı emoji
};
export type FmsgThread = {
  name: string;
  activity: string | null;
  started: string | null;
  sentToday: number;
  limit: number;
  closedByMe: boolean;
  closedByThem: boolean;
  msgs: FmsgItem[];
};
export type FmsgSendError = 'not_friend' | 'you_closed' | 'closed' | 'not_now' | 'limit' | 'network';

export const FMSG_EMOJIS = ['👍', '😂', '😮', '😢', '🙏', '👏'];

let catalog: FmsgDef[] | null = null;

async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

function num(v: unknown): number | null {
  return typeof v === 'number' && v >= 0 && v <= 24 ? v : null;
}

export async function loadFmsgCatalog(): Promise<FmsgDef[]> {
  if (catalog) return catalog;
  try {
    const rows = await rpc<any[]>('get_friend_msg_catalog');
    catalog = (Array.isArray(rows) ? rows : [])
      .map((r) => ({
        key: String(r?.key ?? ''),
        kind: (['together', 'check', 'support', 'hello'].includes(r?.kind) ? r.kind : 'hello') as FmsgKind,
        emoji: String(r?.emoji ?? ''),
        tr: String(r?.tr ?? ''),
        en: String(r?.en ?? ''),
        replies: (Array.isArray(r?.replies) ? r.replies : [])
          .map((x: any) => ({ key: String(x?.key ?? ''), tr: String(x?.tr ?? ''), en: String(x?.en ?? '') }))
          .filter((x: FmsgReply) => x.key && x.tr),
        fromH: num(r?.from_h),
        toH: num(r?.to_h),
        dows: Array.isArray(r?.dows) ? r.dows.map(Number) : null,
        forActs: Array.isArray(r?.for) ? r.for.map(String) : null,
        pick: typeof r?.pick === 'string' ? r.pick : null,
      }))
      .filter((d) => d.key && d.tr && d.emoji);
    return catalog;
  } catch {
    return [];
  }
}

export function fmsgDef(key: string): FmsgDef | null {
  return catalog?.find((d) => d.key === key) ?? null;
}

// İstanbul saati (sunucudaki kural ile aynı)
function istanbulNow(): { h: number; dow: number } {
  const d = new Date(Date.now() + 3 * 3600 * 1000);
  return { h: d.getUTCHours(), dow: d.getUTCDay() };
}

// Şu an gönderilebilecek mesajlar: saat/gün ve arkadaşın anı uyuyorsa
export function fmsgAvailable(list: FmsgDef[], friendActivity: string | null): FmsgDef[] {
  const { h, dow } = istanbulNow();
  return list.filter((d) => {
    if (d.dows && !d.dows.includes(dow)) return false;
    if (d.fromH !== null && d.toH !== null) {
      const ok = d.fromH <= d.toH ? h >= d.fromH && h < d.toH : h >= d.fromH || h < d.toH;
      if (!ok) return false;
    }
    if (d.forActs) {
      if (d.forActs.length === 1 && d.forActs[0] === '_none') return !friendActivity;
      return !!friendActivity && d.forActs.includes(friendActivity);
    }
    return true;
  });
}

export async function getFriendThread(friendId: string): Promise<FmsgThread | null> {
  try {
    const r = await rpc<any>('get_friend_thread', { p_friend: friendId });
    if (!r || r.error) return null;
    return {
      name: String(r.name ?? ''),
      activity: typeof r.activity === 'string' ? r.activity : null,
      started: typeof r.started === 'string' ? r.started : null,
      sentToday: Number(r.sent_today) || 0,
      limit: Number(r.limit) || 3,
      closedByMe: r.closed_by_me === true,
      closedByThem: r.closed_by_them === true,
      msgs: (Array.isArray(r.msgs) ? r.msgs : [])
        .map((m: any) => ({
          id: Number(m?.id),
          mine: m?.mine === true,
          key: String(m?.key ?? ''),
          reply: typeof m?.reply === 'string' ? m.reply : null,
          at: String(m?.at ?? ''),
          repliedAt: typeof m?.replied_at === 'string' ? m.replied_at : null,
          reactOnMsg: typeof m?.react_on_msg === 'string' ? m.react_on_msg : null,
          reactOnReply: typeof m?.react_on_reply === 'string' ? m.react_on_reply : null,
        }))
        .filter((m: FmsgItem) => m.id > 0 && m.key),
    };
  } catch {
    return null;
  }
}

export async function sendFriendMsg(friendId: string, key: string): Promise<{ ok: true; left: number } | { ok: false; error: FmsgSendError }> {
  try {
    const r = await rpc<any>('send_friend_msg', { p_friend: friendId, p_key: key });
    if (r?.ok) return { ok: true, left: Number(r.left) || 0 };
    return { ok: false, error: (r?.error as FmsgSendError) ?? 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// Cevap. pick: "Birlikte yapalım"a evet denince seçilecek an
export async function replyFriendMsg(id: number, reply: string): Promise<{ ok: true; pick: string | null } | { ok: false }> {
  try {
    const r = await rpc<any>('reply_friend_msg', { p_id: id, p_reply: reply });
    if (r?.ok) return { ok: true, pick: typeof r.pick === 'string' ? r.pick : null };
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function reactFriendMsg(id: number, emoji: string | null): Promise<boolean> {
  try {
    const r = await rpc<any>('react_friend_msg', { p_id: id, p_emoji: emoji });
    return r?.ok === true;
  } catch {
    return false;
  }
}

export async function deleteFriendMsg(id: number): Promise<boolean> {
  try {
    const r = await rpc<any>('delete_friend_msg', { p_id: id });
    return r?.ok === true;
  } catch {
    return false;
  }
}

export async function setFriendMsgsOpen(friendId: string, open: boolean): Promise<boolean> {
  try {
    const r = await rpc<any>('set_friend_msgs_open', { p_friend: friendId, p_open: open });
    return r?.ok === true;
  } catch {
    return false;
  }
}

// Kimden cevap bekleyen mesaj var (arkadaş listesi için)
export async function getFriendMsgState(): Promise<Record<string, number>> {
  try {
    const rows = await rpc<any[]>('get_friend_msg_state');
    const out: Record<string, number> = {};
    for (const r of Array.isArray(rows) ? rows : []) if (r?.friend) out[String(r.friend)] = Number(r.pending) || 0;
    return out;
  } catch {
    return {};
  }
}

// ---- 1.6.4c: Mesaj kutusundaki sohbet listesi ----
export type FmsgThreadRow = {
  friend: string;
  name: string;
  activity: string | null; // arkadaşın şu anki anı (görünürse)
  key: string; // son mesaj
  reply: string | null;
  mine: boolean; // son mesajı ben mi yazdım
  at: string; // son hareket (mesaj ya da cevap)
  pending: number; // bana gelip cevaplamadıklarım
  unseen: number; // sohbeti son açışımdan beri onun yazdıkları
};

export async function getFriendThreads(): Promise<FmsgThreadRow[] | null> {
  try {
    const rows = await rpc<any[]>('get_friend_threads');
    return (Array.isArray(rows) ? rows : [])
      .map((r) => ({
        friend: String(r?.friend ?? ''),
        name: String(r?.name ?? ''),
        activity: typeof r?.activity === 'string' ? r.activity : null,
        key: String(r?.key ?? ''),
        reply: typeof r?.reply === 'string' ? r.reply : null,
        mine: r?.mine === true,
        at: String(r?.at ?? ''),
        pending: Number(r?.pending) || 0,
        unseen: Number(r?.unseen) || 0,
      }))
      .filter((r) => r.friend && r.key);
  } catch {
    return null; // sunucu fonksiyonu henüz yoksa bölüm görünmez
  }
}

// Mesajlar ve Arkadaşlar sekmesindeki kırmızı sayı: son açılıştan beri arkadaşlarının yazdıkları.
// Sunucuda sohbet listesi yoksa (eski sunucu) cevap bekleyen mesaj sayısına düşer.
export async function friendUnseenTotal(): Promise<number> {
  const rows = await getFriendThreads();
  if (rows) return rows.reduce((n, r) => n + r.unseen, 0);
  const st = await getFriendMsgState();
  return Object.values(st).reduce((n, v) => n + v, 0);
}

// Arkadaş başına: okunmamış ya da cevap bekleyen var mı (Arkadaşlar listesindeki kırmızı nokta)
export async function friendAttention(): Promise<Record<string, number>> {
  const [rows, st] = await Promise.all([getFriendThreads(), getFriendMsgState()]);
  const out: Record<string, number> = { ...st };
  for (const r of rows ?? []) if (r.unseen > 0) out[r.friend] = Math.max(out[r.friend] ?? 0, r.unseen);
  return out;
}

export async function markThreadSeen(friendId: string): Promise<void> {
  try {
    await rpc('mark_friend_thread_seen', { p_friend: friendId });
  } catch {}
}

// Bildirime dokununca açılacak sohbet (Arkadaşlar sekmesi açılınca alınır)
// 1.6.4n: suggest → "Arkadaşın şu an …" bildiriminden gelen, o ana uyan hazır mesaj
let pendingChat: { id: string; suggest: string | null } | null = null;
const chatListeners = new Set<(id: string, suggest: string | null) => void>();
export function openChatFromNotification(friendId: string, suggest: string | null = null): void {
  if (chatListeners.size) chatListeners.forEach((f) => f(friendId, suggest));
  else pendingChat = { id: friendId, suggest };
}
export function onOpenChat(cb: (id: string, suggest: string | null) => void): () => void {
  chatListeners.add(cb);
  if (pendingChat) {
    const { id, suggest } = pendingChat;
    pendingChat = null;
    cb(id, suggest);
  }
  return () => {
    chatListeners.delete(cb);
  };
}

// Sohbet satırındaki son hareket metni: "Sen: 👋 Selam" · "Berza: Olur 👍"
export function threadLine(th: FmsgThreadRow, tr: boolean): string {
  const d = fmsgDef(th.key);
  const name = th.name || (tr ? 'Bir arkadaşın' : 'A friend');
  const you = tr ? 'Sen' : 'You';
  const msg = d ? `${d.emoji} ${tr ? d.tr : d.en}` : '';
  const rep = th.reply && d ? d.replies.find((r) => r.key === th.reply) : null;
  const repText = rep ? (tr ? rep.tr : rep.en) : null;
  if (repText) return th.mine ? `${name}: ${repText}` : `${you}: ${repText}`;
  return th.mine ? `${you}: ${msg}` : `${name}: ${msg}`;
}

export function threadTime(iso: string, tr: boolean): string {
  const ms = Date.parse(iso);
  if (!ms) return '';
  const local = new Date(ms + 3 * 3600 * 1000).toISOString();
  const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  const yest = new Date(Date.now() + 3 * 3600 * 1000 - 86400000).toISOString().slice(0, 10);
  const d = local.slice(0, 10);
  if (d === today) return local.slice(11, 16);
  if (d === yest) return tr ? 'Dün' : 'Yesterday';
  return `${local.slice(8, 10)}.${local.slice(5, 7)}`;
}

// Yeni mesajlı sohbet: sohbeti son açışından beri gelen (okunmamış). Açınca sıfırlanır.
// 1.6.4m: cevap bekleyenler buraya sayılmaz (açıp bakınca da listede kalıyordu); onlar arkadaş satırındaki noktada.
export const threadNew = (th: FmsgThreadRow) => th.unseen;

// 1.6.4n: "Arkadaşım an seçince haber ver" ayarı
export async function getFmNotify(): Promise<boolean> {
  try {
    const v = await rpc<boolean>('get_fm_notify');
    return v !== false;
  } catch {
    return true;
  }
}
export async function setFmNotify(on: boolean): Promise<boolean> {
  try {
    const r = await rpc<any>('set_fm_notify', { p_on: on });
    return r?.ok === true;
  } catch {
    return false;
  }
}
