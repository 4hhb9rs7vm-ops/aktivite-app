// Davet linki: aktiviteapp://davet?c=K472&n=Kaan
// 1.6.9v: Kodsuz davet. Linke dokunan doğrudan arkadaş olur:
//  - Görünen adı varsa hiçbir şeye basmadan arkadaşlık kurulur, "Kaan ile arkadaş oldunuz 🎉" görünür.
//  - Adı yoksa ad aynı ekranda sorulur (ad kuralı altında yazılı), "Arkadaş ol" ile kaydedilip arkadaşlık kurulur.
//  - "Şimdi değil" davet 24 saat telefonda saklanır, Arkadaşlar sekmesinin üstünde görünür.
// Davet eden linki paylaşırken razı olmuş sayılır (sunucu accept_invite); ona "arkadaşın oldu" bildirimi gider.
// İlk açılıştaki otomatik davet (mağaza kurulum bilgisi / tahmini eşleştirme) da buraya ?auto=... ile gelir.
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import {
  clearLaterInvite,
  cleanCode,
  enableInviteNotifications,
  isValidCode,
  notifyInvitesChanged,
  requestInvite,
  saveLaterInvite,
} from '@/lib/invite';
import { getMyFriendProfile, setupFriends, TERMS_URLS } from '@/lib/friends';
import { checkDisplayName, cleanDisplayName, loadMe, nameError } from '@/lib/me';
import { openTabFromNotification } from '@/lib/ask';
import { loadLang } from '@/lib/i18n';
import { track } from '@/lib/analytics';

const BG = '#F4F5F7';
const INK = '#16161A';
const SOFT = '#4A4E5A';
const MUTED = '#6B6F7B';
const ACCENT = '#3F3BC9';
const DANGER = '#B3261E';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

const T = {
  tr: {
    joining: 'Arkadaş ekleniyor…',
    nameTitle: (n: string) => (n ? `${n} seni çağırdı` : 'Bir arkadaşın seni çağırdı'),
    nameText: 'Arkadaşlarının seni tanıması için bir ad seç, hemen arkadaş olun.',
    nameLabel: 'Görünen adın',
    namePh: 'Örn. Ayşe ya da Kahve 🐱',
    rule: 'Devam ederek görünen adımda küfür, hakaret ya da başkasını taklit eden bir ad kullanmayacağımı kabul ediyorum.',
    terms: 'Kullanım şartları',
    join: 'Arkadaş ol',
    later: 'Şimdi değil',
    laterTitle: 'Tamam, sonra karar ver 🕐',
    laterText: (n: string) =>
      `${n ? n + ' daveti' : 'Davet'} Arkadaşlar sekmesinin en üstünde duruyor, oradan istediğin zaman arkadaş olabilirsin.`,
    ok: 'Tamam',
    sentTitle: (n: string) => (n ? `${n} ile arkadaş oldunuz 🎉` : 'Artık arkadaşsınız 🎉'),
    sentText: 'Artık birbirinizin anını görebilir, selam verip oyun oynayabilirsiniz.',
    sentChip: '✓ Arkadaşlar listene eklendi',
    toFriends: 'Arkadaşlarıma git',
    retry: 'Tekrar dene',
    nameFail: 'Ad kaydedilemedi. Başka bir ad dener misin?',
    err: {
      too_many: 'Çok fazla deneme yaptın. 1 saat sonra tekrar dene.',
      not_found: 'Bu davetin süresi dolmuş ya da iptal edilmiş. Arkadaşından yeni bir link iste.',
      full: 'Bu davet doldu. Arkadaşından yeni bir link iste.',
      self: 'Bu senin kendi davetin 🙂 Linki arkadaşına gönder; o dokununca arkadaş olursunuz.',
      already: 'Zaten arkadaşsınız 🎉',
      pending: 'Arkadaşlık isteğin zaten gönderildi.',
      limit_me: 'Arkadaş sınırına ulaştın (50).',
      limit_them: 'Arkadaşının listesi dolu (50).',
      network: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',
    } as Record<string, string>,
  },
  en: {
    joining: 'Adding your friend…',
    nameTitle: (n: string) => (n ? `${n} invited you` : 'A friend invited you'),
    nameText: 'Pick a name so your friends recognize you, and you’re friends right away.',
    nameLabel: 'Your display name',
    namePh: 'e.g. Ayşe or Coffee 🐱',
    rule: 'By continuing I agree not to use a display name that is profane, insulting or impersonates someone.',
    terms: 'Terms of use',
    join: 'Become friends',
    later: 'Not now',
    laterTitle: 'Okay, decide later 🕐',
    laterText: (n: string) =>
      `${n ? n + "'s invite" : 'The invite'} is at the top of the Friends tab; you can become friends from there anytime.`,
    ok: 'OK',
    sentTitle: (n: string) => (n ? `You and ${n} are friends 🎉` : "You're friends now 🎉"),
    sentText: 'You can now see each other’s moments, say hi and play games.',
    sentChip: '✓ Added to your friends',
    toFriends: 'Go to my friends',
    retry: 'Try again',
    nameFail: "Couldn't save the name. Could you try another?",
    err: {
      too_many: 'Too many attempts. Try again in an hour.',
      not_found: 'This invite has expired or was cancelled. Ask your friend for a new link.',
      full: 'This invite is full. Ask your friend for a new link.',
      self: "This is your own invite 🙂 Send the link to a friend; when they tap it, you're friends.",
      already: "You're already friends 🎉",
      pending: 'Your friend request was already sent.',
      limit_me: 'You reached the friend limit (50).',
      limit_them: "Your friend's list is full (50).",
      network: "Couldn't connect. Check your internet and try again.",
    } as Record<string, string>,
  },
};

type Phase = 'busy' | 'name' | 'sent' | 'error' | 'later';
const SOFT_ERRORS = ['already', 'pending', 'self'];

export default function DavetLink() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const code = cleanCode(typeof params?.c === 'string' ? params.c : '');
  const fromName = (typeof params?.n === 'string' ? params.n : '').replace(/[<>]/g, '').trim().slice(0, 24);
  const via = typeof params?.auto === 'string' ? params.auto : 'link';
  const valid = isValidCode(code);

  const [lang, setLang] = useState<'tr' | 'en'>('tr');
  const [phase, setPhase] = useState<Phase>('busy');
  const [err, setErr] = useState('');
  const [errKind, setErrKind] = useState('');
  const [friendName, setFriendName] = useState(fromName);
  const [myName, setMyName] = useState('');
  const [nameErr, setNameErr] = useState('');
  const [saving, setSaving] = useState(false);
  const started = useRef(false);
  const t = T[lang];

  useEffect(() => {
    loadLang()
      .then((l) => setLang(l === 'en' ? 'en' : 'tr'))
      .catch(() => {});
  }, []);

  function leave() {
    openTabFromNotification('friends');
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  function later() {
    Haptics.selectionAsync().catch(() => {});
    saveLaterInvite(code, friendName || fromName).then(() => notifyInvitesChanged());
    track('invite_auto', { step: 'later', via });
    setPhase('later');
  }

  // Arkadaşlığı kur. Ad yoksa ad ekranına geç.
  async function join() {
    setErr('');
    setErrKind('');
    setPhase('busy');
    enableInviteNotifications().catch(() => {});
    const r = await requestInvite(code);
    if ('error' in r) {
      if (r.error === 'no_profile') {
        track('invite_auto', { step: 'name_shown', via });
        setPhase('name');
        return;
      }
      if (SOFT_ERRORS.includes(r.error)) {
        if (r.error === 'already') {
          await clearLaterInvite();
          notifyInvitesChanged();
        }
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      }
      setErr(t.err[r.error] ?? t.err.network);
      setErrKind(r.error);
      setPhase('error');
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await clearLaterInvite();
    if (r.name) setFriendName(r.name);
    notifyInvitesChanged();
    track('invite_auto', { step: 'joined', via });
    setPhase('sent');
  }

  // Linkle açılınca kendiliğinden başla
  useEffect(() => {
    if (!valid) {
      const id = setTimeout(leave, 0);
      return () => clearTimeout(id);
    }
    if (started.current) return;
    started.current = true;
    track('invite_link_open', { via });
    (async () => {
      // Adı yoksa sunucuya hiç gitmeden ad ekranını göster (gereksiz deneme sayılmasın)
      const me = await getMyFriendProfile().catch(() => null);
      if (me && !me.name) {
        track('invite_auto', { step: 'name_shown', via });
        setPhase('name');
        return;
      }
      await join();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid]);

  async function saveNameAndJoin() {
    if (saving) return;
    const c = checkDisplayName(myName);
    if (c !== 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setNameErr(nameError(c, lang));
      return;
    }
    setSaving(true);
    setNameErr('');
    try {
      const me = await loadMe().catch(() => null);
      await setupFriends(cleanDisplayName(myName), !!me?.moodShare);
    } catch {
      setSaving(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setNameErr(t.nameFail);
      return;
    }
    setSaving(false);
    await join();
  }

  if (!valid) return <View style={{ flex: 1, backgroundColor: BG }} />;

  const showName = friendName || fromName;
  const soft = SOFT_ERRORS.includes(errKind);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: BG }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}>
        <StatusBar style="dark" />
        <View style={styles.topBar}>
          <Pressable
            onPress={phase === 'name' ? later : leave}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={phase === 'name' ? t.later : t.ok}
          >
            <Ionicons name="close" size={26} color={SOFT} />
          </Pressable>
        </View>

        <View style={styles.body}>
          {phase === 'busy' ? (
            <>
              <ActivityIndicator color={ACCENT} size="large" />
              <Text style={styles.text}>{t.joining}</Text>
            </>
          ) : phase === 'later' ? (
            <>
              <View style={styles.wave}>
                <Text style={styles.waveEmoji}>🕐</Text>
              </View>
              <Text style={styles.title}>{t.laterTitle}</Text>
              <Text style={styles.text}>{t.laterText(showName)}</Text>
            </>
          ) : phase === 'sent' ? (
            <>
              <Text style={{ fontSize: 64 }}>🎉</Text>
              <Text style={styles.title}>{t.sentTitle(showName)}</Text>
              <Text style={styles.text}>{t.sentText}</Text>
              <View style={styles.chip}>
                <Text style={styles.chipText}>{t.sentChip}</Text>
              </View>
            </>
          ) : phase === 'name' ? (
            <>
              <View style={styles.wave}>
                <Text style={styles.waveEmoji}>👋</Text>
              </View>
              <Text style={styles.title}>{t.nameTitle(showName)}</Text>
              <Text style={styles.text}>{t.nameText}</Text>
              <View style={styles.inputBox}>
                <Text style={styles.inputLabel}>{t.nameLabel}</Text>
                <TextInput
                  style={styles.input}
                  value={myName}
                  onChangeText={(v) => {
                    setMyName(v);
                    if (nameErr) setNameErr('');
                  }}
                  placeholder={t.namePh}
                  placeholderTextColor="#B5B8C2"
                  maxLength={20}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={saveNameAndJoin}
                />
              </View>
              {nameErr ? <Text style={styles.err}>{nameErr}</Text> : null}
            </>
          ) : (
            <>
              <View style={[styles.wave, soft ? null : { backgroundColor: '#E9EAEE', shadowOpacity: 0 }]}>
                <Text style={styles.waveEmoji}>{errKind === 'already' ? '🎉' : soft ? '🙂' : '😕'}</Text>
              </View>
              <Text style={[styles.err, soft ? { color: SOFT } : null]}>{err}</Text>
            </>
          )}
        </View>

        <View style={styles.actions}>
          {phase === 'name' ? (
            <>
              <Pressable
                style={({ pressed }) => [styles.primaryBtn, (pressed || saving) && { opacity: 0.85 }]}
                onPress={saveNameAndJoin}
                disabled={saving}
                accessibilityRole="button"
              >
                {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{t.join}</Text>}
              </Pressable>
              <Text style={styles.rule}>
                {t.rule}{' '}
                <Text style={styles.ruleLink} onPress={() => Linking.openURL(TERMS_URLS[lang]).catch(() => {})}>
                  {t.terms}
                </Text>
              </Text>
              <Pressable style={styles.linkBtn} onPress={later} disabled={saving} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkText}>{t.later}</Text>
              </Pressable>
            </>
          ) : phase === 'error' && errKind === 'network' ? (
            <>
              <Pressable style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]} onPress={join} accessibilityRole="button">
                <Text style={styles.primaryText}>{t.retry}</Text>
              </Pressable>
              <Pressable style={styles.linkBtn} onPress={later} hitSlop={8} accessibilityRole="button">
                <Text style={styles.linkText}>{t.later}</Text>
              </Pressable>
            </>
          ) : phase !== 'busy' ? (
            <Pressable style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.85 }]} onPress={leave} accessibilityRole="button">
              <Text style={styles.primaryText}>{phase === 'later' ? t.ok : t.toFriends}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG, paddingHorizontal: 24 },
  topBar: { height: 44, justifyContent: 'center' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  wave: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    shadowColor: ACCENT,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  waveEmoji: { fontSize: 50 },
  title: { fontSize: 25, lineHeight: 32, fontFamily: F.bold, color: INK, textAlign: 'center' },
  text: { fontFamily: F.regular, fontSize: 15.5, lineHeight: 22, color: SOFT, textAlign: 'center', paddingHorizontal: 6 },
  chip: { backgroundColor: '#E7F6EC', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipText: { fontFamily: F.bold, fontSize: 13, color: '#15803D' },
  inputBox: {
    alignSelf: 'stretch',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E3E5EA',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    marginTop: 4,
  },
  inputLabel: { fontFamily: F.medium, fontSize: 12, color: MUTED },
  input: { fontFamily: F.medium, fontSize: 17, color: INK, paddingVertical: 6 },
  err: { fontSize: 15, lineHeight: 21, color: DANGER, textAlign: 'center', fontFamily: F.medium, paddingHorizontal: 6 },
  actions: { gap: 10 },
  primaryBtn: {
    height: 56,
    borderRadius: 16,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 17, fontFamily: F.bold },
  rule: { fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: MUTED, textAlign: 'center', paddingHorizontal: 8 },
  ruleLink: { fontFamily: F.bold, color: ACCENT },
  linkBtn: { alignItems: 'center', paddingVertical: 6 },
  linkText: { fontFamily: F.medium, fontSize: 15, color: MUTED },
});
