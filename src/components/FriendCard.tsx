// 1.6.9z: Arkadaş kartı. Sohbet başlığına ya da listede avatara dokununca açılır.
// Yalnızca ikinize özel bilgiler: ne zamandır arkadaşsınız, nasıl tanıştınız, aranızdaki oyun skoru, sohbetiniz.
// Kişinin kendisinden yalnızca: şu anki anı (ya da son an seçtiği gün) ve paylaştıysa şehri.
// Yaş, cinsiyet, meslek, arkadaş sayısı, an oranları gösterilmez.
import { useEffect, useState } from 'react';
import type { ComponentType } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Lang } from '@/lib/i18n';
import type { Friend } from '@/lib/friends';
import { Avatar } from '@/components/QrSheet';
import { getFriendCard } from '@/lib/share';
import { getGames } from '@/lib/games';
import { getFriendsMedia, mediaLine } from '@/lib/media';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#6B6F7B';
const PURPLE = '#7C3AED';

type Info = { name: string; Icon: ComponentType<{ size?: number; color?: string; weight?: any }>; fg: string } | null;
type Bond = { sinceDays: number; via: string; lastPickDays: number | null; msgsToday: number; chatDays: number };

async function getBond(friendId: string): Promise<Bond | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data } = await supabase.rpc('get_friend_bond', { p_friend: friendId });
    if (!data || data.error) return null;
    return {
      sinceDays: Number(data.since_days) || 0,
      via: String(data.via ?? 'invite'),
      lastPickDays: typeof data.last_pick_days === 'number' ? data.last_pick_days : null,
      msgsToday: Number(data.msgs_today) || 0,
      chatDays: Number(data.chat_days) || 0,
    };
  } catch {
    return null;
  }
}

export function FriendCard({
  friend,
  lang,
  activityInfo,
  onClose,
  onMessage,
  onPlay,
  onAsk,
}: {
  friend: Friend | null;
  lang: Lang;
  activityInfo: (id: string) => Info;
  onClose: () => void;
  onMessage?: () => void;
  onPlay?: () => void;
  onAsk?: () => void; // yalnızca arkadaşın anı yokken gösterilir
}) {
  const tr = (lang as string) === 'tr';
  const [bond, setBond] = useState<Bond | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [score, setScore] = useState<{ me: number; them: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [media, setMedia] = useState<{ text: string; same: string | null } | null>(null); // 1.6.9z: izlediği / dinlediği (paylaştıysa)

  useEffect(() => {
    if (!friend) return;
    let on = true;
    setBond(null);
    setCity(null);
    setScore(null);
    setMedia(null);
    setLoading(true);
    getFriendsMedia().then((m) => on && setMedia(mediaLine(m, friend.id, tr)));
    track('friend_card', {});
    Promise.all([getBond(friend.id), getFriendCard(friend.id), friend.official ? Promise.resolve(null) : getGames(friend.id)]).then(([b, c, g]) => {
      if (!on) return;
      setBond(b);
      setCity(c?.city ?? null);
      if (g) {
        let me = 0;
        let them = 0;
        Object.values(g.scores).forEach((x) => {
          me += x?.me ?? 0;
          them += x?.them ?? 0;
        });
        setScore(me + them > 0 ? { me, them } : null);
      }
      setLoading(false);
    });
    return () => {
      on = false;
    };
  }, [friend?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!friend) return null;
  const f = friend;
  const info = f.activityId ? activityInfo(f.activityId) : null;
  const days = (n: number) => (n <= 0 ? (tr ? 'bugün' : 'today') : n === 1 ? (tr ? 'dün' : 'yesterday') : tr ? `${n} gün önce` : `${n} days ago`);
  const viaText = (v: string): string => {
    if (v === 'similar') return tr ? "👥 Sana benzeyenler'den tanıştınız" : 'Met via People like you';
    if (v === 'game') return tr ? '🎮 Rastgele oyunda tanıştınız' : 'Met in a random game';
    if (v === 'oknok') return tr ? '👍 OK/NOK\'ta tanıştınız' : 'Met on OK/NOK';
    if (v === 'invite') return tr ? '🔗 Davetle tanıştınız' : 'Met by invite';
    const a = activityInfo(v);
    return a ? (tr ? `Aynı anda tanıştınız: ${a.name}` : `Met while: ${a.name}`) : tr ? 'Aynı anı seçerek tanıştınız' : 'Met by picking the same moment';
  };
  const sinceText = (n: number) => (n <= 0 ? (tr ? 'Bugün arkadaş oldunuz' : 'Friends since today') : tr ? `${n} gündür arkadaşsınız` : `Friends for ${n} days`);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,42,82,0.35)' }} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.grab} />
        <View style={{ alignItems: 'center' }}>
          <Avatar name={f.name} uid={f.id} size={76} />
          <Text style={s.name} numberOfLines={1}>
            {f.name}
            {f.official ? <Text style={s.official}>{tr ? '  ✓ resmi' : '  ✓ official'}</Text> : null}
          </Text>
          {city ? <Text style={s.meta}>📍 {city}</Text> : null}
        </View>

        <View style={s.now}>
          {info ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <info.Icon size={16} color={info.fg} weight="duotone" />
              <Text style={s.nowText} numberOfLines={2}>
                {tr ? `Şu an: ${info.name}` : `Now: ${info.name}`}
              </Text>
            </View>
          ) : f.moodHidden ? (
            <Text style={s.nowText}>{tr ? 'Şu an anını kendine sakladı 🤫' : 'Keeping the moment private 🤫'}</Text>
          ) : (
            <Text style={s.nowText}>
              {bond && bond.lastPickDays !== null
                ? tr
                  ? `Son an seçtiği gün: ${days(bond.lastPickDays)}`
                  : `Last moment: ${days(bond.lastPickDays)}`
                : tr
                  ? 'Şu an bir an seçmemiş'
                  : 'No moment right now'}
            </Text>
          )}
          {media ? (
            <Text style={s.mediaText} numberOfLines={2}>
              {media.text}
              {media.same ? <Text style={s.mediaSame}>{`  ${media.same}`}</Text> : null}
            </Text>
          ) : null}
        </View>

        {loading ? (
          <ActivityIndicator color={NAVY} style={{ marginVertical: 16 }} />
        ) : bond && !f.official ? (
          <View style={s.grid}>
            <View style={s.box}>
              <Text style={s.boxKick}>{tr ? 'ARKADAŞLIĞINIZ' : 'FRIENDSHIP'}</Text>
              <Text style={s.boxText}>{sinceText(bond.sinceDays)}</Text>
              <Text style={s.boxSub}>{viaText(bond.via)}</Text>
            </View>
            <View style={s.box}>
              <Text style={s.boxKick}>{tr ? 'SOHBETİNİZ' : 'YOUR CHAT'}</Text>
              <Text style={s.boxText}>{bond.msgsToday ? (tr ? `Bugün ${bond.msgsToday} mesaj` : `${bond.msgsToday} messages today`) : tr ? 'Bugün henüz yazışmadınız' : 'No messages today'}</Text>
              {bond.chatDays >= 2 ? <Text style={s.boxSub}>{tr ? `🔥 ${bond.chatDays} gündür konuşuyorsunuz` : `🔥 ${bond.chatDays}-day chat streak`}</Text> : null}
            </View>
            {score ? (
              <View style={[s.box, { flexBasis: '100%' }]}>
                <Text style={s.boxKick}>{tr ? 'ARANIZDAKİ OYUNLAR' : 'YOUR GAMES'}</Text>
                <Text style={s.boxText}>
                  {tr ? `Sen ${score.me} – ${score.them} ${f.name}` : `You ${score.me} – ${score.them} ${f.name}`}
                  {score.me > score.them ? (tr ? ' · öndesin 😎' : ' · you lead 😎') : score.me < score.them ? (tr ? ' · rövanş zamanı 😄' : ' · rematch time 😄') : tr ? ' · berabere' : ' · tied'}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={s.acts}>
          {onMessage ? (
            <Pressable onPress={onMessage} style={({ pressed }) => [s.act, { backgroundColor: PEACH }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={[s.actText, { color: NAVY }]}>💬 {tr ? 'Mesaj' : 'Message'}</Text>
            </Pressable>
          ) : null}
          {onPlay && !f.official ? (
            <Pressable onPress={onPlay} style={({ pressed }) => [s.act, { backgroundColor: PURPLE }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={[s.actText, { color: '#FFFFFF' }]}>🎮 {tr ? 'Oyna' : 'Play'}</Text>
            </Pressable>
          ) : null}
          {onAsk && !f.activityId && !f.moodHidden && !f.official ? (
            <Pressable onPress={onAsk} style={({ pressed }) => [s.act, { backgroundColor: '#F2F4F8' }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={[s.actText, { color: NAVY }]}>👀 {tr ? 'Sor' : 'Ask'}</Text>
            </Pressable>
          ) : null}
        </View>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
          <Text style={s.close}>{tr ? 'Kapat' : 'Close'}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 30 },
  grab: { width: 40, height: 4, borderRadius: 4, backgroundColor: '#D9DCE4', alignSelf: 'center', marginBottom: 12 },
  name: { fontFamily: F.bold, fontSize: 19, color: NAVY, marginTop: 8 },
  official: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  meta: { fontFamily: F.medium, fontSize: 13, color: MUTED, marginTop: 3 },
  now: { backgroundColor: '#F7F8FB', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 11, marginTop: 14 },
  nowText: { fontFamily: F.bold, fontSize: 14, lineHeight: 19, color: NAVY, flexShrink: 1 },
  mediaText: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#3B4152', marginTop: 5 },
  mediaSame: { fontFamily: F.bold, color: '#1E8E5A' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  box: { flexGrow: 1, flexBasis: '45%', backgroundColor: '#F7F8FB', borderRadius: 14, padding: 11 },
  boxKick: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.5, color: '#B5651D' },
  boxText: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 18, color: NAVY, marginTop: 4 },
  boxSub: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: MUTED, marginTop: 3 },
  acts: { flexDirection: 'row', gap: 8, marginTop: 14 },
  act: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  actText: { fontFamily: F.bold, fontSize: 13.5 },
  close: { fontFamily: F.medium, fontSize: 13.5, color: MUTED, textAlign: 'center', marginTop: 14 },
});
