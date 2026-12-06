// 1.6.9l: "Birlikte katıl" linki (aktiviteapp://an/<id>) ile açılınca seçilecek an.
// Rota ekranı (app/an/[id].tsx) buraya yazar, ana ekran hazır olunca bir kez okur.
let pending: string | null = null;
const listeners = new Set<(id: string) => void>();

export function setPendingPick(id: string): void {
  const clean = (id || '').toLowerCase().replace(/[^a-z_]/g, '').slice(0, 24);
  if (!clean) return;
  if (listeners.size) listeners.forEach((f) => f(clean));
  else pending = clean;
}

export function onPendingPick(cb: (id: string) => void): () => void {
  listeners.add(cb);
  if (pending) {
    const p = pending;
    pending = null;
    cb(p);
  }
  return () => {
    listeners.delete(cb);
  };
}

// Paylaşılan linke anı ekle: …/indir/?a=coffee  ya da  …/d/?c=K472&a=coffee
export function withMoment(url: string, activityId: string | null | undefined, name?: string): string {
  if (!activityId) return url;
  const sep = url.includes('?') ? '&' : '?';
  const n = name ? `&an=${encodeURIComponent(name.slice(0, 30))}` : '';
  return `${url}${sep}a=${encodeURIComponent(activityId)}${n}`;
}
