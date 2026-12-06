// 1.6.4x: Açık davet. Bu anda son 24 saatte arkadaşlık teklifi gönderen biri varsa sonuç ekranında çıkar.
// "Arkadaş ol" = hemen arkadaş (teklif sahibine bildirim gider). Teklif sahibi hakkında hiçbir bilgi gösterilmez.
// Ölçüm: invite_ask_shown / invite_ask_answer, source: 'open'.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { answerOpenInvite, getOpenInvite, type OpenInvite } from '@/lib/friends';
import { track } from '@/lib/analytics';
import { resetOpenSeen, setFriendAsk } from '@/lib/firstVisit';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';

const OCC: Record<string, { tr: string; en: string }> = {
  student: { tr: 'Öğrenci', en: 'Student' },
  uni: { tr: 'Üniversite öğrencisi', en: 'University student' },
  worker: { tr: 'Çalışan', en: 'Working' },
  both: { tr: 'Çalışan öğrenci', en: 'Working student' },
  home: { tr: 'Evdeki biri', en: 'At home' },
};

const TEXT = {
  tr: {
    kick: '👀 SENİNLE ARKADAŞ OLMAK İSTİYOR',
    title: (a: string) => `“${a}” anını seçen biri arkadaş arıyor`,
    meta: (parts: string[], time: string) => [...parts, `bugün ${time}'de teklif gönderdi`].join(' · '),
    yes: '🤝 Arkadaş ol',
    no: 'Geç',
    note: 'Evet dersen hemen arkadaş olursunuz; birbirinizin anlarını görür, hazır mesajlarla yazışırsınız. İstediğin zaman çıkarabilirsin.',
    matched: (n: string | null) => (n ? `🎉 ${n} ile artık arkadaşsınız. Mesajlar'dan bir selam ver 👋` : '🎉 Artık arkadaşsınız.'),
    gone: 'Bu teklif artık geçerli değil.',
    limit: 'Arkadaş sınırına ulaşıldı.',
    err: 'Bağlantı yok, biraz sonra tekrar dene.',
  },
  en: {
    kick: '👀 WANTS TO BE FRIENDS',
    title: (a: string) => `Someone who picked “${a}” is looking for friends`,
    meta: (parts: string[], time: string) => [...parts, `offered today at ${time}`].join(' · '),
    yes: '🤝 Be friends',
    no: 'Skip',
    note: "Say yes and you're friends right away; you'll see each other's moments and can send ready-made messages.",
    matched: (n: string | null) => (n ? `🎉 You and ${n} are now friends. Say hi from Messages 👋` : "🎉 You're now friends."),
    gone: 'This offer is no longer available.',
    limit: 'Friend limit reached.',
    err: 'No connection, try again a bit later.',
  },
};

function clock(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function OpenInviteCard({
  activityId,
  activityName,
  lang,
  style,
}: {
  activityId: string;
  activityName: string; // anın adı: "Kitap okuyorum"
  lang: Lang;
  style?: StyleProp<ViewStyle>;
}) {
  const tr = (lang as string) === 'tr';
  const tx = tr ? TEXT.tr : TEXT.en;
  const [inv, setInv] = useState<OpenInvite | null>(null);
  const [st, setSt] = useState<'ask' | 'done' | 'msg'>('ask');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [profile, setProfile] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    setInv(null);
    setSt('ask');
    resetOpenSeen();
    getOpenInvite(activityId).then((v) => {
      if (!alive.current || !v) return;
      setInv(v);
      track('invite_ask_shown', { source: 'open', activity: activityId });
    });
    return () => {
      alive.current = false;
    };
  }, [activityId]);

  // 1.6.6p: ilk gün oyun teklifi bu kart cevaplanana kadar bekler; açık davet varsa "İlk arkadaşını bul" gizlenir
  useEffect(() => {
    setFriendAsk('open', !!inv && st === 'ask' && !profile);
  }, [inv, st, profile]);
  useEffect(() => () => setFriendAsk('open', false), []);

  async function answer(yes: boolean) {
    if (!inv || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const r = await answerOpenInvite(inv.event, yes);
    setBusy(false);
    if (!alive.current) return;
    track('invite_ask_answer', { source: 'open', yes, result: r.ok ? 'matched' : r.error });
    if (!yes) {
      setInv(null);
      return;
    }
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMsg(tx.matched(r.name));
      setSt('done');
      return;
    }
    if (r.error === 'profile') {
      setProfile(true);
      return;
    }
    setMsg(r.error === 'gone' || r.error === 'already' ? tx.gone : r.error === 'limit' ? tx.limit : tx.err);
    setSt('msg');
  }

  if (!inv) return null;

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tx.kick}</Text>
      {st === 'ask' ? (
        <>
          <Text style={styles.title}>{tx.title(activityName)}</Text>
          <View style={styles.btns}>
            <Pressable onPress={() => answer(true)} disabled={busy} style={({ pressed }) => [styles.yes, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.yesText}>{tx.yes}</Text>}
            </Pressable>
            <Pressable onPress={() => answer(false)} disabled={busy} style={({ pressed }) => [styles.no, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={styles.noText}>{tx.no}</Text>
            </Pressable>
          </View>
          <Text style={styles.note}>{tx.note}</Text>
        </>
      ) : (
        <>
          <Text style={st === 'done' ? styles.ok : styles.warn}>{msg}</Text>
          {/* 1.6.5g: arkadaş olunca bildirim izni (önizlemeli) */}
          {st === 'done' ? (
            <NotifNudge
              id={`open-invite:${inv.event}`}
              source="friend"
              lang={lang}
              title={tr ? 'Yeni arkadaşın sana yazınca ya da ne yaptığını sorunca haber verelim mi?' : 'Should we let you know when your new friend writes or asks what you are up to?'}
              preview={tr ? '👋 Selam! Şu an ne yapıyorsun?' : '👋 Hi! What are you up to?'}
              okText={tr ? '🔔 Tamam, haber vereceğiz' : "🔔 OK, we'll let you know"}
              style={{ marginTop: 10 }}
            />
          ) : null}
        </>
      )}
      <FriendProfileSheet
        visible={profile}
        lang={lang}
        onClose={(saved) => {
          setProfile(false);
          if (saved) setTimeout(() => answer(true), 250);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFF4EA', borderRadius: 22, borderWidth: 2, borderColor: PEACH, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  title: { fontFamily: F.bold, fontSize: 16.5, lineHeight: 22, color: NAVY, marginTop: 6 },
  meta: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#5D6478', marginTop: 4 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 12 },
  yes: { flex: 1, backgroundColor: NAVY, borderRadius: 14, paddingVertical: 12, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
  yesText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  no: { flex: 1, backgroundColor: '#ffffff', borderRadius: 14, paddingVertical: 12, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
  noText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  note: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, marginTop: 9 },
  ok: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#1E8E5A', backgroundColor: '#E8F6EE', borderRadius: 14, padding: 12, marginTop: 10, overflow: 'hidden' },
  warn: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#B5651D', marginTop: 10 },
});
