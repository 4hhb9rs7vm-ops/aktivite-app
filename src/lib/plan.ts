// 1.6.1: Plan anı. Gündüz "Bu akşam ne yapıyorsun?", akşam "Planın: … şu an bunu mu yapıyorsun?",
// ertesi gün Mesaj kutusunda "Planın" (yaptın mı). Kimlik yok, kişi sayısı yok; yalnızca yüzde.
// Plan seçenekleri sunucudan (cat_plans) gelir; değiştirmek için build gerekmez.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getCatalog, type CatPlan } from '@/lib/catalog';
import { istanbulToday } from '@/lib/dailyQuestion';
import { ensureSession, supabase } from '@/lib/supabase';

const DISMISS_KEY = 'plan_dismiss_v1'; // kapatıldığı gün (YYYY-MM-DD)

export type PlanStatus = { plan: string | null; pct: number | null };

export function getPlans(): CatPlan[] {
  return getCatalog()?.plans ?? [];
}

export function planByKey(key: string): CatPlan | null {
  return getPlans().find((p) => p.key === key) ?? null;
}

// İstanbul saati (telefonun saat diliminden bağımsız)
export function istanbulHour(): number {
  return new Date(Date.now() + 3 * 3600 * 1000).getUTCHours();
}

export async function getPlanStatus(): Promise<PlanStatus | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_plan_status');
    if (error || !data) return null;
    const d = data as any;
    return { plan: typeof d.plan === 'string' ? d.plan : null, pct: d.pct === null || d.pct === undefined ? null : Number(d.pct) };
  } catch {
    return null;
  }
}

export async function setPlan(key: string): Promise<PlanStatus | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('set_plan', { p_key: key });
    if (error || !data || (data as any).error) return null;
    const d = data as any;
    return { plan: typeof d.plan === 'string' ? d.plan : key, pct: d.pct === null || d.pct === undefined ? null : Number(d.pct) };
  } catch {
    return null;
  }
}

export async function planDismissedToday(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(DISMISS_KEY)) === istanbulToday();
  } catch {
    return false;
  }
}

export async function dismissPlanToday(): Promise<void> {
  await AsyncStorage.setItem(DISMISS_KEY, istanbulToday()).catch(() => {});
}
