// 1.6.6p: İlk gün sadeleştirme ve "ara ara" sorma kuralı.
//
// İlk gün (uygulamanın bu telefonda kurulduğu gün, firstRun): yalnızca Günün Sorusu (2), sonucu + bildirim A/B ekranı (3-4),
// aynı anı yaşayanla arkadaşlık (10, yoksa 12) ve ondan sonra oyun teklifi (7) çıkar.
// Öğrenci sorusu, paylaş ipucu, "Kaçırdın" kartı, avatar daveti, bağlantı kartı, hoş geldin kutlaması ilk gün çıkmaz.
// Kişinin kendi hareketiyle açılan izin soruları (mesaj, tepki, soru, teklif, oyun) etkilenmez.
//
// 2. günden sonra: bu "ara ara" kartlarından bir açılışta (uygulama 30 dk'dan uzun arka planda kalınca yeni açılış)
// en fazla bir tanesi çıkar. Aynı kart aynı açılışta tekrar çıkabilir (kart kendi kuralına bakar).
import { AppState } from 'react-native';

import { isFirstDay } from '@/lib/firstRun';

export { isFirstDay };

const NEW_OPEN_MS = 30 * 60 * 1000;

// ---------------------------------------------------------------- ara ara: açılış başına bir kart
let slot: string | null = null;
let bgAt = 0;
AppState.addEventListener('change', (s) => {
  if (s === 'background' || s === 'inactive') {
    if (!bgAt) bgAt = Date.now();
    return;
  }
  if (s === 'active') {
    if (bgAt && Date.now() - bgAt > NEW_OPEN_MS) slot = null;
    bgAt = 0;
  }
});

// Kart çıkmadan hemen önce çağrılır. true: göster (bu açılışın kartı artık bu). false: gösterme.
export async function claimPromptSlot(key: string): Promise<boolean> {
  if (await isFirstDay()) return false;
  if (slot && slot !== key) return false;
  slot = key;
  return true;
}

// ---------------------------------------------------------------- ilk gün: arkadaşlık kartı önce, oyun teklifi sonra
// 'open' = OpenInviteCard (biri bu anda selam bırakmış), 'first' = FirstFriendCard (aynı anı seçen adaylar)
const asks = new Set<string>();
let openSeen = false; // bu sonuç ekranında açık davet çıktı mı (çıktıysa ilk gün 12 gizlenir)
const listeners = new Set<() => void>();
function emit() {
  listeners.forEach((f) => {
    try {
      f();
    } catch {}
  });
}

export function setFriendAsk(name: 'open' | 'first', on: boolean): void {
  const had = asks.has(name);
  if (on) asks.add(name);
  else asks.delete(name);
  if (name === 'open' && on) openSeen = true;
  if (had !== on || (name === 'open' && on)) emit();
}

// Yeni an seçilince sıfırlanır (OpenInviteCard yeniden yüklenirken)
export function resetOpenSeen(): void {
  openSeen = false;
  emit();
}

export function openInviteSeen(): boolean {
  return openSeen;
}

export function friendAskActive(): boolean {
  return asks.size > 0;
}

export function onFriendAskChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

// Arkadaşlık kartı cevaplanınca/kapanınca (ya da en geç maxMs sonra) bir kez çağırır
export function whenFriendAskDone(cb: () => void, maxMs = 40000): () => void {
  let done = false;
  const fire = () => {
    if (done) return;
    done = true;
    listeners.delete(check);
    clearTimeout(t);
    cb();
  };
  const check = () => {
    if (!friendAskActive()) fire();
  };
  const t = setTimeout(fire, maxMs);
  if (!friendAskActive()) {
    // kartlar henüz yüklenmemiş olabilir: kısa bekleyip yine bak
    setTimeout(check, 2500);
  }
  listeners.add(check);
  return () => {
    done = true;
    listeners.delete(check);
    clearTimeout(t);
  };
}
