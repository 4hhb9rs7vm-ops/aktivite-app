// 1.6.1: Selamlaştığın kişiyle arkadaşlık için kısa profil: takma ad, yaş, meslek ve 18 onayı.
// Ad 3–9 karakter, harf ve emoji (rakam/işaret yok). Asıl kontrol sunucuda (yasaklı kelime/emoji, aynı ad).
// Yaş kimseye gösterilmez; yalnızca 18 yaş kontrolü için tutulur. Daha önce seçilenler dolu gelir.
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { loadMe, segmentOf } from '@/lib/me';
import {
  FRIEND_AGES,
  FRIEND_OCCS,
  getMyFriendProfile,
  nameLooksOk,
  saveFriendProfile,
  type FriendOcc,
  type ProfileError,
} from '@/lib/friends';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

const TEXT = {
  tr: {
    title: 'Arkadaş olmak için kısa bir profil',
    sub: 'Arkadaşların adını ve mesleğini görür. Yaşın kimseye gösterilmez.',
    name: 'Takma ad',
    warn: 'Adın tanımadığın kişilere de görünecek. Küfürlü, cinsel ya da rahatsız edici adlar şikâyet edilince gizlenir ve arkadaşlık özelliği kapanır. 3–9 karakter; harf ve emoji kullanılabilir.',
    age: 'YAŞIN',
    occ: 'NE YAPIYORSUN?',
    adult: '18 yaşından büyüğüm',
    save: 'Kaydet ve teklif et',
    cancel: 'Vazgeç',
    err: {
      name_length: 'Ad 3–9 karakter olmalı, en az 3 harf.',
      name_letters: 'Adda yalnızca harf ve emoji olabilir.',
      name_blocked: 'Bu adı kullanamazsın, başka bir ad dene.',
      name_taken: 'Bu ad alınmış, başka bir ad dene.',
      name_limit: 'Ad değiştirme hakkın bitti (en fazla 3 kez). Önceki adınla devam edebilirsin.',
      age: 'Yaşını seç.',
      occ: 'Ne yaptığını seç.',
      adult: '18 yaşından büyük olduğunu onayla.',
      network: 'Bağlantı yok, biraz sonra tekrar dene.',
    } as Record<ProfileError, string>,
  },
  en: {
    title: 'A short profile to make friends',
    sub: 'Friends see your name and what you do. Your age is never shown.',
    name: 'Nickname',
    warn: 'People you don’t know will see your name too. Offensive or sexual names are hidden after reports and friending is turned off. 3–9 characters; letters and emoji only.',
    age: 'YOUR AGE',
    occ: 'WHAT DO YOU DO?',
    adult: 'I’m over 18',
    save: 'Save and offer',
    cancel: 'Cancel',
    err: {
      name_length: 'Use 3–9 characters, at least 3 letters.',
      name_letters: 'Only letters and emoji.',
      name_blocked: 'You can’t use this name, try another.',
      name_taken: 'This name is taken, try another.',
      name_limit: 'You’ve used all 3 name changes. You can keep your current name.',
      age: 'Pick your age.',
      occ: 'Pick what you do.',
      adult: 'Confirm you’re over 18.',
      network: 'No connection, try again a bit later.',
    } as Record<ProfileError, string>,
  },
};

type Props = { visible: boolean; lang: Lang; onClose: (saved: boolean) => void };

export function FriendProfileSheet({ visible, lang, onClose }: Props) {
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const [name, setName] = useState('');
  const [age, setAge] = useState<string | null>(null);
  const [occ, setOcc] = useState<FriendOcc | null>(null);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ProfileError | null>(null);
  const [orig, setOrig] = useState<string | null>(null); // 1.6.7d: kayıtlı ad
  const [left, setLeft] = useState<number | null>(null); // kalan ad değiştirme hakkı

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setErr(null);
    (async () => {
      const [mine, me, rawProfile] = await Promise.all([
        getMyFriendProfile(),
        loadMe(),
        AsyncStorage.getItem('profile').catch(() => null),
      ]);
      if (!alive) return;
      let localAge: string | null = null;
      try {
        const p = rawProfile ? JSON.parse(rawProfile) : null;
        if (p && typeof p.age === 'string') localAge = p.age;
      } catch {}
      const seg = segmentOf(me);
      const segOcc: FriendOcc | null = seg === 'worker' || seg === 'both' || seg === 'home' ? seg : null;
      setName((mine?.name ?? me.displayName ?? '').slice(0, 15));
      setOrig(mine?.name ?? null);
      setLeft(mine?.nameLeft ?? null);
      setAge(mine?.age ?? (localAge && (FRIEND_AGES as readonly string[]).includes(localAge) ? localAge : null));
      setOcc(mine?.occ && mine.occ !== 'student' ? mine.occ : segOcc);
    })();
    return () => {
      alive = false;
    };
  }, [visible]);

  async function save() {
    if (busy) return;
    if (!nameLooksOk(name)) return setErr(/[0-9]/.test(name) ? 'name_letters' : 'name_length');
    if (orig && left === 0 && name.trim() !== orig) return setErr('name_limit');
    if (!age) return setErr('age');
    if (!occ) return setErr('occ');
    if (!adult) return setErr('adult');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const r = await saveFriendProfile(name, age, occ);
    setBusy(false);
    if ('error' in r) {
      setErr(r.error);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    onClose(true);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => onClose(false)} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={() => onClose(false)} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{tx.title}</Text>
          <Text style={styles.sub}>{tx.sub}</Text>

          <View style={styles.inputBox}>
            <Text style={styles.inputLabel}>{tx.name}</Text>
            <TextInput
              value={name}
              onChangeText={(v) => {
                setName(v);
                if (err?.startsWith('name')) setErr(null);
              }}
              maxLength={15}
              autoCorrect={false}
              autoCapitalize="words"
              style={styles.input}
              placeholder={tx.name}
              placeholderTextColor="#9AA0B4"
            />
          </View>
          {orig && left !== null && name.trim() !== orig ? (
            <Text style={styles.left}>
              {(lang as string) === 'tr'
                ? left > 0
                  ? `Adını ${left} kez daha değiştirebilirsin.`
                  : 'Ad değiştirme hakkın bitti.'
                : left > 0
                  ? `You can change your name ${left} more time${left === 1 ? '' : 's'}.`
                  : 'No name changes left.'}
            </Text>
          ) : null}
          <Text style={styles.warn}>⚠️ {tx.warn}</Text>

          <Text style={styles.label}>{tx.age}</Text>
          <View style={styles.chips}>
            {FRIEND_AGES.map((a) => (
              <Pressable key={a} onPress={() => setAge(a)} style={[styles.chip, age === a && styles.chipOn]} accessibilityRole="button">
                <Text style={styles.chipText}>{a}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>{tx.occ}</Text>
          <View style={styles.chips}>
            {FRIEND_OCCS.map((o) => (
              <Pressable key={o.id} onPress={() => setOcc(o.id)} style={[styles.chip, occ === o.id && styles.chipOn]} accessibilityRole="button">
                <Text style={styles.chipText}>{(lang as string) === 'tr' ? o.tr : o.en}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={() => {
              setAdult(!adult);
              if (err === 'adult') setErr(null);
            }}
            style={styles.adultRow}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: adult }}
          >
            <View style={[styles.box, adult && styles.boxOn]}>{adult ? <Text style={styles.tick}>✓</Text> : null}</View>
            <Text style={styles.adultText}>{tx.adult}</Text>
          </Pressable>

          {err ? <Text style={styles.err}>{tx.err[err]}</Text> : null}

          <Pressable onPress={save} disabled={busy} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.9 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.btnText}>{tx.save}</Text>}
          </Pressable>
          <Pressable onPress={() => onClose(false)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.cancel}>{tx.cancel}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.45)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30 },
  title: { fontFamily: F.bold, fontSize: 19, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 13.5, color: '#5B6078', marginTop: 5, lineHeight: 19 },
  inputBox: { borderWidth: 1.5, borderColor: '#D9DCE8', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginTop: 12 },
  inputLabel: { fontFamily: F.medium, fontSize: 11.5, color: '#9AA0B4' },
  input: { fontFamily: F.bold, fontSize: 16, color: NAVY, paddingVertical: 2 },
  warn: {
    fontFamily: F.medium,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#9A5A2C',
    backgroundColor: '#FFF4EA',
    borderRadius: 10,
    padding: 8,
    marginTop: 7,
    overflow: 'hidden',
  },
  left: { fontFamily: F.bold, fontSize: 12, color: '#4F46E5', marginTop: 6 },
  label: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.6, color: '#7A7F94', marginTop: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 6 },
  chip: { borderWidth: 1.5, borderColor: '#D9DCE8', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, backgroundColor: '#ffffff' },
  chipOn: { backgroundColor: PEACH, borderColor: PEACH },
  chipText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  adultRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 13 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#B9BFD3', alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: NAVY, borderColor: NAVY },
  tick: { color: '#ffffff', fontFamily: F.bold, fontSize: 14 },
  adultText: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#C2410C', marginTop: 10 },
  btn: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  cancel: { fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94', textAlign: 'center', marginTop: 10 },
});
