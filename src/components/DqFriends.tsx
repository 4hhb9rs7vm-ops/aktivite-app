// 1.6.6f: Günün Sorusu sonucunda arkadaşların cevabı + tek dokunuşla hazır tepki (sohbete düşer).
// Sadece kendin cevapladıysan görünür (sıralama yok).
// 1.6.3z: hiç arkadaşın cevaplamadıysa "Arkadaşın ne cevap verirdi?" + WhatsApp'tan sor (davet bağlantısıyla).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { Avatar } from '@/components/QrSheet';
import { optionLabel, type DailyQuestion } from '@/lib/dailyQuestion';
import { sendFriendMsg } from '@/lib/friendMsgs';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import type { Lang } from '@/lib/i18n';

type Row = { id: string; name: string; option: string };
const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

export function DqFriends({
  question,
  myKey,
  lang,
  onAsk,
}: {
  question: DailyQuestion;
  myKey: string | null | undefined;
  lang: Lang;
  onAsk?: () => Promise<void> | void;
}) {
  const tr = (lang as string) !== 'en';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [st, setSt] = useState<Record<string, 'busy' | 'ok' | 'err'>>({});
  const [guesses, setGuesses] = useState<Record<string, string>>({}); // 1.6.9k: 21:00 öncesi tahminlerim
  const [asking, setAsking] = useState(false);
  const emptyLogged = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!(await ensureSession())) return;
        const { data } = await supabase.rpc('get_dq_friends', { p_question: question.id });
        if (!alive || !Array.isArray(data)) return;
        const list = (data as any[]).filter((r) => typeof r?.id === 'string').map((r) => ({ id: r.id, name: String(r.name ?? ''), option: String(r.option ?? '') }));
        setRows(list);
        if (list.length) track('dq_friends_view', { n: list.length });
        const g = await supabase.rpc('dq_my_guesses', { p_question: question.id });
        if (alive && g.data && typeof g.data === 'object') setGuesses(g.data as Record<string, string>);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [question.id]);

  if (!rows) return null;
  if (!rows.length) {
    if (!onAsk) return null;
    if (!emptyLogged.current) {
      emptyLogged.current = true;
      track('invite_cta_shown', { src: 'dq_empty' });
    }
    return (
      <View style={s.box}>
        <Text style={s.kick}>{tr ? 'ARKADAŞLARIN' : 'YOUR FRIENDS'}</Text>
        <View style={s.row}>
          <Text style={{ fontSize: 26 }}>🤔</Text>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={s.name}>{tr ? 'Arkadaşın ne cevap verirdi?' : 'What would your friend answer?'}</Text>
            <Text style={s.ans} numberOfLines={2}>
              {tr ? 'Soruyu ona gönder, aynı kulüpte misiniz görün.' : "Send them the question and see if you're in the same club."}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={async () => {
            if (asking) return;
            Haptics.selectionAsync().catch(() => {});
            setAsking(true);
            try {
              await onAsk();
            } finally {
              setAsking(false);
            }
          }}
          style={({ pressed }) => [s.wa, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          {asking ? <ActivityIndicator color="#ffffff" /> : <Text style={s.waText}>{tr ? "WhatsApp'tan sor" : 'Ask on WhatsApp'}</Text>}
        </Pressable>
      </View>
    );
  }

  async function react(r: Row, key: string) {
    if (st[r.id] === 'busy' || st[r.id] === 'ok') return;
    Haptics.selectionAsync().catch(() => {});
    setSt((c) => ({ ...c, [r.id]: 'busy' }));
    const res = await sendFriendMsg(r.id, key);
    track('dq_friend_react', { key, ok: res.ok });
    setSt((c) => ({ ...c, [r.id]: res.ok ? 'ok' : 'err' }));
  }

  const same = rows.filter((r) => r.option === myKey).length;
  return (
    <View style={s.box}>
      <Text style={s.kick}>
        {tr ? `ARKADAŞLARIN · ${rows.length}` : `YOUR FRIENDS · ${rows.length}`}
        {same ? (tr ? `  ·  ${same} kişi seninle aynı` : `  ·  ${same} same as you`) : ''}
      </Text>
      {rows.slice(0, 8).map((r) => {
        const opt = question.options.find((o) => o.key === r.option);
        const isSame = r.option === myKey;
        const state = st[r.id];
        return (
          <View key={r.id} style={s.row}>
            <Avatar name={r.name} uid={r.id} size={34} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.name} numberOfLines={1}>
                {r.name}
                {isSame ? <Text style={s.same}>{tr ? '  🤝 aynı' : '  🤝 same'}</Text> : null}
                {guesses[r.id] ? (
                  <Text style={s.same}>
                    {guesses[r.id] === r.option ? (tr ? '  🔮 tahminin tuttu' : '  🔮 you guessed it') : tr ? '  🔮 tutmadı' : '  🔮 missed'}
                  </Text>
                ) : null}
              </Text>
              <Text style={s.ans} numberOfLines={1}>
                {opt ? `“${optionLabel(opt, lang)}”` : ''}
              </Text>
            </View>
            {state === 'busy' ? (
              <ActivityIndicator color="#ffffff" />
            ) : state === 'ok' ? (
              <Text style={s.done}>{tr ? 'Gitti ✓' : 'Sent ✓'}</Text>
            ) : state === 'err' ? (
              <Text style={s.err}>{tr ? 'Şimdi olmadı' : 'Not now'}</Text>
            ) : isSame ? (
              <Pressable onPress={() => react(r, 'o_dq_same')} style={s.btn} accessibilityRole="button">
                <Text style={s.btnText}>🤝</Text>
              </Pressable>
            ) : (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Pressable onPress={() => react(r, 'o_dq_wow')} style={s.btn} accessibilityRole="button" accessibilityLabel={tr ? 'Bayıldım' : 'Love it'}>
                  <Text style={s.btnText}>😂</Text>
                </Pressable>
                <Pressable onPress={() => react(r, 'o_dq_talk')} style={s.btn} accessibilityRole="button" accessibilityLabel={tr ? 'Konuşalım' : "Let's talk"}>
                  <Text style={s.btnText}>🗣️</Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}
      <Text style={s.foot}>{tr ? 'Dokun, tepkin sohbetinize düşsün.' : 'Tap to send a reaction to your chat.'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 18, padding: 14, marginTop: 12, gap: 10 },
  kick: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 1, color: '#A5B4FC' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  same: { fontFamily: F.medium, fontSize: 12, color: '#86EFAC' },
  ans: { fontFamily: F.medium, fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  btn: { width: 38, height: 34, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17 },
  done: { fontFamily: F.bold, fontSize: 12.5, color: '#86EFAC' },
  err: { fontFamily: F.medium, fontSize: 12, color: 'rgba(255,255,255,0.6)' },
  foot: { fontFamily: F.medium, fontSize: 11.5, color: 'rgba(255,255,255,0.5)' },
  wa: { backgroundColor: '#25D366', borderRadius: 12, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', minHeight: 42 },
  waText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
});
