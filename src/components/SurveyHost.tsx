// 164n: Serbest sohbet anketi. 7+ gün önce üye olmuş ve (ekip dışında) en az 1 arkadaşı olanlara
// açılışta bir kez sorulur. Uygunluğu sunucu söyler (my_survey), cevap bir kez kaydedilir (answer_survey).
// Başka bir pencere açıksa sırasını bekler. "Sonra" denirse aynı gün tekrar çıkmaz, ertesi gün yine sorulur.
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import { loadLang, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { ensureSession, supabase } from '@/lib/supabase';
import { celebratedThisSession, isOverlayBusy, setOverlayBusy, whenOverlayFree } from '@/lib/overlay';

const SURVEY = 'free_chat_v1';
const LATER_KEY = 'survey_free_chat_later_v1'; // "Sonra" dendiği gün
const DONE_KEY = 'survey_free_chat_done_v1';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const INK = '#16161A';
const MUTED = '#6B6F7B';
const ACCENT = '#3F3BC9';
const ACCENT_BG = '#EEEDFB';

type Answer = 'yes' | 'yes_flex' | 'no' | 'any';
const OPTIONS: { key: Answer; tr: string; en: string }[] = [
  { key: 'yes', tr: 'Evet, bu kurallarla isterim', en: 'Yes, with these rules' },
  { key: 'yes_flex', tr: 'Evet ama kurallar daha esnek olsun', en: 'Yes, but with looser rules' },
  { key: 'no', tr: 'Serbest yazışma olmasın, bu hali güzel', en: 'No free chat, I like it as it is' },
  { key: 'any', tr: 'Fark etmez', en: "I don't mind" },
];

function todayIst(): string {
  return new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

export function SurveyHost() {
  const [lang, setLang] = useState<Lang>('tr');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<Answer | null>(null);
  const [thanks, setThanks] = useState(false);
  const T = (lang as string) !== 'en';

  useEffect(() => {
    setOverlayBusy('survey', open);
    return () => setOverlayBusy('survey', false);
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    let cancelWait = () => {};
    let settle: ReturnType<typeof setTimeout> | null = null;

    async function check() {
      if (cancelled || open || AppState.currentState !== 'active') return;
      try {
        if (await AsyncStorage.getItem(DONE_KEY)) return;
        if ((await AsyncStorage.getItem(LATER_KEY)) === todayIst()) return;
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('my_survey', { p_survey: SURVEY });
        if (!data || typeof data !== 'object') return;
        if (data.answered) {
          AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
          return;
        }
        if (!data.show || cancelled) return;
        const l = await loadLang().catch(() => null);
        if (l) setLang(l as Lang);
        cancelWait();
        cancelWait = whenOverlayFree(() => {
          settle = setTimeout(() => {
            if (cancelled || isOverlayBusy('survey') || celebratedThisSession()) return;
            track('survey', { s: SURVEY, act: 'show' });
            setThanks(false);
            setOpen(true);
          }, 1200);
        }, 'survey');
      } catch {}
    }

    const start = setTimeout(check, 6000); // açılış pencereleri (Günün Sorusu vb.) önce
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') setTimeout(check, 4000);
    });
    return () => {
      cancelled = true;
      clearTimeout(start);
      if (settle) clearTimeout(settle);
      cancelWait();
      sub.remove();
    };
  }, [open]);

  async function answer(a: Answer) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(a);
    let ok = false;
    try {
      if (await ensureSession()) {
        const { data, error } = await supabase.rpc('answer_survey', { p_survey: SURVEY, p_answer: a });
        ok = !error && !!data && !data.error;
      }
    } catch {}
    setBusy(null);
    if (!ok) return; // bağlantı yoksa kart açık kalır, tekrar denenebilir
    AsyncStorage.setItem(DONE_KEY, '1').catch(() => {});
    track('survey', { s: SURVEY, act: 'answer', a });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setThanks(true);
    setTimeout(() => setOpen(false), 1600);
  }

  function later() {
    Haptics.selectionAsync().catch(() => {});
    AsyncStorage.setItem(LATER_KEY, todayIst()).catch(() => {});
    track('survey', { s: SURVEY, act: 'later' });
    setOpen(false);
  }

  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={later}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {thanks ? (
            <View style={styles.thanks}>
              <Text style={styles.thanksEmoji}>🙏</Text>
              <Text style={styles.thanksTitle}>{T ? 'Teşekkürler!' : 'Thank you!'}</Text>
              <Text style={styles.thanksText}>{T ? 'Sonucu 19 Aralık Cumartesi seninle paylaşacağız.' : "We'll share the result with you on Saturday, 19 December."}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.kicker}>{T ? 'ŞU AN EKİBİ SORUYOR' : 'A QUESTION FROM ŞU AN'}</Text>
              <Text style={styles.title}>{T ? 'Serbest yazışma gelsin mi?' : 'Should free chat come?'}</Text>
              <Text style={styles.body}>
                {T
                  ? 'Birçoğunuzdan serbest yazışma isteği geldi. Şu An’ı güvenli bir alan olarak korumak istiyoruz ama fikrini de önemsiyoruz. Bunu kazanılan bir ayrıcalık olarak düşünüyoruz:'
                  : "Many of you asked for free chat. We want to keep Şu An a safe space, but your opinion matters. We see it as a privilege you earn:"}
              </Text>
              <View style={styles.rules}>
                <Text style={styles.rule}>• {T ? 'En az 7 gündür arkadaş olduğun kişiyle' : "With friends you've had for at least 7 days"}</Text>
                <Text style={styles.rule}>• {T ? 'Son 7 günün en az 4’ünde Şu An’a girmişsen' : "If you've opened Şu An on at least 4 of the last 7 days"}</Text>
                <Text style={styles.rule}>• {T ? 'Günde en fazla 10 serbest mesaj' : 'Up to 10 free messages a day'}</Text>
              </View>
              <Text style={styles.small}>
                {T ? 'Telefon, Instagram gibi iletişim bilgileri yine paylaşılamaz. Ne dersin?' : "Contact details like phone numbers or Instagram still can't be shared. What do you think?"}
              </Text>
              <View style={{ gap: 8, marginTop: 14 }}>
                {OPTIONS.map((o) => (
                  <Pressable
                    key={o.key}
                    onPress={() => answer(o.key)}
                    disabled={!!busy}
                    style={({ pressed }) => [styles.opt, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.optText}>{T ? o.tr : o.en}</Text>
                    {busy === o.key ? <ActivityIndicator size="small" color={ACCENT} /> : null}
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={later} hitSlop={10} style={styles.laterBtn} accessibilityRole="button">
                <Text style={styles.laterText}>{T ? 'Sonra' : 'Later'}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(10,14,30,0.55)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  card: { alignSelf: 'stretch', backgroundColor: '#ffffff', borderRadius: 26, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 14 },
  kicker: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 1.4, color: ACCENT },
  title: { fontFamily: F.bold, fontSize: 21, color: INK, marginTop: 6 },
  body: { fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: INK, marginTop: 10 },
  rules: { backgroundColor: '#F6F7FB', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10, gap: 4 },
  rule: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: INK },
  small: { fontFamily: F.regular, fontSize: 12.5, lineHeight: 18, color: MUTED, marginTop: 10 },
  opt: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: ACCENT_BG, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 13 },
  optText: { fontFamily: F.bold, fontSize: 14.5, color: ACCENT, flex: 1 },
  laterBtn: { alignSelf: 'center', paddingVertical: 12, marginTop: 4 },
  laterText: { fontFamily: F.medium, fontSize: 14, color: MUTED },
  thanks: { alignItems: 'center', paddingVertical: 22 },
  thanksEmoji: { fontSize: 44 },
  thanksTitle: { fontFamily: F.bold, fontSize: 21, color: INK, marginTop: 8 },
  thanksText: { fontFamily: F.regular, fontSize: 14, color: MUTED, marginTop: 4 },
});
