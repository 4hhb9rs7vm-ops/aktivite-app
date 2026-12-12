// 1.6.9i: İlk selama gerçek karşılık. Yeni gelen biri selam verince sunucu, aynı anı son 30 dk içinde seçmiş
// aktif kişilere istek bırakır. Bu kart onlara üstte çıkar: "Yeni biri selam verdi, karşılık ver".
// Açılışta, uygulamaya dönünce, canlı bildirim gelince ve uygulama açıkken 45 sn'de bir bakar.
// 164m: Selamdan arkadaşlığa. Selamı karşılanan yeni kişiye "Selamına selam var! Arkadaş olalım mı?" kartı çıkar.
// İki taraf da kabul edince (biri "Selam ver", diğeri "Arkadaş olalım") arkadaşlık kurulur; ad ancak o zaman görünür.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { activityName, loadLang, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { openTabFromNotification } from '@/lib/ask';

type Ask = { kind: 'ask' | 'back'; id: number; activity: string; late: boolean };
type Done = { text: string; friend?: string; profile?: boolean } | null;
const listeners = new Set<() => void>();
// Canlı bildirim (selam_ask / selam_back) gelince hemen bak
export function pokeSelamAsk(): void {
  listeners.forEach((f) => f());
}

export function SelamAskHost() {
  const insets = useSafeAreaInsets();
  const [lang, setLang] = useState<Lang>('tr');
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done>(null);
  const y = useRef(new Animated.Value(-260)).current;
  const shownId = useRef<string | null>(null);

  const check = useCallback(async () => {
    if (AppState.currentState !== 'active') return;
    try {
      if (!(await ensureSession())) return;
      let a: Ask | null = null;
      const { data } = await supabase.rpc('my_selam_ask');
      if (data && typeof data === 'object' && data.id) a = { kind: 'ask', id: Number(data.id), activity: String(data.activity ?? ''), late: data.late === true };
      if (!a) {
        // 164m: benim selamım karşılandı mı? (sunucuda yoksa sessizce geçer)
        try {
          const r = await supabase.rpc('my_selam_back');
          const b = r.data;
          if (b && typeof b === 'object' && b.id) a = { kind: 'back', id: Number(b.id), activity: String(b.activity ?? ''), late: false };
        } catch {}
      }
      if (a && shownId.current !== a.kind + a.id) {
        shownId.current = a.kind + a.id;
        loadLang()
          .then((l) => setLang((l ?? 'tr') as Lang))
          .catch(() => {});
        setDone(null);
        setAsk(a);
        track(a.kind === 'ask' ? 'selam_ask' : 'selam_back', { act: 'show', a: a.activity });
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
    Animated.timing(y, { toValue: ask ? 0 : -260, duration: 240, useNativeDriver: true }).start();
  }, [ask, y]);

  const tr = (lang as string) === 'tr';

  async function answer(yes: boolean) {
    if (!ask || busy) return;
    if (yes) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    if (ask.kind === 'ask') {
      let ok = false;
      try {
        const { data } = await supabase.rpc('selam_ask_answer', { p_id: ask.id, p_yes: yes });
        ok = !!data?.ok;
      } catch {}
      setBusy(false);
      track('selam_ask', { act: yes ? 'yes' : 'no', ok, a: ask.activity });
      if (yes && ok) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setDone({ text: tr ? '👋 Selamın gitti! O da kabul ederse arkadaş olacaksınız.' : '👋 Sent! If they accept, you will be friends.' });
        setTimeout(() => setAsk(null), 2200);
      } else setAsk(null);
      return;
    }
    // 'back': arkadaş olalım mı?
    let res: any = null;
    try {
      const { data } = await supabase.rpc('selam_back_answer', { p_id: ask.id, p_yes: yes });
      res = data;
    } catch {}
    setBusy(false);
    track('selam_back', { act: yes ? 'yes' : 'no', ok: !!res?.ok, error: res?.error ?? null, a: ask.activity });
    if (!yes) {
      setAsk(null);
      return;
    }
    if (res?.ok && res?.friend) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone({ text: tr ? `🎉 Artık arkadaşsınız: ${res.name ?? ''}` : `🎉 You're now friends: ${res.name ?? ''}`, friend: String(res.friend) });
      return;
    }
    if (res?.error === 'profile') {
      setDone({ text: tr ? 'Arkadaş eklemek için önce profilini tamamla.' : 'Complete your profile to add friends.', profile: true });
      return;
    }
    setDone({ text: tr ? 'Şu an arkadaş eklenemedi.' : "Couldn't add a friend right now." });
    setTimeout(() => setAsk(null), 2200);
  }

  if (!ask) return null;
  const name = activityName(ask.activity, lang);
  const close = () => setAsk(null);
  return (
    <Animated.View style={[s.card, { top: insets.top + 8, transform: [{ translateY: y }] }]}>
      {done ? (
        <>
          <View style={s.row}>
            <Text style={s.title}>{done.text}</Text>
            {done.friend || done.profile ? (
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
                <Ionicons name="close" size={20} color="#ffffff" />
              </Pressable>
            ) : null}
          </View>
          {done.friend ? (
            <>
              <Text style={s.sub}>{tr ? `İkiniz de "${name}" diyordunuz. Hadi ilk soruyu sor!` : `You both picked "${name}". Ask the first question!`}</Text>
              <Pressable
                onPress={() => {
                  track('selam_back', { act: 'open_chat' });
                  openChatFromNotification(done.friend!, null);
                  openTabFromNotification('inbox');
                  close();
                }}
                style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={s.btnText}>{tr ? '🙋 Tanışma sorusu sor' : '🙋 Ask a question'}</Text>
              </Pressable>
            </>
          ) : null}
          {done.profile ? (
            <Pressable
              onPress={() => {
                track('selam_back', { act: 'profile' });
                openTabFromNotification('me');
                close();
              }}
              style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={s.btnText}>{tr ? 'Profilimi tamamla' : 'Complete profile'}</Text>
            </Pressable>
          ) : null}
        </>
      ) : ask.kind === 'back' ? (
        <>
          <View style={s.row}>
            <Text style={s.title}>{tr ? '👋 Selamına selam var!' : '👋 Someone said hi back!'}</Text>
            <Pressable onPress={() => answer(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
              <Ionicons name="close" size={20} color="#ffffff" />
            </Pressable>
          </View>
          <Text style={s.sub}>
            {tr ? `Seninle aynı anda "${name}" diyen biri selamını karşıladı. Arkadaş olalım mı?` : `Someone who picked "${name}" like you said hi back. Be friends?`}
          </Text>
          <Pressable onPress={() => answer(true)} disabled={busy} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#0F2A52" /> : <Text style={s.btnText}>{tr ? '🤝 Arkadaş olalım' : '🤝 Be friends'}</Text>}
          </Pressable>
          <Pressable onPress={() => answer(false)} disabled={busy} style={({ pressed }) => [s.btn2, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <Text style={s.btn2Text}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <View style={s.row}>
            <Text style={s.title}>
              {ask.late ? (tr ? '👋 Yeni biri selam bırakmış' : '👋 Someone new left a hi') : tr ? '👋 Yeni biri selam verdi' : '👋 Someone new said hi'}
            </Text>
            <Pressable onPress={() => answer(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
              <Ionicons name="close" size={20} color="#ffffff" />
            </Pressable>
          </View>
          <Text style={s.sub}>
            {tr
              ? ask.late
                ? `Biraz önce "${name}" diyen biri, uygulamaya yeni katıldı. Selamına karşılık bekliyor.`
                : `Seninle aynı anda "${name}" diyor, uygulamaya yeni katıldı. Bir selam ona iyi gelir.`
              : `They picked "${name}" like you, and just joined. A hi goes a long way.`}
          </Text>
          <Pressable onPress={() => answer(true)} disabled={busy} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#0F2A52" /> : <Text style={s.btnText}>{tr ? '👋 Selam ver' : '👋 Say hi'}</Text>}
          </Pressable>
          <Text style={s.note}>{tr ? 'Selamına karşılık verirse arkadaş olursunuz' : "If they say hi back, you'll be friends"}</Text>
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
  btn2: { borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginTop: 6 },
  btn2Text: { fontFamily: 'DMSans_700Bold', fontSize: 13.5, color: '#C9D3EE' },
  note: { fontFamily: 'DMSans_500Medium', fontSize: 11.5, color: '#AFC0DA', textAlign: 'center', marginTop: 6 },
});
