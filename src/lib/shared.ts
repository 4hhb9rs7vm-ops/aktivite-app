// 1.6.6z: Aynı isteği birleştirme. Açılışta ve sekme geçişlerinde birkaç bileşen aynı anda aynı listeyi
// (sohbetler, gelen teklifler, OK/NOK) istiyordu; sunucuya 3-4 kez aynı istek gidiyordu.
// Aynı anahtarla gelen istekler tek isteğe bağlanır, sonuç birkaç saniye paylaşılır.
// Kendi hareketinden sonra (mesaj, cevap, kabul) dropShared ile hemen tazelenir.
type Entry = { at: number; p: Promise<unknown> };
const cache = new Map<string, Entry>();

export function shared<T>(key: string, fn: () => Promise<T>, ttlMs = 5000): Promise<T> {
  const now = Date.now();
  const e = cache.get(key);
  if (e && now - e.at < ttlMs) return e.p as Promise<T>;
  const p = fn().catch((err) => {
    // hata paylaşılmaz: bir sonraki çağrı yeniden dener
    if (cache.get(key)?.p === p) cache.delete(key);
    throw err;
  });
  cache.set(key, { at: now, p });
  return p;
}

export function dropShared(...keys: string[]): void {
  if (!keys.length) cache.clear();
  for (const k of keys) cache.delete(k);
}
