// 1.6.6k: Bildirim izni A/B, B grubu: an seçilince oran kartının altında küçük izin kartı.
// Kişi henüz uygulamadayken (ilk 1-2 dakika) sorulur. Kurallar NotifNudge'da (izin varsa, yakın zamanda
// "Şimdi değil" dendiyse çıkmaz). Ölçüm: notif_ask_shown / notif_ask_answer, source 'pick'.
import { useEffect, useState } from 'react';

import type { Lang } from '@/lib/i18n';
import { NotifNudge } from '@/components/NotifNudge';
import { getNotifAb, type NotifAb } from '@/lib/notifAb';

function istanbulDay(): string {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export function NotifPickCard({ lang, style }: { lang: Lang; style?: object }) {
  const tr = (lang as string) === 'tr';
  const [g, setG] = useState<NotifAb | null>(null);
  useEffect(() => {
    let alive = true;
    getNotifAb()
      .then((v) => alive && setG(v))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (g !== 'B') return null;
  return (
    <NotifNudge
      id={`pick:${istanbulDay()}`}
      source="pick"
      title={tr ? '🔔 Biri sana tepki gönderince haber verelim mi?' : '🔔 Want a heads-up when someone reacts to you?'}
      preview={tr ? 'Seninle aynı anı seçen biri sana "Kolay gelsin 💪" dedi' : 'Someone in the same moment said "You got this 💪"'}
      okText={tr ? '✓ Tamam, sana bir şey gelince haber vereceğiz.' : "✓ Done, we'll let you know when something comes."}
      lang={lang}
      style={style}
    />
  );
}
