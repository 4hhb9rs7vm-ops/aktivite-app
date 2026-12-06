// 1.6.9i: İlk selama gerçek karşılık. Yeni gelen biri selam verince sunucu, aynı anı son 30 dk içinde seçmiş
// en fazla 3 aktif kişiye istek bırakır. Bu kart onlara üstte çıkar: "Yeni biri selam verdi, karşılık ver".
// Açılışta, uygulamaya dönünce, canlı bildirim gelince ve uygulama açıkken 45 sn'de bir bakar.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { activityName, loadLang, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';

type Ask = { id: number; activity: string };
const listeners = new Set<() => void>();
// Canlı bildirim (selam_ask) gelince hemen bak
export function pokeSelamAsk(): void {
  listeners.forEach((f) => f());
}

export function SelamAskHost() {
  const insets = useSafeAreaInsets();
  const [lang, setLang] = useState<Lang>('tr');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const y = useRef(new Animated.Value(-240)).current;
  const shownId = useRef<number | null>(null);

  const check = useCallback(async () => {
    if (AppState.currentState !== 'active') return;
    try {
      if (!(await ensureSession())) return;
      const { data } = await supabase.rpc('my_selam_ask');
      const a: Ask | null = data && typeof data === 'object' && data.id ? { id: Number(data.id), activity: String(data.activity ?? '') } : null;
      if (a && shownId.current !== a.id) {
        shownId.current = a.id;
        loadLang()
          .then((l) => setLang((l ?? 'tr') as Lang))
          .catch(() => {});
        setDone(false);
        setAsk(a);
        track('selam_ask', { act: 'show', a: a.activity });
      }
    } catch {}
  }, []);

  useEffect(() => {
    const t0 = setTimeout(check, 3000);
    const t = setInterval(check, 45000);
    const sub = AppState.addEventListener('change', (s2) => {
      if (s2 === 'active') check();
    });
    listeners.add(check);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
      sub.remove();
      listeners.delete(check);
    };
  }, [check]);

  useEffect(() => {
    Animated.timing(y, { toValue: ask ? 0 : -240, duration: 240, useNativeDriver: true }).start();
  }, [ask, y]);

  async function answer(yes: boolean) {
    if (!ask || busy) return;
    if (yes) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    let ok = false;
    try {
      const { data } = await supabase.rpc('selam_ask_answer', { p_id: ask.id, p_yes: yes });
      ok = !!data?.ok;
    } catch {}
    setBusy(false);
    track('selam_ask', { act: yes ? 'yes' : 'no', ok, a: ask.activity });
    if (yes && ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone(true);
      setTimeout(() => setAsk(null), 1800);
    } else setAsk(null);
  }

  if (!ask) return null;
  const tr = (lang as string) === 'tr';
  const name = activityName(ask.activity, lang);
  return (
    <Animated.View style={[s.card, { top: insets.top + 8, transform: [{ translateY: y }] }]}>
      {done ? (
        <Text style={s.title}>{tr ? '👋 Selamın gitti! İlk gününü güzelleştirdin.' : '👋 Sent! You made their first day.'}</Text>
      ) : (
        <>
          <View style={s.row}>
            <Text style={s.title}>{tr ? '👋 Yeni biri selam verdi' : '👋 Someone new said hi'}</Text>
            <Pressable onPress={() => answer(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
              <Ionicons name="close" size={20} color="#ffffff" />
            </Pressable>
          </View>
          <Text style={s.sub}>
            {tr
              ? `Seninle aynı anda "${name}" diyor, uygulamaya yeni katıldı. Bir selam ona iyi gelir.`
              : `They picked "${name}" like you, and just joined. A hi goes a long way.`}
          </Text>
          <Pressable onPress={() => answer(true)} disabled={busy} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#0F2A52" /> : <Text style={s.btnText}>{tr ? '👋 Selam ver' : '👋 Say hi'}</Text>}
          </Pressable>
        </>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 60,
    elevation: 14,
    borderRadius: 20,
    padding: 14,
    backgroundColor: '#0F2A52',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontFamily: 'DMSans_700Bold', fontSize: 15.5, lineHeight: 20, color: '#ffffff' },
  sub: { fontFamily: 'DMSans_500Medium', fontSize: 13, lineHeight: 18, color: '#C9D3EE', marginTop: 4 },
  btn: { backgroundColor: '#FDE68A', borderRadius: 12, paddingVertical: 11, alignItems: 'center', marginTop: 10 },
  btnText: { fontFamily: 'DMSans_700Bold', fontSize: 14.5, color: '#0F2A52' },
});
