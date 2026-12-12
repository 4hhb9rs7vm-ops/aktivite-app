// 1.6.9u: Öneriler (kullanıcı → Şu An Ekibi) ve ekip masası (destek talepleri + öneriler, sadece ekip hesabı).
import { ensureSession, supabase } from '@/lib/supabase';

export type IdeaTopic = 'moment' | 'message' | 'game' | 'design' | 'other';
export const IDEA_TOPICS: { id: IdeaTopic; emoji: string; tr: string; en: string }[] = [
  { id: 'moment', emoji: '✨', tr: 'Yeni an', en: 'New moment' },
  { id: 'message', emoji: '💬', tr: 'Soru / mesaj', en: 'Question / message' },
  { id: 'game', emoji: '🎮', tr: 'Oyun', en: 'Game' },
  { id: 'design', emoji: '🎨', tr: 'Tasarım', en: 'Design' },
  { id: 'other', emoji: '🤔', tr: 'Başka', en: 'Other' },
];
export function topicInfo(id: string) {
  return IDEA_TOPICS.find((t) => t.id === id) ?? IDEA_TOPICS[4];
}

export type IdeaStatus = 'new' | 'thinking' | 'added' | 'no' | 'thanks' | 'exists'; // 1.7.0s: thanks · exists
export type MyIdea = { id: number; topic: string; body: string; status: IdeaStatus; note: string | null; at: string };
export type MyIdeas = { total: number; added: number; items: MyIdea[] };

export type SubmitResult = 'ok' | 'length' | 'limit' | 'bad_topic' | 'need_moment' | 'network';
export async function submitIdea(topic: IdeaTopic, body: string): Promise<SubmitResult> {
  try {
    if (!(await ensureSession())) return 'network';
    const { data, error } = await supabase.rpc('idea_submit', { p_topic: topic, p_body: body });
    if (error) return 'network';
    if (data?.ok) {
      ideaListeners.forEach((f) => f());
      return 'ok';
    }
    const e = data?.error;
    return e === 'length' || e === 'limit' || e === 'bad_topic' || e === 'need_moment' ? e : 'network';
  } catch {
    return 'network';
  }
}

export async function getMyIdeas(): Promise<MyIdeas> {
  try {
    if (!(await ensureSession())) return { total: 0, added: 0, items: [] };
    const { data } = await supabase.rpc('my_ideas');
    const out: MyIdeas = {
      total: Number(data?.total) || 0,
      added: Number(data?.added) || 0,
      items: Array.isArray(data?.items) ? (data.items as MyIdea[]) : [],
    };
    // 1.6.9x: 3 mesaj önerisi eklenince "Mesaj Ustası" rozeti (sunucu da kontrol eder)
    if (out.items.filter((x) => x.topic === 'message' && x.status === 'added').length >= 3) {
      import('@/lib/badges').then((m) => m.awardBadges(['mesaj_ustasi'])).catch(() => {});
    }
    return out;
  } catch {
    return { total: 0, added: 0, items: [] };
  }
}

const ideaListeners = new Set<() => void>();
export function onIdeasChanged(cb: () => void): () => void {
  ideaListeners.add(cb);
  return () => {
    ideaListeners.delete(cb);
  };
}

// Öneri ekranını her yerden aç (Ben kartı, ekip sohbetindeki "Önerim var")
const sheetListeners = new Set<(from: string) => void>();
export function openIdeaSheet(from: string): void {
  sheetListeners.forEach((f) => f(from));
}
export function onIdeaSheetRequest(cb: (from: string) => void): () => void {
  sheetListeners.add(cb);
  return () => {
    sheetListeners.delete(cb);
  };
}

// ---- Ekip masası (sadece Şu An Ekibi hesabı; sunucu başkasına null döner) ----
export type DeskRequest = { id: number; user: string; name: string; topic: string; at: string; done: boolean };
export type DeskIdea = { id: number; user: string; name: string; topic: string; body: string; status: IdeaStatus; at: string };
export type Desk = { requests: DeskRequest[]; ideas: DeskIdea[]; open: number };

export async function getTeamDesk(): Promise<Desk | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data } = await supabase.rpc('team_desk');
    if (!data) return null;
    return {
      requests: Array.isArray(data.requests) ? data.requests : [],
      ideas: Array.isArray(data.ideas) ? data.ideas : [],
      open: Number(data.open) || 0,
    };
  } catch {
    return null;
  }
}
export async function setRequestDone(id: number, done: boolean): Promise<boolean> {
  try {
    const { data } = await supabase.rpc('team_request_done', { p_id: id, p_done: done });
    return !!data?.ok;
  } catch {
    return false;
  }
}
export async function setIdeaStatus(id: number, status: IdeaStatus, note?: string): Promise<boolean> {
  try {
    const { data } = await supabase.rpc('team_idea_status', { p_id: id, p_status: status, p_note: note ?? null });
    return !!data?.ok;
  } catch {
    return false;
  }
}

// Bildirimden gelindiyse Mesajlar > Destek talepleri açılsın
let wantDesk = false;
const deskListeners = new Set<() => void>();
export function requestDeskSeg(): void {
  wantDesk = true;
  deskListeners.forEach((f) => f());
}
export function takeDeskSeg(): boolean {
  const v = wantDesk;
  wantDesk = false;
  return v;
}
export function onDeskSegRequest(cb: () => void): () => void {
  deskListeners.add(cb);
  return () => {
    deskListeners.delete(cb);
  };
}
