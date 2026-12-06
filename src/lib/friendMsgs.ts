// 1.6.4: Arkadaşlar arası hazır mesajlar (serbest yazı yok). Kurallar sunucuda; burada yalnızca gösterim.
import { shared } from '@/lib/shared';
import { ensureSession, supabase } from '@/lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type FmsgKind = 'together' | 'check' | 'support' | 'hello' | 'faq' | 'faq_a'; // 1.6.4x: faq = Şu An Ekibi'ne sık sorulan, faq_a = otomatik cevap
export type FmsgReply = { key: string; tr: string; en: string; tone?: 'pos' | 'neg' | null; next?: string[] }; // 1.6.6f: next: bu cevaptan sonra önerilecek devam mesajları // 1.6.4w: tone: cevabın havası (devam önerisi için)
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
  tags: string; // 1.6.6h: mesaj deposu arama etiketleri
  cat: string | null; // 1.6.6h: depo kategorisi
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
  auto: boolean; // 1.6.4y: sistemin otomatik gönderdiği (hoş geldin, SSS cevabı)
  body: string | null; // 1.6.5n: destek sohbetinde serbest yazılan metin (key = 'free')
};
export type FmsgThread = {
  name: string;
  activity: string | null;
  started: string | null;
  sentToday: number;
  limit: number;
  closedByMe: boolean;
  closedByThem: boolean;
  pickedToday: boolean; // 1.6.5o: bugün an seçtim mi (yeni sohbet için "önce anını seç")
  msgs: FmsgItem[];
};
export type FmsgSendError = 'not_friend' | 'you_closed' | 'closed' | 'not_now' | 'limit' | 'need_moment' | 'network';

export const FMSG_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '🔥']; // 1.6.6g: ❤️ 🔥 eklendi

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

function parseRow(r: any): FmsgDef {
  return {
    key: String(r?.key ?? ''),
    kind: (['together', 'check', 'support', 'hello', 'faq', 'faq_a'].includes(r?.kind) ? r.kind : 'hello') as FmsgKind,
    emoji: String(r?.emoji ?? ''),
    tr: String(r?.tr ?? ''),
    en: String(r?.en ?? ''),
    replies: (Array.isArray(r?.replies) ? r.replies : [])
      .map((x: any) => ({ key: String(x?.key ?? ''), tr: String(x?.tr ?? ''), en: String(x?.en ?? ''), tone: x?.tone === 'pos' || x?.tone === 'neg' ? x.tone : null, next: Array.isArray(x?.next) ? x.next.filter((k: any) => typeof k === 'string').slice(0, 3) : undefined }))
      .filter((x: FmsgReply) => x.key && x.tr),
    fromH: num(r?.from_h),
    toH: num(r?.to_h),
    dows: Array.isArray(r?.dows) ? r.dows.map(Number) : null,
    forActs: Array.isArray(r?.for) ? r.for.map(String) : null,
    pick: typeof r?.pick === 'string' ? r.pick : null,
    tags: typeof r?.tags === 'string' ? r.tags : '',
    cat: typeof r?.cat === 'string' ? r.cat : null,
  };
}

export async function loadFmsgCatalog(): Promise<FmsgDef[]> {
  if (catalog) return catalog;
  try {
    const rows = await rpc<any[]>('get_friend_msg_catalog');
    catalog = (Array.isArray(rows) ? rows : []).map(parseRow).filter((d) => d.key && d.tr && d.emoji);
    if (libDefs) mergeLib(libDefs);
    return catalog;
  } catch {
    return [];
  }
}

// ---- 1.6.6j: Mesaj deposu (600 mesaj) ayrı ve önbellekli yüklenir ----
// Ana katalog küçük kalır (sekmeler hızlı açılır). Depo sohbet açılınca gelir; telefonda saklanır,
// sunucudaki sürüm değişmediyse tekrar indirilmez.
const LIB_KEY = 'fmsg_lib_v1';
let libDefs: FmsgDef[] | null = null;
let libPromise: Promise<FmsgDef[]> | null = null;
function mergeLib(lib: FmsgDef[]) {
  libDefs = lib;
  if (!catalog) return;
  const keys = new Set(lib.map((d) => d.key));
  catalog = [...catalog.filter((d) => !keys.has(d.key)), ...lib];
}
export function loadFmsgLib(): Promise<FmsgDef[]> {
  if (libPromise) return libPromise;
  libPromise = (async () => {
    await loadFmsgCatalog();
    let ver: string | null = null;
    try {
      const raw = await AsyncStorage.getItem(LIB_KEY);
      if (raw) {
        const c = JSON.parse(raw);
        if (c && typeof c.ver === 'string' && Array.isArray(c.rows)) {
          ver = c.ver;
          mergeLib(c.rows.map(parseRow).filter((d: FmsgDef) => d.key && d.tr && d.emoji));
        }
      }
    } catch {}
    const fresh = (async () => {
      try {
        const r = await rpc<any>('get_friend_msg_lib', { p_ver: ver });
        if (r && Array.isArray(r.rows)) {
          mergeLib(r.rows.map(parseRow).filter((d: FmsgDef) => d.key && d.tr && d.emoji));
          AsyncStorage.setItem(LIB_KEY, JSON.stringify({ ver: r.ver, rows: r.rows })).catch(() => {});
        }
      } catch {
        libPromise = null; // ağ yoksa bir dahaki açılışta tekrar dene
      }
    })();
    if (!ver) await fresh; // önbellek yoksa beklenir; varsa önbellekle hemen devam, arkada tazelenir
    return catalog ?? [];
  })();
  return libPromise;
}

export function fmsgDef(key: string): FmsgDef | null {
  const d = catalog?.find((x) => x.key === key) ?? null;
  if (!d && catalog && key && key !== 'free') refreshCatalogSoon();
  return d;
}

// 1.6.7: Katalogda olmayan bir mesaj (uygulama açıkken sunucuya yeni eklenen) görünürse katalog bir kez
// yeniden yüklenir ve listeler tazelenir. Eskiden uygulama yeniden başlatılana kadar mesaj boş görünüyordu.
let refreshAt = 0;
function refreshCatalogSoon(): void {
  const now = Date.now();
  if (now - refreshAt < 60000) return;
  refreshAt = now;
  setTimeout(() => {
    // eski katalog yenisi gelene kadar yerinde kalır (ekran boşalmasın)
    rpc<any[]>('get_friend_msg_catalog')
      .then((rows) => {
        const next = (Array.isArray(rows) ? rows : []).map(parseRow).filter((d) => d.key && d.tr && d.emoji);
        if (next.length) {
          catalog = next;
          if (libDefs) mergeLib(libDefs);
        }
      })
      .then(() => import('@/lib/inbox'))
      .then((m) => m.notifyInboxChanged())
      .catch(() => {});
  }, 300);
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

// ---- 1.6.6h: Mesaj deposu araması ----
// Depo mesajları (o_d_) seçicide görünmez (saat 0-0); yalnızca aramada çıkar. Sunucu o_ anahtarlarda saat bakmaz.
export const isLibMsg = (d: FmsgDef) => d.key.startsWith('o_d_');
const TR_FOLD: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
export function foldText(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (c) => TR_FOLD[c] ?? c)
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const foldCache = new Map<string, string>();
function hay(d: FmsgDef): string {
  let h = foldCache.get(d.key);
  if (h === undefined) {
    h = ` ${foldText(`${d.tr} ${d.en} ${d.tags} ${d.cat ?? ''}`)} `;
    foldCache.set(d.key, h);
  }
  return h;
}
// Arama: depo + şu an gönderilebilenler. Her kelime geçmeli; kelime başı eşleşmesi öne.
export function searchFmsg(all: FmsgDef[], avail: FmsgDef[], q: string, max = 40): FmsgDef[] {
  const words = foldText(q).split(' ').filter((w) => w.length > 1);
  if (!words.length) return [];
  const seen = new Set<string>();
  const pool: FmsgDef[] = [];
  for (const d of [...avail, ...all.filter(isLibMsg)]) {
    if (seen.has(d.key) || d.kind === 'faq' || d.kind === 'faq_a') continue;
    seen.add(d.key);
    pool.push(d);
  }
  const scored: { d: FmsgDef; s: number }[] = [];
  for (const d of pool) {
    const h = hay(d);
    if (!words.every((w) => h.includes(w))) continue;
    const t = ` ${foldText(d.tr)} `;
    let s = 0;
    words.forEach((w) => {
      if (t.includes(` ${w}`)) s += 3;
      else if (t.includes(w)) s += 2;
      else if (h.includes(` ${w}`)) s += 1;
    });
    if (!isLibMsg(d)) s += 0.5; // şu ana uyan katalog mesajı biraz önde
    scored.push({ d, s });
  }
  return scored
    .sort((a, b) => b.s - a.s)
    .slice(0, max)
    .map((x) => x.d);
}
// Sonuçsuz aramalar: kişiye bağlanmadan gün + kelime + toplam sayı
export async function logSearchMiss(q: string): Promise<void> {
  const v = foldText(q);
  if (v.length < 2 || v.length > 30) return;
  try {
    await rpc('log_msg_search_miss', { p_q: v });
  } catch {}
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
      pickedToday: r.picked_today !== false, // eski sunucuda alan yoksa engel çıkmasın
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
          auto: m?.auto === true,
          body: typeof m?.body === 'string' ? m.body : null,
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
  box: boolean; // 1.6.4y: ekip hesabında sadece otomatik mesajlar geçen sohbet (Ekip kutusunda toplanır)
  body?: string | null; // 1.6.5n: son mesaj serbest yazıysa metni
};

export async function getFriendThreads(): Promise<FmsgThreadRow[] | null> {
  try {
    const rows = await shared('threads', () => rpc<any[]>('get_friend_threads'));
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
        box: r?.box === true,
        body: typeof r?.body === 'string' ? r.body : null,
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
  if (rows) return rows.reduce((n, r) => n + (r.box ? 0 : r.unseen), 0); // ekip kutusu kırmızı sayıya girmez
  // 1.6.6m: sohbet listesi alınamadıysa (açılışta oturum/bağlantı henüz hazır değil) 0 say.
  // Eskiden "cevap bekleyen" sayısına düşüyordu; açılışta kısa süre yanlış bir kırmızı sayı (ör. 8) görünüp kayboluyordu.
  return 0;
}

// Arkadaş başına: okunmamış ya da cevap bekleyen var mı (Arkadaşlar listesindeki kırmızı nokta)
export async function friendAttention(): Promise<Record<string, number>> {
  const [rows, st] = await Promise.all([getFriendThreads(), getFriendMsgState()]);
  const out: Record<string, number> = { ...st };
  for (const r of rows ?? []) {
    if (r.box) delete out[r.friend];
    else if (r.unseen > 0) out[r.friend] = Math.max(out[r.friend] ?? 0, r.unseen);
  }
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
// 1.6.5m: bildirimden yeni sohbet açılırken açık olan sohbet (hangi sekmede olursa) kapanır
const closeListeners = new Set<() => void>();
export function onCloseChats(cb: () => void): () => void {
  closeListeners.add(cb);
  return () => {
    closeListeners.delete(cb);
  };
}
export function openChatFromNotification(friendId: string, suggest: string | null = null): void {
  closeListeners.forEach((f) => f());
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
  // 1.6.5n: destek sohbetindeki serbest yazı
  const msg = th.key === 'free' ? `💬 ${th.body ?? ''}` : d ? `${d.emoji} ${tr ? d.tr : d.en}` : '';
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

// ---- 1.6.5n: Destek sohbeti ----
// Şu An Ekibi bir kullanıcıyla destek sohbeti açabilir; açıkken iki taraf serbest yazar (500 karakter,
// kullanıcı en fazla 20 mesaj). Ekip kapatır ya da 48 saat sonra kendiliğinden kapanır.
export type SupportState = { team: boolean; open: boolean; expiresAt: string | null; left: number | null };
export type SupportError = 'empty' | 'long' | 'closed' | 'limit' | 'not_friend' | 'network';

export async function getSupportState(friendId: string): Promise<SupportState | null> {
  try {
    const r = await rpc<any>('get_support_state', { p_friend: friendId });
    if (!r || r.na) return null; // ne ekip ne de ekiple sohbet: destek yok
    return {
      team: r.team === true,
      open: r.open === true,
      expiresAt: typeof r.expires_at === 'string' ? r.expires_at : null,
      left: typeof r.left === 'number' ? r.left : null,
    };
  } catch {
    return null;
  }
}
export async function openSupport(userId: string): Promise<boolean> {
  try {
    const r = await rpc<any>('support_open', { p_user: userId });
    return r?.ok === true;
  } catch {
    return false;
  }
}
export async function closeSupport(userId: string): Promise<boolean> {
  try {
    const r = await rpc<any>('support_close', { p_user: userId });
    return r?.ok === true;
  } catch {
    return false;
  }
}
export async function sendSupportMsg(friendId: string, text: string): Promise<{ ok: true; left: number | null } | { ok: false; error: SupportError }> {
  try {
    const r = await rpc<any>('send_support_msg', { p_friend: friendId, p_text: text });
    if (r?.ok) return { ok: true, left: typeof r.left === 'number' ? r.left : null };
    return { ok: false, error: (r?.error as SupportError) ?? 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// ---- 1.6.5o: "Önce anını seç" → an seçilince aynı sohbete geri dön ----
let returnChat: { id: string; at: number } | null = null;
export function setReturnChatAfterPick(friendId: string): void {
  returnChat = { id: friendId, at: Date.now() };
}
export function takeReturnChat(): string | null {
  const r = returnChat;
  returnChat = null;
  if (!r || Date.now() - r.at > 10 * 60 * 1000) return null; // 10 dk içinde seçtiyse
  return r.id;
}
