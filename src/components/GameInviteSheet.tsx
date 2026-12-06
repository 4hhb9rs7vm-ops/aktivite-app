// 1.6.9d: Oyun daveti, sohbeti beklemeden ekranın ortasında "Kabul et" kartı olarak açılır.
// - Davet bildirimine dokununca (bildirimde oyun bilgisi var)
// - Uygulama açıkken davet bildirimi gelince (anında, bildirim şeridine gerek kalmadan)
// Kart açılınca davet "görüldü" işaretlenir; davet eden "👀 gördü, geliyor…" görür.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { loadLang, type Lang } from '@/lib/i18n';
import { GAME_COLORS, GAME_META, markGameSeen, onGameInvite, respondGame, type GameInviteReq, type GameKind } from '@/lib/games';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { openTabFromNotification } from '@/lib/ask';
import { track } from '@/lib/analytics';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';

export function GameInviteHost() {
  const [req, setReq] = useState<GameInviteReq | null>(null);
  const [lang, setLang] = useState<Lang>('tr');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const shown = useRef(new Set<number>());

  useEffect(
    () =>
      onGameInvite((r) => {
        if (shown.current.has(r.id)) return; // aynı davet iki kez açılmasın
        shown.current.add(r.id);
        loadLang().then((l) => setLang((l ?? 'tr') as Lang)).catch(() => {});
        setNote(null);
        setBusy(false);
        setReq(r);
        markGameSeen(r.id).catch(() => {});
        track('game_invite_sheet', { act: 'show', src: r.src, kind: r.kind });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }),
    []
  );

  if (!req) return null;
  const tr = (lang as string) === 'tr';
  const kind = (GAME_META[req.kind as GameKind] ? req.kind : 'rps') as GameKind;
  const meta = GAME_META[kind];
  const color = GAME_COLORS[kind];
  const name = req.name || (tr ? 'Bir arkadaşın' : 'A friend');

  async function accept() {
    if (!req || busy) return;
    setBusy(true);
    const r = await respondGame(req.id, true);
    setBusy(false);
    track('game_invite_sheet', { act: r.ok ? 'accept' : 'fail', src: req.src });
    if (!r.ok) {
      setNote(r.error === 'gone' ? (tr ? 'Bu davet artık geçerli değil.' : 'This invite is no longer valid.') : tr ? 'Olmadı, sohbetten tekrar dene.' : 'Could not start, try from the chat.');
      return;
    }
    const f = req.friend;
    setReq(null);
    openChatFromNotification(f);
    openTabFromNotification('inbox');
  }

  function later() {
    if (!req) return;
    track('game_invite_sheet', { act: 'later', src: req.src });
    const f = req.friend;
    setReq(null);
    // Daveti reddetmez; sohbette kart duruyor
    if (req.src === 'tap') {
      openChatFromNotification(f);
      openTabFromNotification('inbox');
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={later} statusBarTranslucent>
      <View style={s.backdrop}>
        <View style={s.card}>
          <View style={[s.band, { backgroundColor: color }]}>
            <Text style={s.emoji}>{meta.emoji}</Text>
          </View>
          <Text style={s.title}>{tr ? `${name} seni ${meta.tr} oynamaya çağırıyor!` : `${name} invited you to ${meta.en}!`}</Text>
          <Text style={s.sub}>{tr ? 'Şimdi kabul edersen oyun hemen başlar 🎮' : 'Accept now and the game starts right away 🎮'}</Text>
          {note ? <Text style={s.note}>{note}</Text> : null}
          <Pressable onPress={accept} disabled={busy} style={({ pressed }) => [s.btn, { backgroundColor: color }, pressed && { opacity: 0.9 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? '🎮 Kabul et' : '🎮 Accept'}</Text>}
          </Pressable>
          <Pressable onPress={later} hitSlop={8} accessibilityRole="button">
            <Text style={s.later}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#ffffff', borderRadius: 26, overflow: 'hidden', paddingBottom: 18, alignItems: 'center' },
  band: { alignSelf: 'stretch', paddingVertical: 22, alignItems: 'center' },
  emoji: { fontSize: 44 },
  title: { fontFamily: F.bold, fontSize: 19, color: NAVY, textAlign: 'center', marginTop: 16, paddingHorizontal: 18, lineHeight: 25 },
  sub: { fontFamily: F.medium, fontSize: 14, color: '#5B6078', textAlign: 'center', marginTop: 6, paddingHorizontal: 18 },
  note: { fontFamily: F.medium, fontSize: 13, color: '#B91C1C', textAlign: 'center', marginTop: 8 },
  btn: { alignSelf: 'stretch', marginHorizontal: 18, marginTop: 16, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 16, color: '#ffffff' },
  later: { fontFamily: F.bold, fontSize: 14, color: '#7A7F94', marginTop: 12 },
});
