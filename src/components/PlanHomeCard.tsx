// 1.6.1: Ana ekranda Plan anı kartı.
// 12:00–18:00: anını seçtikten sonra "Bu akşam ne yapıyorsun?" (günde bir kez, kapatılabilir). Plan seçilince
//   bu akşam aynı planı yapanların yüzdesi (en az 5 kişi plan yaptıysa; yoksa "Akşam belli olacak 👀").
// 18:00–24:00: "Bu akşamın planı: X" ve tek dokunuşla o anı seç; seçtiysen "Planına uydun 🎯".
// Kişi sayısı yok, yalnızca yüzde.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { dismissPlanToday, getPlans, getPlanStatus, istanbulHour, planByKey, planDismissedToday, setPlan, type PlanStatus } from '@/lib/plan';

// Kartta önce en sık 5 plan; kalanlar "Diğer" ile açılır (kart ekranı aşağı itmesin)
const TOP_PLANS = ['tv', 'friends', 'dining', 'sleep', 'study'];

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

const TEXT = {
  tr: {
    kicker: '🌆 BU AKŞAM',
    ask: 'Bu akşam ne yapıyorsun?',
    askSub: 'Akşam, senin gibi plan yapanlarla aynı anda olduğunu göreceksin.',
    planKicker: '🌆 BU AKŞAMIN PLANI',
    pct: (p: number) => `Bu akşam senin gibi bu planı yapanlar: %${p}`,
    later: 'Akşam belli olacak 👀',
    note: "Akşam 21:00'de, bu planı yapanların ne kadarının gerçekten yaptığını göreceksin.",
    change: 'Değiştir',
    more: 'Diğer ▾',
    close: 'Kapat',
    eveDo: 'Şu an bunu yapıyorum',
    eveSub: 'Seç, senin gibi planına uyanlarla aynı anda ol.',
    done: '🎯 Planına uydun',
  },
  en: {
    kicker: '🌆 TONIGHT',
    ask: 'What are you doing tonight?',
    askSub: 'Tonight you’ll see you’re in the same moment as people with your plan.',
    planKicker: '🌆 TONIGHT’S PLAN',
    pct: (p: number) => `People with this plan tonight: ${p}%`,
    later: 'We’ll know tonight 👀',
    note: 'At 9 PM you’ll see how many people with this plan actually did it.',
    change: 'Change',
    more: 'More ▾',
    close: 'Close',
    eveDo: 'Doing this right now',
    eveSub: 'Pick it and join people sticking to their plan.',
    done: '🎯 You stuck to your plan',
  },
};

type Props = {
  lang: Lang;
  active: boolean;
  currentActivityId: string | null; // şu anki anın (yoksa null)
  onPick: (activityId: string) => void;
  style?: ViewStyle;
};

export function PlanHomeCard({ lang, active, currentActivityId, onPick, style }: Props) {
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const [status, setStatus] = useState<PlanStatus | null>(null);
  const [dismissed, setDismissed] = useState(true);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [hour, setHour] = useState(istanbulHour());
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    setHour(istanbulHour());
    getPlanStatus().then((s) => alive && s && setStatus(s));
    planDismissedToday().then((d) => alive && setDismissed(d));
    return () => {
      alive = false;
    };
  }, [active]);

  const plans = getPlans();
  if (!active || !plans.length || !status) return null;
  const tr = (lang as string) === 'tr';
  const name = (p: { tr: string; en: string }) => (tr ? p.tr : p.en);
  const mine = status.plan ? planByKey(status.plan) : null;

  async function choose(key: string) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(key);
    const s = await setPlan(key);
    setBusy(null);
    if (!s) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setStatus(s);
    setEditing(false);
  }

  function close() {
    Haptics.selectionAsync().catch(() => {});
    setDismissed(true);
    dismissPlanToday().catch(() => {});
  }

  // Akşam: planın anını tek dokunuşla seç
  if (hour >= 18) {
    if (!mine || !mine.activities.length) return null;
    if (currentActivityId && mine.activities.includes(currentActivityId)) {
      return (
        <View style={[styles.card, style]}>
          <Text style={styles.kicker}>{tx.planKicker}</Text>
          <Text style={styles.title}>{`${mine.emoji} ${name(mine)}`}</Text>
          <Text style={styles.done}>{tx.done}</Text>
        </View>
      );
    }
    if (currentActivityId || dismissed) return null;
    return (
      <View style={[styles.card, style]}>
        <View style={styles.head}>
          <Text style={styles.kicker}>{tx.planKicker}</Text>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx.close}>
            <Text style={styles.x}>✕</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{`${mine.emoji} ${name(mine)}`}</Text>
        <Text style={styles.sub}>{tx.eveSub}</Text>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            onPick(mine.activities[0]);
          }}
          style={({ pressed }) => [styles.btn, pressed && { opacity: 0.9 }]}
          accessibilityRole="button"
        >
          <Text style={styles.btnText}>{tx.eveDo}</Text>
        </Pressable>
      </View>
    );
  }

  if (hour < 12) return null;

  // Gündüz: plan seçildiyse yüzde
  if (mine && !editing) {
    return (
      <View style={[styles.card, style]}>
        <View style={styles.head}>
          <Text style={styles.kicker}>{tx.planKicker}</Text>
          <Pressable onPress={() => setEditing(true)} hitSlop={10} accessibilityRole="button">
            <Text style={styles.link}>{tx.change}</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>{`${mine.emoji} ${name(mine)}`}</Text>
        {mine.key !== 'unknown' ? <Text style={styles.sub}>{status.pct !== null ? tx.pct(status.pct) : tx.later}</Text> : null}
        {mine.activities.length ? <Text style={styles.note}>{tx.note}</Text> : null}
      </View>
    );
  }

  // Gündüz: plan sorusu (anını seçtikten sonra, kapatılmadıysa)
  if (!editing && (dismissed || !currentActivityId)) return null;
  return (
    <View style={[styles.card, style]}>
      <View style={styles.head}>
        <Text style={styles.kicker}>{tx.kicker}</Text>
        {!editing ? (
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tx.close}>
            <Text style={styles.x}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.title}>{tx.ask}</Text>
      <Text style={styles.sub}>{tx.askSub}</Text>
      <View style={styles.chips}>
        {(showAll || (status.plan && !TOP_PLANS.includes(status.plan))
          ? plans
          : plans.filter((p) => TOP_PLANS.includes(p.key))
        ).map((p) => (
          <Pressable
            key={p.key}
            onPress={() => choose(p.key)}
            disabled={busy !== null}
            style={({ pressed }) => [styles.chip, status.plan === p.key && styles.chipOn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            {busy === p.key ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Text style={[styles.chipText, status.plan === p.key && { color: NAVY }]}>{`${p.emoji} ${name(p)}`}</Text>
            )}
          </Pressable>
        ))}
        {!showAll && !(status.plan && !TOP_PLANS.includes(status.plan)) && plans.some((p) => !TOP_PLANS.includes(p.key)) ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setShowAll(true);
            }}
            style={({ pressed }) => [styles.chip, styles.chipMore, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={[styles.chipText, { color: PEACH }]}>{tx.more}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: NAVY, borderRadius: 22, padding: 16 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.9, color: PEACH },
  x: { fontFamily: F.bold, fontSize: 14, color: '#8C96B8' },
  link: { fontFamily: F.bold, fontSize: 12.5, color: PEACH },
  title: { fontFamily: F.bold, fontSize: 18, color: '#ffffff', marginTop: 6 },
  sub: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#C9D0E4', marginTop: 4 },
  note: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: '#8C96B8', marginTop: 6 },
  done: { fontFamily: F.bold, fontSize: 13.5, color: PEACH, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  chip: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 11,
    minHeight: 34,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: PEACH, borderColor: PEACH },
  chipMore: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  chipText: { fontFamily: F.bold, fontSize: 13.5, color: '#ffffff' },
  btn: { backgroundColor: PEACH, borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 12 },
  btnText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
});
