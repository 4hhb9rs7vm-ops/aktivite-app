// 1.6.0: Mesaj kutusu. Bana gelen tepkiler, bana sorulan sorular, sorularıma gelen cevaplar, selam ve rozetler.
// Son 30 gün; günlere ve aktivitelere göre gruplu. Kişi sayısı ve gönderen kimliği sunucudan hiç gelmez.
import { dropShared } from '@/lib/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { friendUnseenTotal } from '@/lib/friendMsgs';
import { getIncomingOffers } from '@/lib/friends';

import { activityName as _activityName, type Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';

export type InboxAsk = { key: string; reply: string | null; pending: boolean };
export type InboxMine = { key: string; replies: { key: string; pct: number }[] };
export type InboxCard = { activity: string; asks: InboxAsk[]; reacts: string[]; mine: InboxMine[] };
export type InboxDay = { day: string; selam: boolean; cards: InboxCard[] };
export type InboxPage = { days: InboxDay[]; more: boolean };
export type Totals = {
  firstDay: string | null;
  selamGot: number;
  selamSent: number;
  reactGot: number;
  answersGot: number;
};
export type InboxStamp = { got: number; ans: number };

const SEEN_KEY = 'inbox_seen_v1'; // { got, ans }: Mesaj kutusu en son açıldığında

type Listener = () => void;
const listeners = new Set<Listener>();
export function onInboxChanged(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function notifyInboxChanged(): void {
  dropShared('threads', 'offers'); // 1.6.6z: kendi hareketinden sonra listeler hemen tazelensin
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

function parseDay(d: any): InboxDay | null {
  const day = str(d?.day);
  if (!day) return null;
  const cards: InboxCard[] = arr(d.cards)
    .map((c: any) => ({
      activity: String(c?.activity ?? ''),
      asks: arr(c?.asks)
        .map((a: any) => ({ key: String(a?.key ?? ''), reply: str(a?.reply), pending: a?.pending === true }))
        .filter((a: InboxAsk) => a.key),
      reacts: arr(c?.reacts).map((k: any) => String(k)).filter(Boolean),
      mine: arr(c?.mine)
        .map((m: any) => ({
          key: String(m?.key ?? ''),
          replies: arr(m?.replies)
            .map((r: any) => ({ key: String(r?.key ?? ''), pct: Number(r?.pct) || 0 }))
            .filter((r: { key: string }) => r.key),
        }))
        .filter((m: InboxMine) => m.key),
    }))
    .filter((c: InboxCard) => c.activity && (c.asks.length || c.reacts.length || c.mine.length));
  return { day, selam: d.selam === true, cards };
}

export async function fetchInbox(before?: string): Promise<InboxPage | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_inbox', { p_before: before ?? null, p_days: 7 });
    if (error || !data) return null;
    const d = data as any;
    return { days: arr(d.days).map(parseDay).filter((x): x is InboxDay => !!x), more: d.more === true };
  } catch {
    return null;
  }
}

export async function fetchTotals(): Promise<Totals | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_my_totals');
    if (error || !data) return null;
    const d = data as any;
    return {
      firstDay: str(d.first_day),
      selamGot: Number(d.selam_got) || 0,
      selamSent: Number(d.selam_sent) || 0,
      reactGot: Number(d.react_got) || 0,
      answersGot: Number(d.answers_got) || 0,
    };
  } catch {
    return null;
  }
}

// Aynı soruya tek cevap: o gün o aktivitede bana sorulan aynı sorunun hepsine gider
export async function replyGroup(day: string, activity: string, key: string, reply: string): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { data, error } = await supabase.rpc('reply_reaction_group', {
      p_day: day,
      p_activity: activity,
      p_key: key,
      p_reply: reply,
    });
    if (error || !data) return false;
    return (data as any).ok === true;
  } catch {
    return false;
  }
}

export async function fetchStamp(): Promise<InboxStamp | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_inbox_stamp');
    if (error || !data) return null;
    const d = data as any;
    return { got: Number(d.got) || 0, ans: Number(d.ans) || 0 };
  } catch {
    return null;
  }
}

// Mesaj kutusu bu telefonda hiç açıldı mı (damga hiç yazılmadıysa hayır)
export async function inboxEverOpened(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SEEN_KEY)) !== null;
  } catch {
    return true;
  }
}

async function readSeen(): Promise<InboxStamp> {
  try {
    const raw = await AsyncStorage.getItem(SEEN_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v) return { got: Number(v.got) || 0, ans: Number(v.ans) || 0 };
  } catch {}
  return { got: 0, ans: 0 };
}

// Alt menüdeki kırmızı nokta: son açılıştan beri yeni tepki ya da sorularıma yeni cevap geldi mi
export async function inboxUnread(): Promise<boolean> {
  const [now, seen] = await Promise.all([fetchStamp(), readSeen()]);
  if (!now) return false;
  return now.got > seen.got || now.ans > seen.ans;
}

// 1.6.0b: Mesajlar sekmesindeki kırmızı rakam: son açılıştan beri gelen mesaj sayısı
// (aynı soru birden fazla geldiyse tek mesaj sayılır; kendi sorularına gelen cevaplar ve karşılıklar da sayılır)
export async function inboxUnreadCount(): Promise<number> {
  // 1.6.0c: Mesaj kutusu hiç açılmadıysa "Şu An'dan hoş geldin" mesajı bir kez sayılır
  const welcome = (await inboxEverOpened()) ? 0 : 1;
  try {
    const seen = await readSeen();
    if (!(await ensureSession())) return 0;
    const [{ data, error }, fr] = await Promise.all([
      supabase.rpc('get_inbox_unread', { p_got: seen.got, p_ans: seen.ans }),
      friendUnseenTotal().catch(() => 0), // 1.6.4c: arkadaş mesajları
    ]);
    const inc = ((await getIncomingOffers().catch(() => null)) ?? []).length; // 1.6.4e: gelen arkadaşlık teklifleri
    if (!error && data !== null && data !== undefined) return Math.max(0, Number(data) || 0) + welcome + fr + inc;
  } catch {}
  return ((await inboxUnread()) ? 1 : 0) + welcome;
}

export async function markInboxSeen(): Promise<void> {
  const now = await fetchStamp();
  if (!now) return;
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(now)).catch(() => {});
  notifyInboxChanged();
}

// ---- 1.6.0b: Mesaj kutusu v2 ----
// Her şey bir an: saatli, o an seçtiğin aktiviteyle. Karşıdaki kişinin kimliği değil, kendi seçtikleri (etiket) gelir.

export type Tags = { name?: string | null; seg: string | null; sub: { tr: string; en: string } | null }; // 1.6.7d: name
export type CloseKey = 'clap' | 'smile' | 'shake' | 'laugh' | 'thanks'; // 1.6.4f: 😂 ve 🙏 eklendi
export const CLOSE_EMOJI: Record<CloseKey, string> = { clap: '🙌', smile: '😄', laugh: '😂', thanks: '🙏', shake: '🤝' };
export type InboxItem =
  | { t: 'got'; id: number; at: string; activity: string; key: string; reply: string | null; close: CloseKey | null; tags: Tags }
  | {
      t: 'ask';
      at: string;
      activity: string;
      key: string;
      reply: string | null;
      pending: boolean;
      stack: boolean;
      id: number | null; // 1.6.1: cevapladığın sorunun kimliği (arkadaşlık teklifi için)
      others: { reply: string; tags: Tags }[]; // 1.6.0c: aynı soruya başkalarının cevapları (yalnızca cevapladıktan sonra gösterilir)
    }
  | { t: 'back'; id: number; at: string; activity: string; key: string; reply: string; close: CloseKey | null; tags: Tags }
  | {
      t: 'mine';
      at: string;
      activity: string;
      key: string;
      answers: { reply: string; tags: Tags; id: number | null }[];
      more: boolean;
      // 1.6.3: sorunun sorulduğu gün ve cevaplar cevaba göre gruplu (n: o cevabı veren kişi sayısı)
      oday: string | null;
      groups: { reply: string; n: number; id: number | null; tags: Tags; offered: boolean }[];
    };
// 1.6.0c: akşam özeti (21:00 sonrası): o gün seçtiğin anda en çok bırakılan tepki
export type InboxSummary = { activity: string; key: string };
// 1.6.1: dünkü planın sonucu (yaptı mı, bu planı yapanların yüzde kaçı yaptı, kaç gündür planına uyuyor)
export type InboxPlan = { key: string; did: boolean; pct: number | null; streak: number };
export type InboxDay2 = { day: string; selam: boolean; summary: InboxSummary | null; plan: InboxPlan | null; items: InboxItem[] };
export type InboxPage2 = { days: InboxDay2[]; more: boolean };
export type TopItem = { t: 'got' | 'ask' | 'back' | 'answer'; id: number; at: string; activity: string; key: string; reply: string | null; tags: Tags | null };
export type InboxTop = { item: TopItem | null; ask: boolean; got: number; ans: number; first: boolean };

function parseTags(v: any): Tags {
  const sub = v?.sub && typeof v.sub.tr === 'string' ? { tr: String(v.sub.tr), en: String(v.sub.en ?? v.sub.tr) } : null;
  return { name: str(v?.name), seg: str(v?.seg), sub };
}

function closeKey(v: unknown): CloseKey | null {
  return v === 'clap' || v === 'smile' || v === 'shake' || v === 'laugh' || v === 'thanks' ? v : null;
}

function parseSummary(v: any): InboxSummary | null {
  const activity = str(v?.activity);
  const key = str(v?.key);
  return activity && key ? { activity, key } : null;
}

function parsePlan(v: any): InboxPlan | null {
  const key = str(v?.key);
  if (!key) return null;
  const pct = v?.pct === null || v?.pct === undefined ? null : Number(v.pct);
  return { key, did: v.did === true, pct: pct !== null && Number.isFinite(pct) ? pct : null, streak: Number(v.streak) || 0 };
}

function parseItem(v: any): InboxItem | null {
  const t = v?.t;
  const at = str(v?.at);
  const activity = str(v?.activity);
  const key = str(v?.key);
  if (!at || !activity || !key) return null;
  if (t === 'got') return { t, id: Number(v.id), at, activity, key, reply: str(v.reply), close: closeKey(v.close), tags: parseTags(v.tags) };
  if (t === 'ask')
    return {
      t,
      at,
      activity,
      key,
      reply: str(v.reply),
      pending: v.pending === true,
      stack: v.stack === true,
      id: Number(v.id) > 0 ? Number(v.id) : null,
      others: arr(v.others)
        .map((a: any) => ({ reply: String(a?.reply ?? ''), tags: parseTags(a?.tags) }))
        .filter((a: { reply: string }) => a.reply),
    };
  if (t === 'back' && str(v.reply))
    return { t, id: Number(v.id), at, activity, key, reply: String(v.reply), close: closeKey(v.close), tags: parseTags(v.tags) };
  if (t === 'mine')
    return {
      t,
      at,
      activity,
      key,
      answers: arr(v.answers)
        .map((a: any) => ({ reply: String(a?.reply ?? ''), tags: parseTags(a?.tags), id: Number(a?.id) > 0 ? Number(a.id) : null }))
        .filter((a: { reply: string }) => a.reply),
      more: v.more === true,
      oday: str(v.oday),
      groups: arr(v.groups)
        .map((g: any) => ({
          reply: String(g?.reply ?? ''),
          n: Number(g?.n) || 0,
          id: Number(g?.id) > 0 ? Number(g.id) : null,
          tags: parseTags(g?.tags),
          offered: g?.offered === true, // 1.6.3b: bu cevabı verenlerin hepsine teklif gitti ya da arkadaşsınız
        }))
        .filter((g: { reply: string; n: number }) => g.reply && g.n > 0),
    };
  return null;
}

export async function fetchInbox2(before?: string): Promise<InboxPage2 | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_inbox2', { p_before: before ?? null, p_days: 7 });
    if (error || !data) return null;
    const d = data as any;
    return {
      days: arr(d.days)
        .map((x: any) => {
          const day = str(x?.day);
          if (!day) return null;
          return {
            day,
            selam: x.selam === true,
            summary: parseSummary(x.summary),
            plan: parsePlan(x.plan),
            items: arr(x.items).map(parseItem).filter((i): i is InboxItem => !!i),
          };
        })
        .filter((x): x is InboxDay2 => !!x),
      more: d.more === true,
    };
  } catch {
    return null;
  }
}

export async function fetchInboxTop(): Promise<InboxTop | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_inbox_top');
    if (error || !data) return null;
    const d = data as any;
    const i = d.item;
    const item: TopItem | null =
      i && str(i.at) && str(i.activity) && str(i.key) && ['got', 'ask', 'back', 'answer'].includes(i.t)
        ? { t: i.t, id: Number(i.id), at: i.at, activity: i.activity, key: i.key, reply: str(i.reply), tags: i.tags ? parseTags(i.tags) : null }
        : null;
    return { item, ask: d.ask === true, got: Number(d.got) || 0, ans: Number(d.ans) || 0, first: d.first === true };
  } catch {
    return null;
  }
}

export async function inboxSeenStamp(): Promise<InboxStamp> {
  return readSeen();
}

// Mesaj kutusu en son ne zaman açıldı (yeni kartlara pembe nokta için)
const SEEN_AT_KEY = 'inbox_seen_at_v1';
export async function inboxSeenAt(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(SEEN_AT_KEY);
  } catch {
    return null;
  }
}
export async function markInboxSeenAt(): Promise<void> {
  await AsyncStorage.setItem(SEEN_AT_KEY, new Date().toISOString()).catch(() => {});
}

// Açılış kartı "Kapat": aynı damga için bir daha çıkmaz
const CARD_KEY = 'home_inbox_card_v1';
export async function cardDismissed(stamp: InboxStamp): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(CARD_KEY)) === `${stamp.got}:${stamp.ans}`;
  } catch {
    return false;
  }
}
export async function dismissCard(stamp: InboxStamp): Promise<void> {
  await AsyncStorage.setItem(CARD_KEY, `${stamp.got}:${stamp.ans}`).catch(() => {});
}

// Etiketler: Öğrenci · Çalışan · Çalışan öğrenci · Evdeki biri, ardından (varsa) o anki alt cevabı
const SEG: Record<string, { tr: string; en: string }> = {
  student: { tr: 'Öğrenci', en: 'Student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğrenci', en: 'Working student' },
  home: { tr: 'Evdeki biri', en: 'At home' },
};
export function tagLabels(tags: Tags | null, lang: Lang): string[] {
  if (!tags) return [];
  const tr = (lang as string) === 'tr';
  const out: string[] = [];
  if (tags.name) out.push(`🙂 ${tags.name}`); // 1.6.7d: takma adı varsa önce o
  const s = tags.seg ? SEG[tags.seg] : null;
  if (s) out.push(tr ? s.tr : s.en);
  if (tags.sub) out.push(tr ? tags.sub.tr : tags.sub.en);
  return out;
}

// "Ders çalışıyorum" -> "Ders çalışıyorken"; "Moladayım" -> "Moladayken"; "Kırgınım" -> "Kırgınken"
export function momentLabel(activityId: string, lang: Lang): string {
  const name = _activityName(activityId, lang);
  if ((lang as string) !== 'tr') return name;
  if (/yorum$/.test(name)) return name.replace(/yorum$/, 'yorken');
  if (/[ıiuü]m$/.test(name)) return name.slice(0, -2) + 'ken';
  return name;
}

// Cihazın saatine göre "21:14"
export function clockOf(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 1.6.0b: Mesaj kutusu bildirimi (isteğe bağlı). null: henüz seçmedi
export type NotifyMode = 'instant' | 'limited' | 'off';
export async function getNotifyMode(): Promise<NotifyMode | null | undefined> {
  try {
    if (!(await ensureSession())) return undefined;
    const { data, error } = await supabase.rpc('get_inbox_notify');
    if (error) return undefined;
    return data === 'instant' || data === 'limited' || data === 'off' ? data : null;
  } catch {
    return undefined;
  }
}
export async function setNotifyMode(mode: NotifyMode): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { data, error } = await supabase.rpc('set_inbox_notify', { p_mode: mode });
    return !error && (data as any)?.ok === true;
  } catch {
    return false;
  }
}

// 1.6.0c: karşılık alan tek dokunuşla kapanış bırakır (🙌 · 😄 · 🤝), bir kez
export async function closeReaction(id: number, close: CloseKey): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { data, error } = await supabase.rpc('close_reaction', { p_id: id, p_close: close });
    if (error || !data) return false;
    const d = data as any;
    return d.ok === true || d.error === 'already';
  } catch {
    return false;
  }
}

// 1.6.0c: "Şu An'dan hoş geldin" mesajı: ilk 3 gün ya da "Tamam, anladım" denene kadar
const WELCOME_KEY = 'inbox_welcome_done_v1';
export async function welcomeDone(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(WELCOME_KEY)) === '1';
  } catch {
    return true;
  }
}
export async function markWelcomeDone(): Promise<void> {
  await AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {});
}

// 1.6.0c: ana ekrandaki "İlk mesajın" kartı hayatta bir kez
const FIRST_CARD_KEY = 'home_first_msg_v1';
export async function firstCardShown(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(FIRST_CARD_KEY)) === '1';
  } catch {
    return true;
  }
}
export async function markFirstCardShown(): Promise<void> {
  await AsyncStorage.setItem(FIRST_CARD_KEY, '1').catch(() => {});
}

// 1.6.3u: Ana ekrandaki "Sen yokken" kartında Gör'e basınca Mesajlar › Anlardan açılsın
// (kart her zaman anlardan gelen tepki/soru gösterir; Sohbetler'de beklenen olunca yanlış bölüm açılıyordu)
let wantMomentsSeg = false;
const momentsSegListeners = new Set<() => void>();
export function requestMomentsSeg(): void {
  wantMomentsSeg = true;
  momentsSegListeners.forEach((f) => {
    try {
      f();
    } catch {}
  });
}
export function takeMomentsSeg(): boolean {
  const v = wantMomentsSeg;
  wantMomentsSeg = false;
  return v;
}
export function onMomentsSegRequest(cb: () => void): () => void {
  momentsSegListeners.add(cb);
  return () => {
    momentsSegListeners.delete(cb);
  };
}
