// 1.6.6k: Bildirim izni A/B denemesi (1.6.6t: B herkese). Yalnızca yeni gelenler (hesabı 6 saatten yeni) ikiye ayrılır; eskiler 'X'.
// A: bugünkü akış. B: ilk an seçilince küçük izin kartı + Günün Sorusu kartında kişiye özel metin ve önizleme.
// Grup telefonda bir kez seçilir ve saklanır; seçildiği an 'notif_ab' olayıyla kaydedilir (karşılaştırma için).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

export type NotifAb = 'A' | 'B' | 'X';
const KEY = 'notif_ab_v1';
const NEW_MS = 6 * 60 * 60 * 1000;
let cached: Promise<NotifAb> | null = null;

export function getNotifAb(): Promise<NotifAb> {
  if (cached) return cached;
  cached = (async (): Promise<NotifAb> => {
    try {
      const v = await AsyncStorage.getItem(KEY);
      if (v === 'A' || v === 'B' || v === 'X') return v;
      const { data } = await supabase.auth.getSession();
      const created = Date.parse(data.session?.user?.created_at ?? '');
      if (!created) {
        cached = null; // oturum henüz yok: bir dahaki sefere tekrar bak
        return 'X';
      }
      // 1.6.6t: test bitti, B kazandı (izin %59'a %35, 3 Aralık). Yeni gelenlerin hepsi B; testte A'ya düşenler A'da kalır.
      const g: NotifAb = Date.now() - created < NEW_MS ? 'B' : 'X';
      await AsyncStorage.setItem(KEY, g);
      if (g !== 'X') track('notif_ab', { g, phase: 'all' });
      return g;
    } catch {
      cached = null;
      return 'X';
    }
  })();
  return cached;
}
