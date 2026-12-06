// 1.6.2: İlk açılışta güncel kodla başla.
// Mağazadan yeni indiren kişi ilk açılışta mağaza paketinin içindeki kodu çalıştırıyordu; EAS ile gönderilen
// güncellemeler ancak ikinci açılışta devreye giriyordu. Bu yüzden ilk oturum için yaptığımız her şey
// (izin ekranı, ilk gün akışı) yeni gelenlere ulaşmıyordu.
// Çözüm: yalnızca ilk açılışta, açılış ekranı açıkken en fazla ~5 saniye yeni güncelleme var mı diye bakılır;
// varsa indirilir ve uygulama yeni kodla yeniden başlar. Sonraki açılışlarda hiç beklenmez.
// İşaret, denemeden ÖNCE yazılır: bir şey ters giderse uygulama bir daha beklemez (döngüye girmez).
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Updates from 'expo-updates';

const KEY = 'boot_update_v1';
const BUDGET_MS = 5000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => resolve(null), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(null);
      }
    );
  });
}

// true dönerse uygulama yeniden başlıyor demektir (ekranı açma)
export async function bootUpdate(): Promise<boolean> {
  try {
    if (Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return false;
    const done = await AsyncStorage.getItem(KEY).catch(() => '1');
    if (done) return false;
    await AsyncStorage.setItem(KEY, '1').catch(() => {});

    const started = Date.now();
    const check = await withTimeout(Updates.checkForUpdateAsync(), BUDGET_MS);
    if (!check || !check.isAvailable) return false;
    const left = BUDGET_MS - (Date.now() - started);
    if (left < 800) return false;
    const fetched = await withTimeout(Updates.fetchUpdateAsync(), left);
    if (!fetched || !fetched.isNew) return false;
    await Updates.reloadAsync();
    return true;
  } catch {
    return false;
  }
}

// 1.6.6z: Arka planda açık kalan uygulama günlerce eski kodda kalıyordu (güncelleme ancak uygulama tamamen
// kapatılıp açılınca devreye giriyordu). Uygulama 30 dk'dan uzun arka planda kalıp öne gelince yeni güncelleme
// var mı bakılır; varsa indirilir ve yeni kodla yeniden başlar (kişi henüz bir şeye başlamadan, ~1 sn).
const RESUME_AFTER_MS = 30 * 60 * 1000;
let resumeStarted = false;
export function startResumeUpdates(onReload?: () => void): void {
  if (resumeStarted || Platform.OS === 'web' || __DEV__ || !Updates.isEnabled) return;
  resumeStarted = true;
  let bgAt = 0;
  let busy = false;
  AppState.addEventListener('change', (s) => {
    if (s === 'background') {
      if (!bgAt) bgAt = Date.now();
      return;
    }
    if (s !== 'active') return;
    const away = bgAt ? Date.now() - bgAt : 0;
    bgAt = 0;
    if (away < RESUME_AFTER_MS || busy) return;
    busy = true;
    (async () => {
      const check = await withTimeout(Updates.checkForUpdateAsync(), 4000);
      if (!check || !check.isAvailable) return;
      const fetched = await withTimeout(Updates.fetchUpdateAsync(), 8000);
      if (!fetched || !fetched.isNew) return;
      try {
        onReload?.();
      } catch {}
      await Updates.reloadAsync();
    })()
      .catch(() => {})
      .finally(() => {
        busy = false;
      });
  });
}
