// 1.6.9v: Davetle gelenler için ilk açılış (kodsuz).
// Eskiden herkese "Seni bir arkadaşın mı çağırdı? Kodu gir" soruluyordu; çoğu reklamdan gelen kişiydi, kod girenlerin
// yarısından fazlası hata alıyordu. Artık kod sorulmuyor:
//  (1) Android: davet sayfası mağazaya "c=K472&n=Ahmet" kurulum bilgisiyle gider; ilk açılışta okunur ve
//      doğrudan davet ekranına (/davet) geçilir — orada ad sorulur, arkadaşlık kurulur. (expo-application gerekir, 1.6.1)
//  (2) Bilgi yoksa (iPhone ya da eski sürüm): sunucu aynı ağdan son 45 dakikada tek bir davet linkine dokunulduğunu
//      görürse "Ahmet seni çağırdı" kartı çıkar. Tahmin olduğu için kişi onaylar ("Bu ben değilim" de diyebilir).
//  Hiçbiri yoksa hiçbir şey gösterilmez.
// Yalnızca hesabı 24 saatten yeni ve henüz arkadaşı olmayanlara, bir kez bakılır.
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';

import type { Lang } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { getFriends } from '@/lib/friends';
import { matchInvite, readReferrerInvite } from '@/lib/invite';
import { track } from '@/lib/analytics';

const KEY = 'invite_step_v2';
const NEW_MS = 24 * 60 * 60 * 1000;
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

export function InviteJoinStep({ lang }: { lang: Lang }) {
  const tr = (lang as string) === 'tr';
  const router = useRouter();
  const [found, setFound] = useState<{ code: string; name: string } | null>(null);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        if (await AsyncStorage.getItem(KEY)) return;
        const { data } = await supabase.auth.getSession();
        const created = Date.parse(data.session?.user?.created_at ?? '');
        if (!created) return; // oturum henüz yok: bir dahaki açılışta tekrar bakılır
        if (Date.now() - created > NEW_MS) {
          await AsyncStorage.setItem(KEY, 'old');
          return;
        }
        const fr = await getFriends().catch(() => []);
        if (fr.some((f) => !f.official)) {
          await AsyncStorage.setItem(KEY, 'has_friends');
          return;
        }
        // (1) Mağaza kurulum bilgisi: kesin, doğrudan davet ekranına
        const ref = await readReferrerInvite();
        if (!alive) return;
        if (ref) {
          await AsyncStorage.setItem(KEY, 'referrer');
          track('invite_auto', { step: 'found', via: 'referrer' });
          const n = ref.name ? `&n=${encodeURIComponent(ref.name)}` : '';
          router.push(`/davet?c=${ref.code}${n}&auto=referrer` as any);
          return;
        }
        // (2) Tahmini eşleştirme: onaylı
        const m = await matchInvite();
        if (!alive) return;
        await AsyncStorage.setItem(KEY, m ? 'match' : 'none');
        if (m) {
          track('invite_auto', { step: 'found', via: 'match' });
          setFound(m);
        }
      } catch {}
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function accept() {
    if (!found) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    track('invite_auto', { step: 'match_yes', via: 'match' });
    const n = found.name ? `&n=${encodeURIComponent(found.name)}` : '';
    const c = found.code;
    setFound(null);
    setTimeout(() => router.push(`/davet?c=${c}${n}&auto=match` as any), 250);
  }

  function notMe() {
    Haptics.selectionAsync().catch(() => {});
    track('invite_auto', { step: 'match_no', via: 'match' });
    setFound(null);
  }

  if (!found) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={notMe} statusBarTranslucent>
      <View style={s.root}>
        <View style={s.card}>
          <View style={s.av}>
            <Text style={{ fontSize: 40 }}>👋</Text>
          </View>
          <Text style={s.cardTitle}>
            {found.name ? (tr ? `${found.name} seni çağırdı` : `${found.name} invited you`) : tr ? 'Bir arkadaşın seni çağırdı' : 'A friend invited you'}
          </Text>
          <Text style={s.cardText}>
            {tr
              ? 'Arkadaş olunca birbirinizin anını görür, hazır mesajlarla yazışır ve oyun oynarsınız.'
              : 'As friends you see each other’s moments, send quick messages and play games.'}
          </Text>
          <Pressable onPress={accept} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={s.btnText}>{tr ? 'Arkadaş ol' : 'Become friends'}</Text>
          </Pressable>
          <Pressable onPress={notMe} hitSlop={10} accessibilityRole="button">
            <Text style={s.skipDark}>{tr ? 'Bu ben değilim' : "That's not me"}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(15,42,82,0.92)', justifyContent: 'center', paddingHorizontal: 24 },
  btn: { backgroundColor: PEACH, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 18 },
  btnText: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, alignItems: 'stretch' },
  av: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#FFE3CF',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: PEACH,
  },
  cardTitle: { fontFamily: F.bold, fontSize: 21, color: NAVY, textAlign: 'center', marginTop: 12 },
  cardText: { fontFamily: F.regular, fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 20 },
  skipDark: { fontFamily: F.medium, fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: 14 },
});
