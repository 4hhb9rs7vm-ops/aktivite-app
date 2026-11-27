// 1.6.2: İlk açılışta güncel kodla başla.
// Mağazadan yeni indiren kişi ilk açılışta mağaza paketinin içindeki kodu çalıştırıyordu; EAS ile gönderilen
// güncellemeler ancak ikinci açılışta devreye giriyordu. Bu yüzden ilk oturum için yaptığımız her şey
// (izin ekranı, ilk gün akışı) yeni gelenlere ulaşmıyordu.
// Çözüm: yalnızca ilk açılışta, açılış ekranı açıkken en fazla ~5 saniye yeni güncelleme var mı diye bakılır;
// varsa indirilir ve uygulama yeni kodla yeniden başlar. Sonraki açılışlarda hiç beklenmez.
// İşaret, denemeden ÖNCE yazılır: bir şey ters giderse uygulama bir daha beklemez (döngüye girmez).
import { Platform } from 'react-native';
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
