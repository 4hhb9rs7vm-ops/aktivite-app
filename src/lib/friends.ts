// Arkadaşlar: sunucu fonksiyonları ve telefondaki küçük kayıtlar.
// Sunucuda sadece görünen ad, arkadaşlık kayıtları ve 2 dakikalık QR kodları tutulur.
import { shared } from '@/lib/shared';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ensureSession, supabase } from '@/lib/supabase';

export const FRIEND_LIMIT = 50;

// Kullanım şartları sayfası (gizlilik politikasıyla aynı yerde yayınlanıyor)
export const TERMS_URLS = {
  tr: 'https://4hhb9rs7vm-ops.github.io/aktivite-app/kullanim-sartlari/',
  en: 'https://4hhb9rs7vm-ops.github.io/aktivite-app/terms/',
} as const;
export const PAIR_CODE_SECONDS = 120;
const QR_PREFIX = 'suan:pair:';

// Telefonda: arkadaşlar özelliği kuruldu mu (ad + kural onayı), sessize alınanlar
export const FRIENDS_SETUP_KEY = 'friends_setup_v1';
export const FRIEND_MUTES_KEY = 'friend_mutes_v1';

export type Friend = {
  id: string;
  name: string;
  activityId: string | null; // şu anki anı (yoksa null)
  moodHidden: boolean; // ruh hali seçmiş ama paylaşmıyor
  startedAt: string | null;
  occupation: FriendOcc | null; // 1.6.1: arkadaşlarına görünen meslek (eski "Öğrenci" seçimi gösterilmez)
  via: string | null; // 1.6.1: selamlaşarak tanıştıysanız o anın aktivitesi
  since: string | null; // arkadaşlığın kurulduğu an
  wakeAt?: string | null; // 1.6.4r: "Uyuyorum" seçtiyse uyanış saati
  official?: boolean; // 1.6.4x: Şu An Ekibi (resmi hesap)
};

// 1.6.1: Selamlaştığın kişiyle arkadaşlık. İki taraf da habersiz "evet" derse arkadaş olunur.
export type FriendOcc = 'uni' | 'worker' | 'both' | 'home' | 'student';
export const FRIEND_OCCS: { id: Exclude<FriendOcc, 'student'>; tr: string; en: string }[] = [
  { id: 'uni', tr: 'Üniversite öğrencisi', en: 'University student' },
  { id: 'worker', tr: 'Çalışan', en: 'Working' },
  { id: 'both', tr: 'Çalışan öğrenci', en: 'Working student' },
  { id: 'home', tr: 'Evde', en: 'At home' },
];
export const FRIEND_AGES = ['18-24', '25-34', '35-44', '45-54', '55+'] as const;
export function friendOccLabel(o: FriendOcc | null, lang: string): string | null {
  const x = FRIEND_OCCS.find((f) => f.id === o);
  return x ? (lang === 'tr' ? x.tr : x.en) : null;
}
export type MyFriendProfile = { name: string | null; age: string | null; occ: FriendOcc | null; ready: boolean; hidden: boolean; nameLeft: number | null; official?: boolean }; // 1.6.7d: nameLeft = kalan ad değiştirme hakkı (toplam 3)
export type OfferState = 'ask' | 'incoming' | 'waiting' | 'skipped' | 'friends'; // 1.6.2: incoming = karşı taraf evet dedi
export type ProfileError = 'name_length' | 'name_letters' | 'name_blocked' | 'name_taken' | 'age' | 'occ' | 'adult' | 'name_limit' | 'network';
export type OfferResult =
  | { ok: true; matched: true; name: string }
  | { ok: true; matched: false }
  | { ok: false; error: 'profile' | 'limit' | 'limit_me' | 'already' | 'sensitive' | 'not_found' | 'network' };

// Telefonda: ad kuralına uyuyor mu (sunucudaki kuralın kısa hali; asıl kontrol sunucuda)
export function nameLooksOk(name: string): boolean {
  const v = name.trim().replace(/\s+/g, ' ');
  const n = [...v].length;
  if (n < 3 || n > 9) return false;
  if (/[0-9!-\/:-@\[-`{-~]/.test(v)) return false;
  // Harf sayısının (en az 3) asıl kontrolü sunucuda; burada büyük/küçük harfi olanları sayarız
  const letters = [...v].filter((ch) => ch.toLowerCase() !== ch.toUpperCase()).length;
  return letters >= 3 || letters === 0;
}

export type PairError = 'expired' | 'self' | 'already' | 'limit_me' | 'limit_them' | 'no_profile' | 'invalid' | 'network';
export type ReportReason = 'name' | 'harassment' | 'other';

// ---- Telefondaki kayıtlar ----
export async function isFriendsSetup(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(FRIENDS_SETUP_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function loadMutes(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(FRIEND_MUTES_KEY);
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function saveMutes(ids: string[]): Promise<void> {
  try {
    await AsyncStorage.setItem(FRIEND_MUTES_KEY, JSON.stringify(ids));
  } catch {}
}

// ---- QR içeriği ----
export function qrValue(code: string): string {
  return QR_PREFIX + code;
}

export function parseQr(data: string): string | null {
  if (!data || !data.startsWith(QR_PREFIX)) return null;
  const code = data.slice(QR_PREFIX.length).trim();
  return /^[a-f0-9]{32}$/.test(code) ? code : null;
}

// ---- Sunucu çağrıları ----
async function rpc<T = any>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!(await ensureSession())) throw new Error('network');
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

// İlk açılış (ad + kural onayı) ya da ad değişikliği
export async function setupFriends(name: string, moodShare: boolean): Promise<void> {
  await rpc('upsert_friend_profile', { p_name: name });
  await rpc('set_friend_settings', { p_mood_share: moodShare, p_invisible: false });
  await AsyncStorage.setItem(FRIENDS_SETUP_KEY, '1');
}

// 1.6.7d: kalan ad değiştirme hakkı (ilk seçim sayılmaz; toplam 3). Bağlantı yoksa null
export async function nameChangesLeft(): Promise<number | null> {
  try {
    const n = await rpc<number>('name_changes_left');
    return typeof n === 'number' ? n : null;
  } catch {
    return null;
  }
}

export async function updateFriendName(name: string): Promise<void> {
  await rpc('upsert_friend_profile', { p_name: name });
}

export async function updateMoodShare(moodShare: boolean): Promise<void> {
  await rpc('set_friend_settings', { p_mood_share: moodShare, p_invisible: false });
}

export async function createPairCode(): Promise<{ code: string } | { error: PairError }> {
  try {
    const r = await rpc<{ code?: string; error?: PairError }>('create_pair_code');
    return r.code ? { code: r.code } : { error: r.error ?? 'network' };
  } catch {
    return { error: 'network' };
  }
}

export async function peekPairCode(code: string): Promise<{ name: string } | { error: PairError }> {
  try {
    const r = await rpc<{ ok?: boolean; name?: string; error?: PairError }>('peek_pair_code', { p_code: code });
    return r.ok ? { name: r.name ?? '' } : { error: r.error ?? 'network' };
  } catch {
    return { error: 'network' };
  }
}

export async function redeemPairCode(code: string): Promise<{ name: string } | { error: PairError }> {
  try {
    const r = await rpc<{ ok?: boolean; name?: string; error?: PairError }>('redeem_pair_code', { p_code: code });
    return r.ok ? { name: r.name ?? '' } : { error: r.error ?? 'network' };
  } catch {
    return { error: 'network' };
  }
}

// "Kodum" ekranı: kod kullanıldı mı, kim ekledi?
export async function pairCodeStatus(code: string): Promise<{ used: boolean; name?: string }> {
  try {
    const r = await rpc<{ used: boolean; name?: string }>('pair_code_status', { p_code: code });
    return r ?? { used: false };
  } catch {
    return { used: false };
  }
}

export async function getFriends(): Promise<Friend[]> {
  const rows = await rpc<any[]>('get_friends');
  return (rows ?? []).map((r) => ({
    id: r.friend_id,
    name: r.display_name,
    activityId: r.activity_id ?? null,
    moodHidden: !!r.mood_hidden,
    startedAt: r.started_at ?? null,
    occupation: (['uni', 'worker', 'both', 'home'] as string[]).includes(r.occupation) ? r.occupation : null,
    via: typeof r.via_activity === 'string' ? r.via_activity : null,
    since: typeof r.since === 'string' ? r.since : null,
    wakeAt: typeof r.wake_at === 'string' ? r.wake_at : null,
    official: r.official === true,
  }));
}

// 1.6.4r: uyanış saati "06:40" (geçmişse boş)
export function wakeTimeText(wakeAt: string | null | undefined): string | null {
  if (!wakeAt) return null;
  const t = Date.parse(wakeAt);
  if (!Number.isFinite(t) || t <= Date.now()) return null;
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---- 1.6.1: Selamlaştığın kişiyle arkadaşlık ----
export async function getMyFriendProfile(): Promise<MyFriendProfile | null> {
  try {
    const r = await rpc<any>('get_my_friend_profile');
    return {
      name: typeof r?.name === 'string' ? r.name : null,
      age: typeof r?.age === 'string' ? r.age : null,
      occ: typeof r?.occ === 'string' ? (r.occ as FriendOcc) : null,
      ready: r?.ready === true,
      hidden: r?.hidden === true,
      nameLeft: typeof r?.name_left === 'number' ? r.name_left : null,
      official: r?.official === true,
    };
  } catch {
    return null;
  }
}

export async function saveFriendProfile(name: string, age: string, occ: FriendOcc): Promise<{ ok: true } | { error: ProfileError }> {
  try {
    const r = await rpc<{ ok?: boolean; error?: ProfileError }>('set_friend_profile2', {
      p_name: name.trim().replace(/\s+/g, ' '),
      p_age: age,
      p_occ: occ,
      p_adult: true,
    });
    if (r?.ok) {
      await AsyncStorage.setItem(FRIENDS_SETUP_KEY, '1').catch(() => {});
      return { ok: true };
    }
    return { error: r?.error ?? 'network' };
  } catch {
    return { error: 'network' };
  }
}

export async function friendOfferStates(ids: number[]): Promise<Record<number, OfferState>> {
  const out: Record<number, OfferState> = {};
  if (!ids.length) return out;
  try {
    const rows = await rpc<{ event_id: number; state: OfferState }[]>('friend_offer_state', { p_ids: ids });
    for (const r of rows ?? []) out[Number(r.event_id)] = r.state;
  } catch {}
  return out;
}

export async function offerFriend(eventId: number, yes: boolean): Promise<OfferResult> {
  try {
    const r = await rpc<any>('offer_friend', { p_event: eventId, p_yes: yes });
    if (r?.ok && r.matched) return { ok: true, matched: true, name: String(r.name ?? '') };
    if (r?.ok) return { ok: true, matched: false };
    return { ok: false, error: r?.error ?? 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// 1.6.3: sorduğun soruya aynı cevabı verenlerin hepsine tek seferde teklif (günlük sınırda 1 sayılır)
export type GroupOfferResult =
  | { ok: true; sent: number; matched: string[] }
  | { ok: false; error: 'profile' | 'limit' | 'limit_me' | 'none' | 'sensitive' | 'network' };
export async function offerFriendGroup(day: string, activity: string, key: string, reply: string): Promise<GroupOfferResult> {
  try {
    const r = await rpc<any>('offer_friend_group', { p_day: day, p_activity: activity, p_key: key, p_reply: reply });
    if (r?.ok)
      return { ok: true, sent: Number(r.sent) || 0, matched: Array.isArray(r.matched) ? r.matched.map((x: unknown) => String(x)) : [] };
    return { ok: false, error: r?.error ?? 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function removeFriend(id: string): Promise<void> {
  await rpc('remove_friend', { p_friend: id });
}

// 1.6.6e: engelle (arkadaşlıktan çıkarır; bir daha ekleyemez, oyuna çağıramaz, rastgele oyunda eşleşmez)
export async function blockFriend(id: string): Promise<void> {
  await rpc('block_user', { p_user: id });
}

export async function reportFriend(id: string, reason: ReportReason): Promise<void> {
  await rpc('report_friend', { p_friend: id, p_reason: reason });
}

// Sıfırlamada "Arkadaşlarımı da sil": herkesin listesinden çıkar
export async function deleteFriendData(): Promise<void> {
  await rpc('delete_friend_data');
  await AsyncStorage.multiRemove([FRIENDS_SETUP_KEY, FRIEND_MUTES_KEY]);
}

// Avatar renkleri: aynı ad hep aynı renk
const AVATAR_COLORS: [string, string][] = [
  ['#E6ECFF', '#3F3BC9'],
  ['#FFF1E3', '#B4570F'],
  ['#E3F5EC', '#146C43'],
  ['#FCE8EF', '#B0275A'],
  ['#E6F4F7', '#11697A'],
  ['#F1EAFE', '#6A3FC4'],
];
export function avatarColors(name: string): [string, string] {
  let h = 0;
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

// ---- 1.6.4e: bana gelen arkadaşlık teklifleri (Mesaj kutusunun en üstü) ----
// Gönderenin kimliği gelmez; yalnızca hangi anda karşılaşıldığı ve ne dendiği.
export type IncomingOffer = {
  event: number; // offerFriend için tepki kimliği
  activity: string;
  key: string; // tepki
  reply: string | null; // tepkiye verilen cevap
  theySent: boolean; // tepkiyi o mu bıraktı (değilse o cevapladı)
  occ: string | null;
  at: string;
};

export async function getIncomingOffers(): Promise<IncomingOffer[] | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await shared('offers', async () => await supabase.rpc('get_incoming_offers'));
    if (error || !Array.isArray(data)) return null;
    return (data as any[])
      .map((r) => ({
        event: Number(r?.event) || 0,
        activity: String(r?.activity ?? ''),
        key: String(r?.key ?? ''),
        reply: typeof r?.reply === 'string' ? r.reply : null,
        theySent: r?.they_sent === true,
        occ: typeof r?.occ === 'string' ? r.occ : null,
        at: String(r?.at ?? ''),
      }))
      .filter((r) => r.event > 0 && r.activity && r.key);
  } catch {
    return null; // sunucu fonksiyonu yoksa bölüm görünmez
  }
}

// ---- 1.6.4l: ilk gün bağlantı kartı (ana ekran) ----
// Arkadaşı olmayan biri için son 24 saatte karşılık bulan, henüz teklif gönderilmemiş en yeni konuşma.
export type ConnectSuggestion = {
  event: number;
  activity: string;
  key: string;
  reply: string;
  mine: boolean; // tepkiyi/soruyu ben gönderdim (o cevapladı)
  occ: string | null;
  incoming: boolean; // o zaten teklif göndermiş
  more: number; // başka uygun kişi sayısı
};

export async function getConnectSuggestion(): Promise<ConnectSuggestion | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_connect_suggestion');
    if (error || !data || typeof data !== 'object') return null;
    const r = data as any;
    const s: ConnectSuggestion = {
      event: Number(r.event) || 0,
      activity: String(r.activity ?? ''),
      key: String(r.key ?? ''),
      reply: String(r.reply ?? ''),
      mine: r.mine === true,
      occ: typeof r.occ === 'string' ? r.occ : null,
      incoming: r.incoming === true,
      more: Math.max(0, Number(r.more) || 0),
    };
    return s.event > 0 && s.activity && s.key ? s : null;
  } catch {
    return null;
  }
}

// 1.6.4x: açık davet — bu anda daha önce arkadaşlık teklifi göndermiş biri (kimliği gösterilmez)
export type OpenInvite = { event: number; activity: string; occ: string | null; age: string | null; at: string };

export async function getOpenInvite(activity: string): Promise<OpenInvite | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_open_invite', { p_activity: activity });
    if (error || !data || typeof data !== 'object') return null;
    const r = data as any;
    const v: OpenInvite = {
      event: Number(r.event) || 0,
      activity: String(r.activity ?? ''),
      occ: typeof r.occ === 'string' ? r.occ : null,
      age: typeof r.age === 'string' ? r.age : null,
      at: String(r.at ?? ''),
    };
    return v.event > 0 ? v : null;
  } catch {
    return null;
  }
}

export async function answerOpenInvite(
  event: number,
  yes: boolean
): Promise<{ ok: true; name: string | null } | { ok: false; error: string }> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('answer_open_invite', { p_event: event, p_yes: yes });
    if (error || !data) return { ok: false, error: 'network' };
    const r = data as any;
    if (r.error) return { ok: false, error: String(r.error) };
    return { ok: true, name: typeof r.name === 'string' ? r.name : null };
  } catch {
    return { ok: false, error: 'network' };
  }
}
