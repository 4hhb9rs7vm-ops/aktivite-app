// 1.6.9k: Pasif anlarda saatlik mini anket. Sonuç canlı: oy verince o saatteki dağılım hemen görünür.
// Soru her saat değişir (sunucu seçer), bu yüzden gün içinde tekrar bakmak için bir sebep olur.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';

type Poll = { id: number; slot: string; q: string; a: string; b: string; na: number; nb: number; mine: number | null };

export function MomentPoll({ activityId, lang, style, dark }: { activityId: string; lang: Lang; style?: StyleProp<ViewStyle>; dark?: boolean }) {
  const tr = (lang as string) === 'tr';
  const [p, setP] = useState<Poll | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('moment_poll', { p_act: activityId });
        if (!alive || !data || !data.id) return;
        setP({
          id: Number(data.id),
          slot: String(data.slot),
          q: tr ? data.q_tr : data.q_en,
          a: tr ? data.a_tr : data.a_en,
          b: tr ? data.b_tr : data.b_en,
          na: Number(data.a) || 0,
          nb: Number(data.b) || 0,
          mine: data.mine === 0 || data.mine === 1 ? data.mine : null,
        });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [activityId, tr]);
  if (!p) return null;

  async function vote(c: 0 | 1) {
    if (!p || busy || p.mine !== null) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    let ok = false;
    try {
      const { data } = await supabase.rpc('moment_poll_vote', { p_id: p.id, p_slot: p.slot, p_choice: c });
      ok = !!data?.ok;
    } catch {}
    setBusy(false);
    track('moment_poll', { a: activityId, poll: p.id, c, ok });
    if (ok) setP({ ...p, mine: c, na: p.na + (c === 0 ? 1 : 0), nb: p.nb + (c === 1 ? 1 : 0) });
  }

  const tot = p.na + p.nb;
  const pa = tot ? Math.round((p.na / tot) * 100) : 0;
  const voted = p.mine !== null;
  const fg = dark ? '#ffffff' : '#0F2A52';
  return (
    <View style={[s.box, dark ? s.boxDark : s.boxLight, style]}>
      <Text style={[s.q, { color: fg }]}>{p.q}</Text>
      {busy ? <ActivityIndicator color={fg} style={{ marginTop: 8 }} /> : null}
      <View style={s.row}>
        {([0, 1] as const).map((c) => {
          const label = c === 0 ? p.a : p.b;
          const pct = c === 0 ? pa : 100 - pa;
          const mine = p.mine === c;
          return (
            <Pressable
              key={c}
              onPress={() => vote(c)}
              disabled={voted || busy}
              style={[s.opt, dark ? s.optDark : s.optLight, mine && s.optMine]}
              accessibilityRole="button"
            >
              {voted ? <View style={[s.fill, { width: `${pct}%` }, dark ? s.fillDark : s.fillLight]} /> : null}
              <Text style={[s.optText, { color: fg }]} numberOfLines={1}>
                {label}
                {voted ? `  %${pct}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[s.foot, { color: dark ? 'rgba(255,255,255,0.75)' : '#6B7280' }]}>
        {voted
          ? tr
            ? `Bu saat ${tot} kişi oy verdi. Soru her saat değişiyor.`
            : `${tot} votes this hour. A new question every hour.`
          : tr
            ? 'Aynı anı seçenlere bu saatin sorusu'
            : "This hour's question for people in the same moment"}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: 16, padding: 12 },
  boxLight: { backgroundColor: '#ffffff' },
  boxDark: { backgroundColor: 'rgba(255,255,255,0.14)' },
  q: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, lineHeight: 19 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10 },
  opt: { flex: 1, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 10, overflow: 'hidden', justifyContent: 'center' },
  optLight: { backgroundColor: '#EEF2FF' },
  optDark: { backgroundColor: 'rgba(255,255,255,0.16)' },
  optMine: { borderWidth: 2, borderColor: '#FDE68A' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  fillLight: { backgroundColor: '#C7D2FE' },
  fillDark: { backgroundColor: 'rgba(255,255,255,0.22)' },
  optText: { fontFamily: 'DMSans_700Bold', fontSize: 13.5 },
  foot: { fontFamily: 'DMSans_500Medium', fontSize: 11.5, marginTop: 8 },
});
