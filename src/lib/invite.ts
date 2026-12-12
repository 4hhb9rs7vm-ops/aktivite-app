// Davet: uzaktaki arkadaşı linkle eklemek (1.6.9v: kullanıcı kod görmez/girmez; kod sadece linkin içinde).
// Kurallar sunucuda: link 7 gün geçerli, en fazla 10 kişi, günde en fazla 5 davet,
// saatte 10 yanlış deneme sınırı. Linki/kodu açan kişi "Kabul et" derse ikisi hemen arkadaş olur
// (davet eden, linki gönderirken razı olmuş sayılır) ve davet edene "arkadaşın oldu" bildirimi gider.
// Eski sürümden kalan bekleyen istekler için onay ekranı Arkadaşlar sekmesinde durur.
import { Linking, Platform, Share } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';

import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import { requestNotificationPermission } from '@/lib/notifications';
import { registerPushToken } from '@/lib/ask';
import { claimShareBonus, noteInviteBonusJoined } from '@/lib/prediction';
import { loadMe } from '@/lib/me';

// Davet sayfası (web). Alan adı gelince sadece bu satır değişir.
export const INVITE_PAGE = 'https://4hhb9rs7vm-ops.github.io/aktivite-app/d/';

export type Invite = { id: string; code: string; expiresAt: number; uses: number; maxUses: number };
export type InviteRequest = { id: string; name: string; createdAt: number };
// Benim gönderdiğim, onay bekleyen istek
export type SentRequest = { id: string; name: string; createdAt: number };

export type CreateInviteResult =
  | { ok: true; invite: Invite }
  | { ok: false; error: 'no_profile' | 'limit_me' | 'daily_limit' | 'busy' | 'network' };

export type RequestInviteResult =
  | { ok: true; name: string; friendId: string }
  | {
      ok: false;
      error:
        | 'no_profile'
        | 'too_many'
        | 'not_found'
        | 'full'
        | 'self'
        | 'already'
        | 'pending'
        | 'limit_me'
        | 'limit_them'
        | 'network';
    };

export type DecideResult =
  | { ok: true; name?: string }
  | { ok: false; error: 'not_found' | 'limit_me' | 'limit_them' | 'network' };

// Kod: 1 harf + 3 rakam. Kullanıcının yazdığını temizle (küçük harf, boşluk, tire).
export function cleanCode(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
}
export function isValidCode(code: string): boolean {
  return /^[A-Z][0-9]{3}$/.test(code);
}

export function inviteUrl(code: string, name?: string): string {
  const n = name ? `&n=${encodeURIComponent(name.slice(0, 24))}` : '';
  return `${INVITE_PAGE}?c=${code}${n}`;
}

// İndirme sayfası (kişisel davet bağlantısı kurulamadığında)
export const DOWNLOAD_PAGE = 'https://4hhb9rs7vm-ops.github.io/aktivite-app/indir/';

// 1.5.9: paylaşılacak bağlantı. Görünen adı olan kişide kendi davet bağlantısı (arkadaşı gelince iki tarafa puan),
// yoksa indirme sayfası. Ana ekrandaki paylaşımla aynı kural.
export async function shareLink(): Promise<{ url: string; invite: boolean }> {
  try {
    const me = await loadMe();
    if (me.displayName) {
      const list = await getMyInvites();
      const now = Date.now();
      let inv = list.find((i) => i.expiresAt > now && i.uses < i.maxUses) ?? null;
      if (!inv) {
        const r = await createInvite();
        if ('invite' in r) inv = r.invite;
      }
      if (inv) return { url: inviteUrl(inv.code, me.displayName), invite: true };
    }
  } catch {}
  return { url: DOWNLOAD_PAGE, invite: false };
}

// 1.5.9: Günün Sorusu'nu arkadaşa soran mesaj. Karşı tarafa bir soru sorar; bağlantı metnin içinde gider.
export function questionMessage(a: {
  question: string;
  answer: string;
  club: string | null;
  pct: number | null; // null: oran henüz yok
  live: boolean; // true: "şu ana kadar", false: kesin sonuç
  url: string;
  lang: 'tr' | 'en' | string;
}): string {
  if (a.lang === 'tr') {
    const mine = `Ben "${a.answer}" dedim`;
    const stat = a.pct === null ? '.' : a.live ? `, şu ana kadar %${a.pct} benim gibi düşünüyor.` : `, %${a.pct} benim gibi düşünmüş.`;
    const club = a.club ? ` ${a.club} üyesiyim 😄` : '';
    return `${a.question}\n${mine}${stat}${club}\n\nSen ne derdin? Şu An'da cevapla, aynı kulüpte miyiz görelim 👇\n${a.url}`;
  }
  const mine = `I said "${a.answer}"`;
  const stat = a.pct === null ? '.' : a.live ? `, and so far ${a.pct}% agree with me.` : `, and ${a.pct}% agreed with me.`;
  const club = a.club ? ` I'm in the ${a.club} 😄` : '';
  return `${a.question}\n${mine}${stat}${club}\n\nWhat would you say? Answer on Şu An and see if we're in the same club 👇\n${a.url}`;
}

// 1.5.7: an paylaşımı mesajı. Bağlantı metnin içinde gider; elle yapıştırmak gerekmez.
export function momentMessage(activity: string, pct: string | null, url: string, lang: 'tr' | 'en' | string): string {
  if (lang === 'tr') {
    const line = pct ? `Şu An'da insanların ${pct} kadarı benimle aynı şeyi yapıyor.` : `Şu An'da kaç kişi benimle aynı şeyi yapıyor, bak.`;
    return `Şu an: ${activity} 👀\n${line} Sen ne yapıyorsun?\n${url}`;
  }
  const line = pct ? `${pct} of people on Şu An are doing the same thing.` : `See how many people on Şu An are doing the same thing.`;
  return `Right now: ${activity} 👀\n${line} What about you?\n${url}`;
}

export function inviteMessage(code: string, name: string | undefined, lang: 'tr' | 'en' | string): string {
  const url = inviteUrl(code, name);
  // 1.6.9v: kod yok; linke dokunan doğrudan arkadaş olur
  return lang === 'tr'
    ? `Şu An'da arkadaşım ol 👀 Ne yaptığımı gör, "Hadi birlikte ders çalışalım" de 📚\nLinke dokun, hemen arkadaş olalım:\n${url}`
    : `Be my friend on Şu An 👀 See what I'm up to and say "Let's study together" 📚\nTap the link and we're friends:\n${url}`;
}

// ---- 1.6.9v: Uygulama yüklü değilken gelen davet ----
// Android: davet sayfası mağazaya "c=K472&n=Ahmet" kurulum bilgisiyle gider; ilk açılışta buradan okunur.
// Yerel modül (expo-application) 1.6.1 mağaza sürümüyle gelir; JS paketine bağlı değiliz, eski sürümde sessizce null döner.
export async function readReferrerInvite(): Promise<{ code: string; name: string } | null> {
  try {
    if (Platform.OS !== 'android') return null;
    const App: any = requireOptionalNativeModule('ExpoApplication');
    if (!App || typeof App.getInstallReferrerAsync !== 'function') return null;
    const raw: string = String((await App.getInstallReferrerAsync()) || '');
    let s = raw;
    try {
      if (s.includes('%')) s = decodeURIComponent(s);
    } catch {}
    const m = s.match(/(?:^|[&?])c=([A-Za-z][0-9]{3})(?:&|$)/);
    if (!m) return null;
    const nm = s.match(/(?:^|[&?])n=([^&]{1,60})/);
    let name = '';
    try {
      name = nm ? decodeURIComponent(nm[1].replace(/\+/g, ' ')).replace(/[<>]/g, '').trim().slice(0, 24) : '';
    } catch {
      name = '';
    }
    return { code: m[1].toUpperCase(), name };
  } catch {
    return null;
  }
}

// iPhone (ve kurulum bilgisi gelmeyen Android): aynı ağdan son 45 dakikada tek bir davet linkine dokunulduysa
// sunucu onu önerir. Tahmin olduğu için kullanıcı onaylar.
export async function matchInvite(): Promise<{ code: string; name: string } | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('invite_match', { p_platform: Platform.OS });
    if (error || !data || typeof data.code !== 'string' || !isValidCode(data.code)) return null;
    return { code: data.code, name: typeof data.name === 'string' ? data.name.slice(0, 24) : '' };
  } catch {
    return null;
  }
}

// ---- Sunucu çağrıları ----
export async function createInvite(): Promise<CreateInviteResult> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('create_invite');
    if (error || !data) return { ok: false, error: 'network' };
    if (data.error) return { ok: false, error: data.error };
    const invite: Invite = {
      id: data.id,
      code: data.code,
      expiresAt: new Date(data.expires_at).getTime(),
      uses: 0,
      maxUses: 10,
    };
    track('invite_created', {});
    return { ok: true, invite };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function getMyInvites(): Promise<Invite[]> {
  try {
    if (!(await ensureSession())) return [];
    const { data, error } = await supabase.rpc('get_my_invites');
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any) => ({
      id: r.id,
      code: r.code,
      expiresAt: new Date(r.expires_at).getTime(),
      uses: r.uses ?? 0,
      maxUses: r.max_uses ?? 10,
    }));
  } catch {
    return [];
  }
}

export async function revokeInvite(id: string): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { error } = await supabase.rpc('revoke_invite', { p_id: id });
    return !error;
  } catch {
    return false;
  }
}

// Kodu kullan: davet edene istek gider ve ona bildirim gönderilir.
export async function requestInvite(rawCode: string): Promise<RequestInviteResult> {
  const code = cleanCode(rawCode);
  if (!isValidCode(code)) return { ok: false, error: 'not_found' };
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    // Kabul: sunucu isteği oluşturur ve davet eden adına onaylar, ikisi hemen arkadaş olur
    const { data, error } = await supabase.rpc('accept_invite', { p_code: code });
    if (error || !data) return { ok: false, error: 'network' };
    if (data.error) {
      track('invite_request', { result: data.error });
      return { ok: false, error: data.error };
    }
    track('invite_request', { result: 'ok' });
    if (data.request_id) {
      // Davet edene "… davetinle arkadaşın oldu" bildirimi
      supabase.functions
        .invoke('sor', { body: { action: 'invite_friend', requestId: data.request_id } })
        .catch(() => {});
    }
    if (data.friend_id) await markFriendsSeen([data.friend_id]);
    // 1.5.7: bağlantıdan katılana ve davet edene 50'şer puan (sunucu yazdıysa)
    if (data.bonus === true) noteInviteBonusJoined(data.name || '').catch(() => {});
    return { ok: true, name: data.name || '', friendId: data.friend_id || '' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function getInviteRequests(): Promise<InviteRequest[]> {
  try {
    if (!(await ensureSession())) return [];
    const { data, error } = await supabase.rpc('get_invite_requests');
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any) => ({ id: r.id, name: r.name || '', createdAt: new Date(r.created_at).getTime() }));
  } catch {
    return [];
  }
}

// Onayla / reddet. Onaylanınca katılana bildirim gider. Reddedilince bildirim gitmez.
export async function decideInviteRequest(id: string, accept: boolean): Promise<DecideResult> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('decide_invite_request', { p_id: id, p_accept: accept });
    if (error || !data) return { ok: false, error: 'network' };
    if (data.error) return { ok: false, error: data.error };
    track('invite_decided', { accept });
    if (accept) {
      supabase.functions.invoke('sor', { body: { action: 'invite_accepted', requestId: id } }).catch(() => {});
    }
    return { ok: true, name: data.name };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// ---- 1.6.3z: Doğru anda davet ----
// Davet yalnızca kişinin arkadaşını gerçekten aradığı yerlerde çıkar:
//  'row_empty'   ana ekran "Arkadaşların şu an" boşken
//  'after_react' bir arkadaşa tepki gönderdikten hemen sonra (günde bir kez)
//  'dq_empty'    Günün Sorusu sonucunda henüz cevaplayan arkadaş yokken
export type InviteSrc = 'row_empty' | 'after_react' | 'dq_empty' | 'points'; // 164n: puan sayfası

export function friendInviteMessage(url: string, lang: 'tr' | 'en' | string): string {
  return lang === 'tr'
    ? `Ben Şu An'dayım, sen şu an ne yapıyorsun? 👀\nLinke dokun, arkadaş olalım:\n${url}`
    : `I'm on Şu An. What are you up to right now? 👀\nTap the link and we're friends:\n${url}`;
}

// Bağlantıyı hazırlar (görünen adı varsa kişisel davet), mesajı kurar, WhatsApp'ı açar.
export async function inviteViaWhatsApp(src: InviteSrc, lang: 'tr' | 'en' | string, build?: (url: string) => string): Promise<void> {
  track('invite_cta', { src });
  const link = await shareLink();
  const msg = build ? build(link.url) : friendInviteMessage(link.url, lang);
  await shareInviteWhatsApp(msg, src, link.invite);
}

// ---- Paylaşma ----
// WhatsApp yüklüyse doğrudan WhatsApp açılır, değilse telefonun paylaşma ekranı.
export async function shareInviteWhatsApp(message: string, src?: InviteSrc, personal?: boolean): Promise<void> {
  track('invite_shared', { via: 'whatsapp', src: src ?? null, invite: personal ?? null });
  try {
    await Linking.openURL(`whatsapp://send?text=${encodeURIComponent(message)}`);
  } catch {
    await Share.share({ message }).catch(() => {});
  }
  // 1.5.7: davet bağlantısını göndermek de "ilk paylaşım" sayılır (bir kereliğine 25 puan)
  claimShareBonus().catch(() => {});
}

export async function shareInviteOther(message: string): Promise<void> {
  track('invite_shared', { via: 'share' });
  try {
    const r = await Share.share({ message });
    if (r.action !== Share.dismissedAction) claimShareBonus().catch(() => {});
  } catch {}
}

// ---- Linkten gelen kod ----
// aktiviteapp://davet?c=K472 açılınca kod burada bekler; Arkadaşlar sekmesi açılınca alır.
let pendingCode: string | null = null;
const codeListeners = new Set<(code: string) => void>();

export function setPendingInviteCode(raw: string): void {
  const code = cleanCode(raw);
  if (!isValidCode(code)) return;
  track('invite_link_open', {});
  if (codeListeners.size) codeListeners.forEach((f) => f(code));
  else pendingCode = code;
}

export function onInviteCode(cb: (code: string) => void): () => void {
  codeListeners.add(cb);
  if (pendingCode) {
    const c = pendingCode;
    pendingCode = null;
    cb(c);
  }
  return () => {
    codeListeners.delete(cb);
  };
}

// ---- Gönderdiğim istekler (onay bekleyenler) ----
export async function getSentRequests(): Promise<SentRequest[]> {
  try {
    if (!(await ensureSession())) return [];
    const { data, error } = await supabase.rpc('get_my_sent_requests');
    if (error || !Array.isArray(data)) return [];
    return data.map((r: any) => ({ id: r.id, name: r.name || '', createdAt: new Date(r.created_at).getTime() }));
  } catch {
    return [];
  }
}

export async function cancelSentRequest(id: string): Promise<boolean> {
  try {
    if (!(await ensureSession())) return false;
    const { data, error } = await supabase.rpc('cancel_invite_request', { p_id: id });
    return !error && data === true;
  } catch {
    return false;
  }
}

// ---- Davet bildirimleri ----
// Davet oluşturan "katıldı", istek gönderen "kabul etti" bildirimini alsın diye izni ister ve cihazı kaydeder.
// Yeni kurulan telefonda izin verilmediyse cihaz kayıtlı olmuyor, bildirim gitmiyordu.
export async function enableInviteNotifications(): Promise<void> {
  try {
    if (await requestNotificationPermission()) await registerPushToken(true);
  } catch {}
}

// ---- Davet listeleri değişti (davet ekranında istek gönderilince Arkadaşlar sekmesi yenilensin) ----
const changeListeners = new Set<() => void>();
export function notifyInvitesChanged(): void {
  changeListeners.forEach((f) => {
    try {
      f();
    } catch {}
  });
}
export function onInvitesChanged(cb: () => void): () => void {
  changeListeners.add(cb);
  return () => {
    changeListeners.delete(cb);
  };
}

// ---- Yeni arkadaş uyarısı ----
// Bildirim kapalı olsa bile Arkadaşlar sekmesinde "🎉 Berza arkadaşın oldu" gösterebilmek için
// daha önce görülen arkadaşları telefonda tutarız. İlk açılışta mevcut liste sessizce kaydedilir.
const SEEN_KEY = 'friends_seen_v1';

async function loadSeen(): Promise<string[] | null> {
  try {
    const raw = await AsyncStorage.getItem(SEEN_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

export async function markFriendsSeen(ids: string[]): Promise<void> {
  const cur = (await loadSeen()) ?? [];
  const next = Array.from(new Set([...cur, ...ids])).slice(-200);
  await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next)).catch(() => {});
}

// Listeyi görülenlerle karşılaştır: yeni olanları döndür ve hepsini görüldü say
export async function takeNewFriends(ids: string[]): Promise<string[]> {
  const seen = await loadSeen();
  if (seen === null) {
    await AsyncStorage.setItem(SEEN_KEY, JSON.stringify(ids)).catch(() => {});
    return [];
  }
  const set = new Set(seen);
  const fresh = ids.filter((id) => !set.has(id));
  if (fresh.length) await markFriendsSeen(fresh);
  return fresh;
}

// ---- "Daha sonra" denen davet ----
// Linki açan kişi karar vermezse davet telefonda 24 saat saklanır; Arkadaşlar sekmesinin üstünde
// "Bekleyen davet" olarak görünür, oradan kabul edebilir ya da silebilir.
const LATER_KEY = 'invite_later_v1';
const LATER_TTL_MS = 24 * 3600 * 1000;
export type LaterInvite = { code: string; name: string; savedAt: number };

export async function saveLaterInvite(code: string, name: string): Promise<void> {
  const v: LaterInvite = { code: cleanCode(code), name: (name || '').slice(0, 24), savedAt: Date.now() };
  await AsyncStorage.setItem(LATER_KEY, JSON.stringify(v)).catch(() => {});
}

export async function getLaterInvite(): Promise<LaterInvite | null> {
  try {
    const raw = await AsyncStorage.getItem(LATER_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as LaterInvite;
    if (!v || !isValidCode(v.code) || Date.now() - v.savedAt > LATER_TTL_MS) {
      await AsyncStorage.removeItem(LATER_KEY).catch(() => {});
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

export async function clearLaterInvite(): Promise<void> {
  await AsyncStorage.removeItem(LATER_KEY).catch(() => {});
}
