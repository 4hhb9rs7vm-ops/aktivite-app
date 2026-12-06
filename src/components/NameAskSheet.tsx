// 1.6.7d: "Seni nasıl görsün?" Karşılık verirken / ilk tepkide tek alanlık takma ad sayfası.
// Anına göre 3 hazır öneri (sunucudan, alınmamış olanlar), istersen kendin yazarsın. Yaş/meslek burada sorulmaz.
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { loadLang, type Lang } from '@/lib/i18n';
import { nameLooksOk } from '@/lib/friends';
import { closeNameAsk, nameSuggestions, onNameAsk, saveMyName, type NameAskReason, type NameError } from '@/lib/nameAsk';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';

const TEXT = {
  tr: {
    title: 'Seni nasıl görsün? 🙂',
    sub: {
      reply: 'Cevabın kimden geldiğini görsün. Gerçek adın gerekmez.',
      react: 'Selamın kimden geldiğini görsün. Gerçek adın gerekmez.',
      selam: 'Selamına karşılık gelince seni bu adla görsünler. Gerçek adın gerekmez.',
    } as Record<NameAskReason, string>,
    pick: 'SANA ÖNERİLER',
    own: 'Başka bir ad yaz',
    ph: 'Takma adın (3–9 harf)',
    save: (n: string) => (n ? `“${n}” adıyla devam et` : 'Devam et'),
    later: 'Şimdi değil',
    note: 'Arkadaş olursanız da bu adla görünürsün. Adını sonradan en fazla 3 kez değiştirebilirsin.',
    err: {
      name_length: 'Ad 3–9 karakter olmalı, en az 3 harf.',
      name_letters: 'Adda yalnızca harf ve emoji olabilir.',
      name_blocked: 'Bu adı kullanamazsın, başka bir ad dene.',
      name_taken: 'Bu ad alınmış, başka bir ad dene.',
      name_limit: 'Ad değiştirme hakkın bitti (en fazla 3 kez).',
      network: 'Bağlantı yok, biraz sonra tekrar dene.',
    } as Record<NameError, string>,
  },
  en: {
    title: 'What should they call you? 🙂',
    sub: {
      reply: 'Let them see who answered. No real name needed.',
      react: 'Let them see who said hi. No real name needed.',
      selam: 'When someone says hi back, they will see this name. No real name needed.',
    } as Record<NameAskReason, string>,
    pick: 'SUGGESTIONS',
    own: 'Write another name',
    ph: 'Your nickname (3–9 letters)',
    save: (n: string) => (n ? `Continue as “${n}”` : 'Continue'),
    later: 'Not now',
    note: 'Friends will see this name too. You can change it up to 3 times later.',
    err: {
      name_length: 'Use 3–9 characters, at least 3 letters.',
      name_letters: 'Only letters and emoji.',
      name_blocked: 'You can’t use this name, try another.',
      name_taken: 'This name is taken, try another.',
      name_limit: 'You’ve used all 3 name changes.',
      network: 'No connection, try again a bit later.',
    } as Record<NameError, string>,
  },
};

export function NameAskHost() {
  const [req, setReq] = useState<{ activity: string | null; reason: NameAskReason } | null>(null);
  const [lang, setLang] = useState<Lang>('tr');
  const [sugs, setSugs] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<NameError | null>(null);

  useEffect(() => onNameAsk((r) => setReq(r ? { activity: r.activity, reason: r.reason } : null)), []);

  useEffect(() => {
    if (!req) return;
    let alive = true;
    setSugs([]);
    setChosen(null);
    setTyping(false);
    setText('');
    setErr(null);
    loadLang()
      .then((l) => alive && setLang((l ?? 'tr') as Lang))
      .catch(() => {});
    nameSuggestions(req.activity)
      .then((s) => {
        if (!alive) return;
        setSugs(s);
        if (s.length) setChosen(s[0]);
        else setTyping(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [req]);

  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const value = typing ? text.trim().replace(/\s+/g, ' ') : chosen ?? '';

  async function save() {
    if (busy || !req) return;
    if (!nameLooksOk(value)) return setErr(/[0-9]/.test(value) ? 'name_letters' : 'name_length');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const r = await saveMyName(value, req.reason, !typing);
    setBusy(false);
    if ('error' in r) {
      setErr(r.error);
      if (r.error === 'name_taken' && !typing) {
        // Öneri az önce alınmışsa listeden çıkar, sıradakini seç
        const rest = sugs.filter((s) => s !== value);
        setSugs(rest);
        setChosen(rest[0] ?? null);
        if (!rest.length) setTyping(true);
      }
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    closeNameAsk(true);
  }

  return (
    <Modal visible={!!req} transparent animationType="slide" onRequestClose={() => closeNameAsk(false)} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={() => closeNameAsk(false)} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{tx.title}</Text>
          {req ? <Text style={styles.sub}>{tx.sub[req.reason]}</Text> : null}

          {sugs.length ? (
            <>
              <Text style={styles.label}>{tx.pick}</Text>
              <View style={styles.chips}>
                {sugs.map((s) => (
                  <Pressable
                    key={s}
                    onPress={() => {
                      setChosen(s);
                      setTyping(false);
                      setErr(null);
                      Haptics.selectionAsync().catch(() => {});
                    }}
                    style={[styles.chip, !typing && chosen === s && styles.chipOn]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.chipText}>{s}</Text>
                  </Pressable>
                ))}
                {!typing ? (
                  <Pressable onPress={() => setTyping(true)} style={[styles.chip, styles.chipGhost]} accessibilityRole="button">
                    <Text style={styles.chipGhostText}>✏️ {tx.own}</Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          ) : !typing ? (
            <ActivityIndicator color={NAVY} style={{ marginTop: 16 }} />
          ) : null}

          {typing ? (
            <TextInput
              value={text}
              onChangeText={(v) => {
                setText(v);
                if (err) setErr(null);
              }}
              autoFocus
              maxLength={15}
              autoCorrect={false}
              autoCapitalize="words"
              placeholder={tx.ph}
              placeholderTextColor="#9AA0B4"
              style={styles.input}
              returnKeyType="done"
              onSubmitEditing={save}
            />
          ) : null}

          {err ? <Text style={styles.err}>{tx.err[err]}</Text> : null}

          <Pressable
            onPress={save}
            disabled={busy || !value}
            style={({ pressed }) => [styles.btn, !value && { opacity: 0.5 }, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
          >
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.btnText} numberOfLines={1}>{tx.save(value)}</Text>}
          </Pressable>
          <Text style={styles.note}>{tx.note}</Text>
          <Pressable onPress={() => closeNameAsk(false)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.later}>{tx.later}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.45)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 20, paddingBottom: 30 },
  title: { fontFamily: F.bold, fontSize: 20, color: NAVY, textAlign: 'center' },
  sub: { fontFamily: F.medium, fontSize: 13.5, color: '#5B6078', marginTop: 6, lineHeight: 19, textAlign: 'center' },
  label: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.6, color: '#7A7F94', marginTop: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#ffffff' },
  chipOn: { backgroundColor: PEACH, borderColor: PEACH },
  chipText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  chipGhost: { borderStyle: 'dashed' },
  chipGhostText: { fontFamily: F.bold, fontSize: 13.5, color: '#5B6078' },
  input: {
    fontFamily: F.bold,
    fontSize: 16,
    color: NAVY,
    borderWidth: 2,
    borderColor: '#4F46E5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 11 : 7,
    marginTop: 12,
  },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#C2410C', marginTop: 10 },
  btn: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 13, paddingHorizontal: 14, alignItems: 'center', marginTop: 14 },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  note: { fontFamily: F.medium, fontSize: 12, color: '#7A7F94', textAlign: 'center', marginTop: 9, lineHeight: 16 },
  later: { fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94', textAlign: 'center', marginTop: 10 },
});
