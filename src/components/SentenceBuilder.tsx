// 1.6.9x: Cümle kurucu. Mesaj üç parçadan kurulur: (ne zaman / kim) + an + (nasıl bitsin).
// Her parça sunucudaki listeden gelir; kimse serbest yazı gönderemez. Anlarda önce arkadaşın ve senin anların gelir.
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { getCatalog, isSensitiveActivity } from '@/lib/catalog';
import { buildKey, fmsgDef, foldText, loadMsgParts, msgParts, type MsgPart } from '@/lib/friendMsgs';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const PEACH_BG = '#FFE3CF';
const MUTED = '#6B6F7B';

type Act = { id: string; emoji: string; tr: string; en: string };

export function SentenceBuilder({
  lang,
  friendAct,
  friendName,
  busy,
  maxH,
  onSend,
}: {
  lang: Lang;
  friendAct: string | null;
  friendName: string;
  busy: boolean;
  maxH: number;
  onSend: (key: string, meta: { s: string | null; e: string | null; fromFriend: boolean }) => void;
}) {
  const tr = (lang as string) === 'tr';
  const [ready, setReady] = useState(!!msgParts('s').length);
  const [recent, setRecent] = useState<string[]>([]);
  const [s, setS] = useState<string | null>(null);
  const [act, setAct] = useState<string | null>(null);
  const [e, setE] = useState<string | null>(null);
  const [moreS, setMoreS] = useState(false);
  const [moreE, setMoreE] = useState(false);
  const [allActs, setAllActs] = useState(false);
  const [aq, setAq] = useState('');

  useEffect(() => {
    let on = true;
    loadMsgParts().then((p) => on && setReady(p.some((x) => x.slot === 's')));
    // senin son anların (telefonda saklanan geçmiş + şu anki an)
    Promise.all([AsyncStorage.getItem('moment_history_v1').catch(() => null), AsyncStorage.getItem('current_moment_v1').catch(() => null)]).then(([h, c]) => {
      if (!on) return;
      const out: string[] = [];
      try {
        const cur = c ? JSON.parse(c) : null;
        if (cur?.id) out.push(String(cur.id));
      } catch {}
      try {
        const list: { id: string; at: number }[] = h ? JSON.parse(h) : [];
        [...list].sort((a, b) => b.at - a.at).forEach((x) => x?.id && !out.includes(x.id) && out.push(String(x.id)));
      } catch {}
      setRecent(out.slice(0, 12));
    });
    return () => {
      on = false;
    };
  }, []);

  const acts: Act[] = useMemo(() => {
    const cat = getCatalog();
    if (!cat) return [];
    return cat.activities
      .filter((a) => !a.sensitive && !isSensitiveActivity(a.id))
      .map((a) => ({ id: a.id, emoji: a.emoji || '✨', tr: a.tr, en: a.en }));
  }, []);

  const topActs: Act[] = useMemo(() => {
    const out: Act[] = [];
    const add = (id: string | null) => {
      const a = id ? acts.find((x) => x.id === id) : null;
      if (a && !out.some((x) => x.id === a.id)) out.push(a);
    };
    add(friendAct);
    recent.forEach(add);
    // yeterli değilse genel olarak sık seçilenler (katalog sırası)
    for (const a of acts) {
      if (out.length >= 8) break;
      add(a.id);
    }
    return out.slice(0, 8);
  }, [acts, recent, friendAct]);

  if (!ready || !acts.length) {
    return (
      <View style={{ paddingVertical: 24, alignItems: 'center' }}>
        <ActivityIndicator color={NAVY} />
      </View>
    );
  }

  const starts = msgParts('s');
  const ends = msgParts('e');
  const shownS = moreS ? starts : starts.slice(0, 5);
  const shownE = moreE ? ends : ends.slice(0, 6);
  const fq = foldText(aq);
  const actList = allActs ? (fq ? acts.filter((a) => foldText(`${a.tr} ${a.en}`).includes(fq)) : acts) : topActs;
  if (act && !actList.some((a) => a.id === act)) {
    const a = acts.find((x) => x.id === act);
    if (a) actList.unshift(a);
  }
  const key = act ? buildKey(s, act, e) : null;
  const def = key ? fmsgDef(key) : null;
  const tap = () => Haptics.selectionAsync().catch(() => {});
  const label = (p: MsgPart) => (tr ? p.tr : p.en).replace(/^,\s*/, '…').trim();

  return (
    <ScrollView style={{ maxHeight: maxH, marginTop: 8 }} contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
      <Text style={st.step}>{tr ? '1 · NE ZAMAN (isteğe bağlı)' : '1 · WHEN (optional)'}</Text>
      <View style={st.chips}>
        {shownS.map((p) => (
          <Chip key={p.id} on={s === p.id} text={tr ? p.tr : p.en.replace(/:$/, '')} onPress={() => (tap(), setS(s === p.id ? null : p.id))} />
        ))}
        {!moreS && starts.length > 5 ? <Chip more text={`+ ${starts.length - 5}`} onPress={() => (tap(), setMoreS(true))} /> : null}
      </View>

      <Text style={st.step}>
        {tr ? `2 · NE${friendAct ? ` (${friendName}'in anı ilk sırada)` : ''}` : `2 · WHAT${friendAct ? ` (${friendName}'s moment first)` : ''}`}
      </Text>
      {allActs ? (
        <TextInput
          value={aq}
          onChangeText={(v) => setAq(v.slice(0, 20))}
          placeholder={tr ? 'An ara: kahve, ders, maç…' : 'Search: coffee, study…'}
          placeholderTextColor="#8A93A6"
          style={st.search}
          autoCorrect={false}
          autoCapitalize="none"
          maxLength={20}
        />
      ) : null}
      <View style={st.chips}>
        {actList.slice(0, allActs ? 80 : 8).map((a) => (
          <Chip key={a.id} on={act === a.id} text={`${a.emoji} ${tr ? a.tr : a.en}`} onPress={() => (tap(), setAct(act === a.id ? null : a.id))} />
        ))}
        {!allActs ? <Chip more text={tr ? 'Tüm anlar' : 'All moments'} onPress={() => (tap(), setAllActs(true))} /> : null}
      </View>

      <Text style={st.step}>{tr ? '3 · NASIL BİTSİN (isteğe bağlı)' : '3 · ENDING (optional)'}</Text>
      <View style={st.chips}>
        {shownE.map((p) => (
          <Chip key={p.id} on={e === p.id} text={label(p)} onPress={() => (tap(), setE(e === p.id ? null : p.id))} />
        ))}
        {!moreE && ends.length > 6 ? <Chip more text={`+ ${ends.length - 6}`} onPress={() => (tap(), setMoreE(true))} /> : null}
      </View>

      <View style={st.prev}>
        <Text style={st.prevLbl}>{tr ? 'ÖNİZLEME' : 'PREVIEW'}</Text>
        <Text style={[st.prevText, !def && { color: MUTED, fontFamily: F.medium }]}>
          {def ? `${def.emoji} ${tr ? def.tr : def.en}` : tr ? '2. adımda bir an seç' : 'Pick a moment in step 2'}
        </Text>
      </View>
      <Pressable
        onPress={() => key && def && onSend(key, { s, e, fromFriend: !!friendAct && act === friendAct })}
        disabled={!def || busy}
        style={({ pressed }) => [st.btn, (!def || busy) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        {busy ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={st.btnText}>{tr ? 'Gönder' : 'Send'}</Text>}
      </Pressable>
    </ScrollView>
  );
}

function Chip({ text, on, more, onPress }: { text: string; on?: boolean; more?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[st.c, on && st.cOn, more && st.cMore]} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Text style={[st.cText, on && st.cTextOn, more && { color: MUTED }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  wrap: { paddingBottom: 6 },
  step: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#B5651D', marginTop: 10, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  c: { backgroundColor: '#F2F4F8', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7, borderWidth: 1.5, borderColor: 'transparent', maxWidth: '100%' },
  cOn: { backgroundColor: PEACH_BG, borderColor: PEACH },
  cMore: { backgroundColor: '#FFFFFF', borderColor: '#E3E6EE', borderStyle: 'dashed' },
  cText: { fontFamily: F.medium, fontSize: 13, color: '#1F2433' },
  cTextOn: { fontFamily: F.bold, color: NAVY },
  search: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3E6EE', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 7, fontFamily: F.medium, fontSize: 13, color: '#1F2433', marginBottom: 6 },
  prev: { backgroundColor: '#F7F8FB', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 9, marginTop: 12 },
  prevLbl: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.5, color: MUTED, marginBottom: 2 },
  prevText: { fontFamily: F.bold, fontSize: 14, lineHeight: 19, color: NAVY },
  btn: { backgroundColor: PEACH, borderRadius: 12, paddingVertical: 11, alignItems: 'center', marginTop: 9, minHeight: 42, justifyContent: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
});

// 1.6.9x: Aramada mesaj bulunamayınca "Ne demek istiyordun?" kutusu. Yazılan metin karşı tarafa gitmez; ekibe öneri olur.
export function MsgSuggestBox({ lang, q, friendName, onSubmit }: { lang: Lang; q: string; friendName: string; onSubmit: (text: string) => Promise<string> }) {
  const tr = (lang as string) === 'tr';
  const [text, setText] = useState(q);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (!done) setText(q);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (done === 'ok')
    return (
      <View style={sb.box}>
        <Text style={sb.title}>{tr ? 'Önerin bize ulaştı 🙌' : 'We got your suggestion 🙌'}</Text>
        <Text style={sb.sub}>{tr ? 'Eklenince sana haber vereceğiz. Önerilerini Ben > Önerilerim\'de görebilirsin.' : "We'll let you know when it's added."}</Text>
      </View>
    );
  return (
    <View style={sb.box}>
      <Text style={sb.title}>{tr ? 'Ne demek istiyordun?' : 'What did you want to say?'}</Text>
      <Text style={sb.sub}>
        {tr ? `Yaz, ekleyelim. Bu yazı ${friendName}'e gitmez, sadece Şu An ekibine öneri olarak gelir.` : `Write it and we'll add it. This is not sent to ${friendName}, only to the Şu An team.`}
      </Text>
      <TextInput
        value={text}
        onChangeText={(v) => {
          setText(v.slice(0, 80));
          if (done) setDone(null);
        }}
        placeholder={tr ? 'Örn: Bugün moralim bozuk, sonra konuşalım mı?' : 'e.g. Feeling down today, talk later?'}
        placeholderTextColor="#8A93A6"
        style={sb.input}
        multiline
        maxLength={80}
      />
      <Text style={sb.lock}>{tr ? '🔒 Kimse görmez · çok istenenler herkese eklenir' : '🔒 Private · popular ones get added for everyone'}</Text>
      {done ? <Text style={sb.err}>{done}</Text> : null}
      <Pressable
        onPress={async () => {
          const v = text.trim();
          if (v.length < 3 || busy) return;
          setBusy(true);
          const r = await onSubmit(v);
          setBusy(false);
          setDone(r);
        }}
        disabled={busy || text.trim().length < 3}
        style={({ pressed }) => [st.btn, (busy || text.trim().length < 3) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        {busy ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={st.btnText}>{tr ? 'Önerimi gönder' : 'Send suggestion'}</Text>}
      </Pressable>
    </View>
  );
}

const sb = StyleSheet.create({
  box: { backgroundColor: '#FFF8F2', borderWidth: 1.5, borderColor: PEACH, borderRadius: 16, padding: 12, marginTop: 8 },
  title: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: MUTED, marginTop: 3 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3E6EE', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontFamily: F.medium, fontSize: 13.5, color: '#1F2433', marginTop: 8, minHeight: 48, textAlignVertical: 'top' },
  lock: { fontFamily: F.bold, fontSize: 11, color: '#1E8E5A', marginTop: 6 },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#B5651D', marginTop: 6 },
});
