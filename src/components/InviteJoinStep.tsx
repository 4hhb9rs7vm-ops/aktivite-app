// 1.6.6n: Davetle gelenler için ilk açılış adımı.
// Sorun: davet linki uygulama yüklü değilse mağazaya gidiyor, yüklemede kod kayboluyor; kişi arkadaşsız başlıyordu.
// Çözüm: (1) Android'de davet sayfası "İndir"e basınca kodu panoya kopyalar, uygulama ilk açılışta panoda bulursa
// "Ahmet seni çağırdı" kartını gösterir. (2) Bulamazsa "Seni bir arkadaşın mı çağırdı?" diye sorar, kod elle girilir.
// Kod girilince mevcut davet ekranına (/davet) gider; görünen ad, istek ve onay orada (değişmedi).
// Yalnızca hesabı 24 saatten yeni ve henüz arkadaşı olmayanlara, bir kez gösterilir.
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';

import type { Lang } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { getFriends } from '@/lib/friends';
import { cleanCode, isValidCode } from '@/lib/invite';
import { track } from '@/lib/analytics';

const KEY = 'invite_step_v1';
const NEW_MS = 24 * 60 * 60 * 1000;
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

// Panodaki metinden davet kodunu ve (varsa) davet edenin adını çıkar.
// Davet sayfası "SUANDAVET:K472:Ahmet" kopyalar; WhatsApp mesajı ya da link kopyalanmışsa onlar da tanınır.
export function parseInviteText(raw: string): { code: string; name: string } | null {
  const s = (raw || '').slice(0, 600);
  let m = s.match(/SUANDAVET:([A-Za-z][0-9]{3})(?::([^\n]{1,24}))?/);
  if (m) return { code: m[1].toUpperCase(), name: (m[2] || '').trim() };
  m = s.match(/aktivite-app\/d\/\?c=([A-Za-z][0-9]{3})(?:&n=([^&\s]{1,60}))?/);
  if (m) {
    let n = '';
    try {
      n = m[2] ? decodeURIComponent(m[2]).slice(0, 24) : '';
    } catch {}
    return { code: m[1].toUpperCase(), name: n };
  }
  m = s.match(/(?:Davet kodum|kodu gir|invite code)[^A-Za-z0-9]{0,4}([A-Za-z][0-9]{3})\b/i);
  if (m) return { code: m[1].toUpperCase(), name: '' };
  return null;
}

export function InviteJoinStep({ lang }: { lang: Lang }) {
  const tr = (lang as string) === 'tr';
  const router = useRouter();
  const [phase, setPhase] = useState<'hidden' | 'ask' | 'found'>('hidden');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const auto = useRef(false);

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
        let found: { code: string; name: string } | null = null;
        // iPhone'da panoyu okumak sistem uyarısı açar; orada yalnızca elle giriş
        if (Platform.OS === 'android') {
          const txt = await Clipboard.getStringAsync().catch(() => '');
          found = parseInviteText(txt);
          if (found && !isValidCode(found.code)) found = null;
        }
        if (!alive) return;
        auto.current = !!found;
        if (found) {
          setCode(found.code);
          setName(found.name);
          setPhase('found');
        } else setPhase('ask');
        track('invite_step_shown', { auto: !!found });
      } catch {}
    }, 900);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, []);

  function go(c: string) {
    const clean = cleanCode(c);
    if (!isValidCode(clean)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setErr(tr ? 'Kod 1 harf ve 3 rakam olmalı, ör. K472' : 'The code is 1 letter and 3 digits, e.g. K472');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    AsyncStorage.setItem(KEY, 'done').catch(() => {});
    track('invite_step_go', { auto: auto.current });
    if (auto.current) Clipboard.setStringAsync('').catch(() => {}); // aynı kod tekrar bulunmasın
    setPhase('hidden');
    const n = name ? `&n=${encodeURIComponent(name)}` : '';
    setTimeout(() => router.push(`/davet?c=${clean}${n}` as any), 250);
  }

  function skip() {
    Haptics.selectionAsync().catch(() => {});
    AsyncStorage.setItem(KEY, 'skip').catch(() => {});
    track('invite_step_skip', { auto: auto.current });
    setPhase('hidden');
  }

  if (phase === 'hidden') return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={skip} statusBarTranslucent>
      <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {phase === 'found' ? (
          <View style={s.card}>
            <View style={s.av}>
              <Text style={{ fontSize: 40 }}>👋</Text>
            </View>
            <Text style={s.cardTitle}>
              {name ? (tr ? `${name} seni çağırdı` : `${name} invited you`) : tr ? 'Bir arkadaşın seni çağırdı' : 'A friend invited you'}
            </Text>
            <Text style={s.cardText}>
              {tr
                ? 'Arkadaş olunca birbirinizin anını görür, hazır mesajlarla yazışır ve oyun oynarsınız.'
                : 'As friends you see each other’s moments, send quick messages and play games.'}
            </Text>
            <Text style={s.codeSmall}>{tr ? `Davet kodu: ${code}` : `Invite code: ${code}`}</Text>
            <Pressable onPress={() => go(code)} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={s.btnText}>{tr ? 'Arkadaş ol' : 'Become friends'}</Text>
            </Pressable>
            <Pressable onPress={skip} hitSlop={10} accessibilityRole="button">
              <Text style={s.skipDark}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={s.full}>
            <Text style={s.emoji}>🤝</Text>
            <Text style={s.title}>{tr ? 'Seni bir arkadaşın mı çağırdı?' : 'Did a friend invite you?'}</Text>
            <Text style={s.text}>{tr ? 'Davet mesajındaki 4 haneli kodu gir, hemen bağlanın.' : 'Enter the 4-character code from the invite message.'}</Text>
            <TextInput
              value={code}
              onChangeText={(v) => {
                setErr('');
                setCode(cleanCode(v));
              }}
              placeholder="K472"
              placeholderTextColor="rgba(255,255,255,0.35)"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={4}
              style={s.input}
              returnKeyType="go"
              onSubmitEditing={() => go(code)}
              accessibilityLabel={tr ? 'Davet kodu' : 'Invite code'}
            />
            <Text style={s.hint}>{err || (tr ? 'Kod WhatsApp mesajında yazıyor: "Davet kodum: K472"' : 'It’s in the message: "My invite code: K472"')}</Text>
            <View style={{ flex: 1 }} />
            <Pressable
              onPress={() => go(code)}
              style={({ pressed }) => [s.btn, code.length < 4 && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              <Text style={s.btnText}>{tr ? 'Devam' : 'Continue'}</Text>
            </Pressable>
            <Pressable onPress={skip} hitSlop={10} accessibilityRole="button">
              <Text style={s.skip}>{tr ? 'Kodum yok, devam et' : 'No code, continue'}</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: NAVY, justifyContent: 'center', paddingHorizontal: 24 },
  full: { flex: 1, paddingTop: 90, paddingBottom: 40 },
  emoji: { fontSize: 54, textAlign: 'center' },
  title: { fontFamily: F.bold, fontSize: 24, color: '#FFFFFF', textAlign: 'center', marginTop: 16, lineHeight: 30 },
  text: { fontFamily: F.regular, fontSize: 15, color: '#C9D0E4', textAlign: 'center', marginTop: 8, lineHeight: 21 },
  input: {
    alignSelf: 'center',
    width: 200,
    marginTop: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 14,
    textAlign: 'center',
    fontFamily: F.bold,
    fontSize: 32,
    letterSpacing: 10,
    color: NAVY,
  },
  hint: { fontFamily: F.regular, fontSize: 12.5, color: '#C9D0E4', textAlign: 'center', marginTop: 10 },
  btn: { backgroundColor: PEACH, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 18 },
  btnText: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  skip: { fontFamily: F.medium, fontSize: 14, color: '#C9D0E4', textAlign: 'center', marginTop: 14 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, alignItems: 'stretch' },
  av: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFE3CF', alignSelf: 'center', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: PEACH },
  cardTitle: { fontFamily: F.bold, fontSize: 21, color: NAVY, textAlign: 'center', marginTop: 12 },
  cardText: { fontFamily: F.regular, fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 20 },
  codeSmall: { fontFamily: F.medium, fontSize: 12.5, color: '#9AA0B4', textAlign: 'center', marginTop: 8 },
  skipDark: { fontFamily: F.medium, fontSize: 14, color: '#6B7280', textAlign: 'center', marginTop: 14 },
});
