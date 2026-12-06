// 1.6.9k: 21:00'i beklerken "Sence arkadaşın ne dedi?" tahmini. Sonuç ekranında (DqFriends) tuttu mu görünür.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { optionLabel, type DailyQuestion } from '@/lib/dailyQuestion';
import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';

export function DqGuess({ question, lang }: { question: DailyQuestion; lang: Lang }) {
  const tr = (lang as string) !== 'en';
  const [t, setT] = useState<{ id: string; name: string; guess: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('dq_guess_target', { p_question: question.id });
        if (!alive || !data || !data.id) return;
        setT({ id: String(data.id), name: String(data.name ?? ''), guess: typeof data.guess === 'string' ? data.guess : null });
        track('dq_guess', { act: 'show', done: typeof data.guess === 'string' });
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [question.id]);
  if (!t) return null;

  async function guess(key: string) {
    if (!t || busy || t.guess) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    let ok = false;
    try {
      const { data } = await supabase.rpc('dq_guess', { p_question: question.id, p_friend: t.id, p_option: key });
      ok = !!data?.ok;
    } catch {}
    setBusy(false);
    track('dq_guess', { act: 'guess', ok });
    if (ok) setT({ ...t, guess: key });
  }

  const picked = t.guess ? question.options.find((o) => o.key === t.guess) : null;
  return (
    <View style={s.box}>
      <Text style={s.title}>{tr ? `🔮 Sence ${t.name} ne dedi?` : `🔮 What do you think ${t.name} said?`}</Text>
      {picked ? (
        <Text style={s.done}>
          {tr ? `Tahminin: “${optionLabel(picked, lang)}”. 21:00'de tuttu mu göreceksin.` : `Your guess: “${optionLabel(picked, lang)}”. See at 9 PM if you were right.`}
        </Text>
      ) : busy ? (
        <ActivityIndicator color="#0F2A52" style={{ marginTop: 8 }} />
      ) : (
        <View style={s.wrap}>
          {question.options.map((o) => (
            <Pressable key={o.key} onPress={() => guess(o.key)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.chipText} numberOfLines={1}>
                {optionLabel(o, lang)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: '#ffffff', borderRadius: 16, padding: 12, marginTop: 12 },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, color: '#0F2A52' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: '#E5E7EB', paddingVertical: 7, paddingHorizontal: 12, maxWidth: '100%' },
  chipText: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#0F2A52' },
  done: { fontFamily: 'DMSans_500Medium', fontSize: 13, lineHeight: 18, color: '#4B5563', marginTop: 6 },
});
