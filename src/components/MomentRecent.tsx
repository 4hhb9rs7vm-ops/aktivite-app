// 1.6.9i: Sonuç ekranında canlı hareket: "Son 15 dakikada 8 kişi daha 'Uzanıyorum' dedi".
// Son 15 dakikada 2'den az kişi varsa bugünkü toplam gösterilir (kendi zaman etiketiyle). Hiç yoksa çizilmez.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { activityName, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';

export function MomentRecent({ activityId, lang, style }: { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [d, setD] = useState<{ m15: number; today: number } | null>(null);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('moment_recent', { p_act: activityId });
        if (!alive || !data) return;
        const v = { m15: Number(data.m15) || 0, today: Number(data.today) || 0 };
        setD(v);
        track('moment_recent', { a: activityId, m15: v.m15, today: v.today });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [activityId]);
  if (!d) return null;
  const name = activityName(activityId, lang);
  let text: string | null = null;
  let live = false;
  if (d.m15 >= 2) {
    live = true;
    text = tr ? `Son 15 dakikada ${d.m15} kişi daha "${name}" dedi` : `${d.m15} more people picked "${name}" in the last 15 minutes`;
  } else if (d.today >= 2) {
    text = tr ? `Bugün ${d.today} kişi "${name}" dedi` : `${d.today} people picked "${name}" today`;
  }
  if (!text) return null;
  return (
    <View style={[s.row, style]}>
      <View style={[s.dot, !live && s.dotOff]} />
      <Text style={s.text} numberOfLines={2}>
        {text}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', backgroundColor: '#ffffff', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  dotOff: { backgroundColor: '#A5B4FC' },
  text: { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#0F2A52', flexShrink: 1 },
});
