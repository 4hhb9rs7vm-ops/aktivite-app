// 1.6.7d: Takma ad doğru anda sorulur (açılışta değil).
// Bir selama/soruya karşılık verirken ya da ilk kez tepki bırakırken, adı yoksa kısa bir sayfa çıkar.
// "Şimdi değil" denirse 6 saat sorulmaz; 3 kez geçilirse bir daha sorulmaz. Ad seçilince hiç sorulmaz.
// Sayfa kapanınca (kaydetse de geçse de) kişinin yaptığı iş kaldığı yerden devam eder.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getMyFriendProfile } from '@/lib/friends';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

const KEY = 'name_ask_v1'; // { named?: true, skips: number, until: number }
const SNOOZE_MS = 6 * 60 * 60 * 1000;
const MAX_SKIPS = 3;

export type NameAskReason = 'reply' | 'react' | 'selam';
export type NameError = 'name_length' | 'name_letters' | 'name_blocked' | 'name_taken' | 'name_limit' | 'network';
type State = { named?: boolean; skips: number; until: number };
type Request = { activity: string | null; reason: NameAskReason; done: () => void };
type Listener = (r: Request | null) => void;

let checked: boolean | null = null; // bu oturumda sunucuda adı var mı baktık mı
let current: Request | null = null;
const listeners = new Set<Listener>();

async function readState(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') return { named: v.named === true, skips: Number(v.skips) || 0, until: Number(v.until) || 0 };
  } catch {}
  return { skips: 0, until: 0 };
}
async function writeState(s: State): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
}

export function onNameAsk(fn: Listener): () => void {
  listeners.add(fn);
  fn(current);
  return () => {
    listeners.delete(fn);
  };
}
function emit() {
  listeners.forEach((fn) => {
    try {
      fn(current);
    } catch {}
  });
}

async function needsName(): Promise<boolean> {
  const s = await readState();
  if (s.named) return false;
  if (s.skips >= MAX_SKIPS || Date.now() < s.until) return false;
  if (checked === null) {
    const p = await getMyFriendProfile();
    if (!p) return false; // bağlantı yoksa sorma, işi bekletme
    checked = !!p.name;
    if (checked) {
      await writeState({ ...s, named: true });
      return false;
    }
  }
  return !checked;
}

// Adı yoksa sayfayı açar ve kapanana kadar bekler; adı varsa hemen döner. Hiçbir zaman hata fırlatmaz.
export async function askNameIfNeeded(activity: string | null, reason: NameAskReason): Promise<void> {
  try {
    if (current || listeners.size === 0) return;
    if (!(await needsName())) return;
    await new Promise<void>((resolve) => {
      current = { activity, reason, done: resolve };
      track('name_ask_show', { reason, activity });
      emit();
    });
  } catch {}
}

export function closeNameAsk(saved: boolean): void {
  const r = current;
  current = null;
  emit();
  if (!r) return;
  if (saved) {
    checked = true;
    writeState({ named: true, skips: 0, until: 0 });
  } else {
    readState().then((s) => writeState({ ...s, skips: s.skips + 1, until: Date.now() + SNOOZE_MS }));
    track('name_ask_skip', { reason: r.reason });
  }
  setTimeout(r.done, 200); // sayfa kapanırken iş devam etsin
}

export async function nameSuggestions(activity: string | null): Promise<string[]> {
  try {
    if (!(await ensureSession())) return [];
    const { data, error } = await supabase.rpc('name_suggestions', { p_activity: activity });
    if (error || !Array.isArray(data)) return [];
    return (data as unknown[]).map(String).filter(Boolean).slice(0, 3);
  } catch {
    return [];
  }
}

export async function saveMyName(name: string, reason: NameAskReason, picked: boolean): Promise<{ ok: true } | { error: NameError }> {
  try {
    if (!(await ensureSession())) return { error: 'network' };
    const { data, error } = await supabase.rpc('set_my_name', { p_name: name.trim().replace(/\s+/g, ' ') });
    if (error || !data) return { error: 'network' };
    const d = data as any;
    if (d.ok === true) {
      track('name_ask_save', { reason, picked });
      return { ok: true };
    }
    const e = String(d.error ?? '');
    return { error: (['name_length', 'name_letters', 'name_blocked', 'name_taken', 'name_limit'].includes(e) ? e : 'network') as NameError };
  } catch {
    return { error: 'network' };
  }
}
