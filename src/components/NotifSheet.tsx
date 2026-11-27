// 1.6.2: İlk anı seçtikten sonra açılan bildirim izni ekranı.
// 1.6.2b: boşluğa dokunarak kapanmaz; paylaş ipucuyla üst üste binmez (index.tsx).
// Akşam gelecek bildirimin örneğini ve neler için haber verileceğini gösterir.
// Örnek bildirim, sunucunun 21:00'de gönderdiği "Senin anının sonucu açıldı ✨" bildirimiyle aynı biçimdedir.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Lang } from '@/lib/i18n';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

const TEXT = {
  tr: {
    kicker: '🔔 BU AKŞAM 21:00',
    title: 'Bugünün sonucu hazır olunca haber verelim mi?',
    pushTitle: 'Senin anının sonucu açıldı ✨',
    pushBody: (a: string) => `"${a}" diyenler arasında yüzde kaçtasın?`,
    pushBodyPlain: 'Bugün seninle aynı anı yaşayanlar arasında yüzde kaçtasın?',
    caption: 'Akşam gelecek bildirim böyle görünür',
    rows: [
      { e: '👥', b: 'Seninle aynı anı yaşayanlar', s: ' — yüzde olarak' },
      { e: '👋', b: 'Sana gelen selam ve sorular', s: '' },
      { e: '🎯', b: 'Günün sorusu', s: ' — tahminin tuttu mu' },
    ],
    yes: '🔔 Haber ver',
    no: 'Şimdi değil',
    note: 'Çoğu gün tek bildirim. 23:00–08:00 arası sessiz.',
    now: 'şimdi',
  },
  en: {
    kicker: '🔔 TONIGHT AT 9 PM',
    title: 'Should we let you know when today’s result is ready?',
    pushTitle: 'Your moment’s result is out ✨',
    pushBody: (a: string) => `Where do you stand among people who said "${a}"?`,
    pushBodyPlain: 'Where do you stand among people in the same moment as you today?',
    caption: 'This is what tonight’s notification looks like',
    rows: [
      { e: '👥', b: 'People in the same moment', s: ' — as a percentage' },
      { e: '👋', b: 'Hellos and questions for you', s: '' },
      { e: '🎯', b: 'Question of the day', s: ' — did your guess hit' },
    ],
    yes: '🔔 Notify me',
    no: 'Not now',
    note: 'Usually one notification a day. Quiet 11 PM–8 AM.',
    now: 'now',
  },
};

type Props = {
  lang: Lang;
  activityLabel: string | null;
  onAccept: () => void;
  onDecline: () => void;
};

export function NotifSheet({ lang, activityLabel, onAccept, onDecline }: Props) {
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(60)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []);

  return (
    <Animated.View style={[styles.backdrop, { opacity: fade }]}>
      {/* 1.6.2b: boşluğa dokunmak "Şimdi değil" sayılmaz; yalnızca düğmeler kapatır */}
      <View style={{ flex: 1 }} />
      <Animated.View style={[styles.sheet, { paddingBottom: 22 + insets.bottom, transform: [{ translateY: rise }] }]}>
        <Text style={styles.kicker}>{tx.kicker}</Text>
        <Text style={styles.title}>{tx.title}</Text>

        <View style={styles.push}>
          <View style={styles.pushIcon}>
            <Text style={styles.pushIconText}>?</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.pushHead}>
              <Text style={styles.pushApp}>Şu An</Text>
              <Text style={styles.pushApp}>21:00</Text>
            </View>
            <Text style={styles.pushTitle} numberOfLines={1}>
              {tx.pushTitle}
            </Text>
            <Text style={styles.pushBody} numberOfLines={2}>
              {activityLabel ? tx.pushBody(activityLabel) : tx.pushBodyPlain}
            </Text>
          </View>
        </View>
        <Text style={styles.caption}>{tx.caption}</Text>

        {tx.rows.map((r) => (
          <View key={r.e} style={styles.row}>
            <Text style={styles.rowEmoji}>{r.e}</Text>
            <Text style={styles.rowText}>
              <Text style={styles.rowBold}>{r.b}</Text>
              {r.s}
            </Text>
          </View>
        ))}

        <Pressable
          onPress={onAccept}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>{tx.yes}</Text>
        </Pressable>
        <Pressable onPress={onDecline} hitSlop={8} accessibilityRole="button" style={styles.ghost}>
          <Text style={styles.ghostText}>{tx.no}</Text>
        </Pressable>
        <Text style={styles.note}>{tx.note}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,20,43,0.55)', zIndex: 50, elevation: 50 },
  sheet: { backgroundColor: NAVY, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 22 },
  kicker: { fontFamily: F.bold, fontSize: 12, letterSpacing: 1, color: PEACH },
  title: { fontFamily: F.bold, fontSize: 22, lineHeight: 27, color: '#ffffff', marginTop: 8 },
  push: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 16,
    padding: 11,
    marginTop: 16,
  },
  pushIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  pushIconText: { fontFamily: F.bold, fontSize: 18, color: PEACH },
  pushHead: { flexDirection: 'row', justifyContent: 'space-between' },
  pushApp: { fontFamily: F.medium, fontSize: 11.5, color: '#6B7085' },
  pushTitle: { fontFamily: F.bold, fontSize: 13.5, color: '#14182B', marginTop: 1 },
  pushBody: { fontFamily: F.medium, fontSize: 13, lineHeight: 17, color: '#2A2F45', marginTop: 1 },
  caption: { fontFamily: F.medium, fontSize: 11, color: '#8C96B8', textAlign: 'center', marginTop: 6, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 7 },
  rowEmoji: { fontSize: 16, width: 22, textAlign: 'center' },
  rowText: { flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: '#C9D0E4' },
  rowBold: { fontFamily: F.bold, color: '#ffffff' },
  btn: { backgroundColor: PEACH, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 18 },
  btnText: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  ghost: { alignSelf: 'center', paddingVertical: 11, paddingHorizontal: 14 },
  ghostText: { fontFamily: F.bold, fontSize: 14, color: '#8C96B8' },
  note: { fontFamily: F.medium, fontSize: 11.5, color: '#8C96B8', textAlign: 'center' },
});
