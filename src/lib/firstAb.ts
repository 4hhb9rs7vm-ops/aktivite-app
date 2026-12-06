// 1.6.9c: "Önce an seç" A/B denemesi. Yalnızca yeni gelenler (hesabı 6 saatten yeni) rastgele ikiye ayrılır; eskiler 'X'.
// A: bugünkü akış (Hoş geldin kartı → Günün Sorusu → an).
// B: açılışta doğrudan an seçimi. Günün Sorusu ilk an seçildikten sonra (ana ekrana dönünce ya da sonraki açılışta),
//    Hoş geldin (öğrenci / çalışan) kartı 2. an seçiminden sonra, ad sorusu ilk selamdan sonra gelir.
// Grup telefonda bir kez seçilir ve saklanır; seçildiği an 'first_ab' olayıyla kaydedilir (karşılaştırma için).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

export type FirstAb = 'A' | 'B' | 'X';
const KEY = 'first_ab_v1';
const NEW_MS = 6 * 60 * 60 * 1000;
let cached: Promise<FirstAb> | null = null;
let sync: FirstAb | null = null;

export function getFirstAb(): Promise<FirstAb> {
  if (cached) return cached;
  cached = (async (): Promise<FirstAb> => {
    try {
      const v = await AsyncStorage.getItem(KEY);
      if (v === 'A' || v === 'B' || v === 'X') {
        sync = v;
        return v;
      }
      await ensureSession().catch(() => false); // ilk açılışta oturum henüz kurulmamış olabilir
      const { data } = await supabase.auth.getSession();
      const created = Date.parse(data.session?.user?.created_at ?? '');
      if (!created) {
        cached = null; // oturum henüz yok: bir dahaki sefere tekrar bak
        return 'X';
      }
      const g: FirstAb = Date.now() - created < NEW_MS ? (Math.random() < 0.5 ? 'A' : 'B') : 'X';
      await AsyncStorage.setItem(KEY, g);
      sync = g;
      if (g !== 'X') track('first_ab', { g });
      return g;
    } catch {
      cached = null;
      return 'X';
    }
  })();
  return cached;
}

// Bilinen grup (henüz okunmadıysa null)
export function firstAbNow(): FirstAb | null {
  return sync;
}

// B grubunda: an seçilince / ana ekrana dönülünce Günün Sorusu kapısına "şimdi bak" denir
type Listener = () => void;
const listeners = new Set<Listener>();
export function onGateCheck(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function requestGateCheck(): void {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}
