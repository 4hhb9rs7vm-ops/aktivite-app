// 164f: Hediye et. Arkadaşın anına uygun sembolik hediyeler (okuyana kitap, müzik dinleyene albüm…).
// Günde 1 ücretsiz hediye (ekip hesabı sınırsız). Hediye sohbete kart olarak düşer; mesaj hakkından sayılmaz.
// Kimin kaç hediye aldığı hiçbir yerde gösterilmez.
// 164h: albüm / konser bileti sanatçı, film hediyesi film-dizi adı seçilerek gider; ad hediyenin üstünde yazar.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { GIFT_MEDIA, getGiftLeft, giftName, giftsFor, loadFmsgCatalog, sendGift, type FmsgDef } from '@/lib/friendMsgs';
import { MediaPicker } from '@/components/MediaPicker';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#6B7280';

export type GiftSrc = 'row' | 'chat' | 'turn';

export function GiftSheet({
  visible,
  lang,
  friendId,
  friendName,
  activityId,
  activityLabel,
  src,
  onClose,
  onSent,
  onFail,
}: {
  visible: boolean;
  lang: Lang;
  friendId: string;
  friendName: string;
  activityId: string | null;
  activityLabel: string | null;
  src: GiftSrc;
  onClose: () => void;
  onSent?: (key: string) => void;
  onFail?: (error: string) => void; // 164f: satır "Sohbet kapalı" gibi durumları hatırlasın
}) {
  const tr = (lang as string) === 'tr';
  const [gifts, setGifts] = useState<FmsgDef[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState<FmsgDef | null>(null);
  const pop = useRef(new Animated.Value(0)).current;
  const [pickFor, setPickFor] = useState<FmsgDef | null>(null); // 164h: isim seçilecek hediye

  useEffect(() => {
    if (!visible) return;
    setDone(null);
    setMsg(null);
    setBusy(false);
    let on = true;
    (async () => {
      const [cat, l] = await Promise.all([loadFmsgCatalog(), getGiftLeft()]);
      if (!on) return;
      const g = giftsFor(cat, activityId);
      setGifts(g);
      setSel(g[0]?.key ?? null);
      setLeft(l);
      track('gift_open', { src, a: activityId, n: g.length, left: l });
    })();
    return () => {
      on = false;
    };
  }, [visible, activityId, src]);

  useEffect(() => {
    if (!done) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
    const t = setTimeout(onClose, 1500);
    return () => clearTimeout(t);
  }, [done]);

  const out = left !== null && left <= 0;

  function send() {
    const d = gifts?.find((x) => x.key === sel);
    if (!d || busy || out) return;
    if (GIFT_MEDIA[d.key]) {
      // önce sanatçı / film adı seçilir, seçilince gönderilir
      Haptics.selectionAsync().catch(() => {});
      setPickFor(d);
      return;
    }
    sendWith(d, null);
  }

  async function sendWith(d: FmsgDef, media: string | null) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(true);
    setMsg(null);
    const r = await sendGift(friendId, d.key, media);
    setBusy(false);
    track('gift_send', { ok: r.ok, error: r.ok ? null : r.error, key: d.key, a: activityId, src, media: !!media });
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setLeft((l) => (l === null ? l : Math.max(0, l - 1)));
      setDone(d);
      onSent?.(d.key);
      return;
    }
    setMsg(
      r.error === 'gift_limit'
        ? tr
          ? 'Bugünkü hediye hakkını kullandın. Yarın yine hediye edebilirsin 🎁'
          : "You've used today's gift. You can send another tomorrow 🎁"
        : r.error === 'need_moment'
          ? tr
            ? 'Hediye etmek için önce kendi anını seç.'
            : 'Pick your own moment first to send a gift.'
          : r.error === 'not_now'
            ? tr
              ? `${friendName} anını değiştirmiş, bu hediye artık uymuyor.`
              : `${friendName} changed their moment; this gift no longer fits.`
            : r.error === 'bad_media'
              ? tr
                ? 'Bu isim seçilemedi, başka birini dene.'
                : "Couldn't use that name, try another."
              : r.error === 'closed' || r.error === 'you_closed'
              ? tr
                ? 'Sohbet kapalı.'
                : 'Chat is closed.'
              : tr
                ? 'Gönderilemedi, tekrar dene.'
                : "Couldn't send, try again.",
    );
    if (r.error === 'gift_limit') setLeft(0);
    onFail?.(r.error);
  }

  const cur = gifts?.find((x) => x.key === sel) ?? null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={s.bg} onPress={onClose} accessibilityLabel={tr ? 'Kapat' : 'Close'} />
      <View style={s.sheet}>
        <View style={s.grab} />
        {done ? (
          <View style={s.doneWrap}>
            <Animated.Text style={[s.doneEmoji, { transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }]}>
              {done.emoji}
            </Animated.Text>
            <Text style={s.title}>{tr ? 'Hediyen gitti!' : 'Gift sent!'}</Text>
            <Text style={s.sub}>{tr ? `${friendName} sohbette görecek 🙂` : `${friendName} will see it in your chat 🙂`}</Text>
          </View>
        ) : gifts === null ? (
          <View style={s.loading}>
            <ActivityIndicator color={NAVY} />
          </View>
        ) : gifts.length === 0 ? (
          <View style={s.doneWrap}>
            <Text style={s.doneEmoji}>🎁</Text>
            <Text style={s.title}>{tr ? 'Şu an hediye yok' : 'No gifts right now'}</Text>
            <Text style={s.sub}>
              {tr ? `${friendName} yeni bir an seçince ona uygun hediye gönderebilirsin.` : `When ${friendName} picks a new moment, you can send a fitting gift.`}
            </Text>
            <Pressable onPress={onClose} style={({ pressed }) => [s.btn, { marginTop: 16, alignSelf: 'stretch' }, pressed && { opacity: 0.85 }]}>
              <Text style={s.btnText}>{tr ? 'Tamam' : 'OK'}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={s.big}>{cur?.emoji ?? '🎁'}</Text>
            {/* isim ekine göre "'e/'ya" çekimi yapılmasın diye: başlık sabit, isim alt satırda */}
            <Text style={s.title} numberOfLines={1}>
              {tr ? 'Hediye et' : 'Send a gift'}
            </Text>
            <Text style={s.sub} numberOfLines={1}>
              {activityLabel ? `${friendName} · ${activityLabel}` : friendName}
            </Text>
            <View style={s.grid}>
              {gifts.slice(0, 6).map((g) => {
                const on = g.key === sel;
                return (
                  <Pressable
                    key={g.key}
                    onPress={() => {
                      Haptics.selectionAsync().catch(() => {});
                      setSel(g.key);
                    }}
                    style={({ pressed }) => [s.opt, on && s.optOn, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={s.optEmoji}>{g.emoji}</Text>
                    <Text style={s.optText} numberOfLines={2}>
                      {giftName(g, tr)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {msg ? <Text style={s.err}>{msg}</Text> : null}
            <Pressable
              onPress={send}
              disabled={busy || out || !cur}
              style={({ pressed }) => [s.btn, (out || !cur) && s.btnOff, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={s.btnText}>
                  {cur && GIFT_MEDIA[cur.key]
                    ? GIFT_MEDIA[cur.key] === 'music'
                      ? tr
                        ? 'Sanatçı seç ve hediye et'
                        : 'Pick an artist & send'
                      : tr
                        ? 'Film / dizi seç ve hediye et'
                        : 'Pick a film / show & send'
                    : tr
                      ? 'Hediye et'
                      : 'Send gift'}
                </Text>
              )}
            </Pressable>
            <Text style={[s.free, out && { color: '#B45309' }]}>
              {out
                ? tr
                  ? 'Bugünkü hediye hakkını kullandın. Yarın yine 🎁'
                  : "Today's gift is used. More tomorrow 🎁"
                : left !== null && left > 1
                  ? tr
                    ? 'Sınırsız hediye (ekip)'
                    : 'Unlimited gifts (team)'
                  : tr
                    ? 'Bugün 1 ücretsiz hediye hakkın var'
                    : 'You have 1 free gift today'}
            </Text>
          </>
        )}
      </View>
      <MediaPicker
        visible={!!pickFor}
        lang={lang}
        initial={pickFor ? GIFT_MEDIA[pickFor.key] ?? 'music' : 'music'}
        onClose={() => setPickFor(null)}
        onPick={(key) => {
          const d = pickFor;
          setPickFor(null);
          if (!d) return;
          const want = GIFT_MEDIA[d.key] === 'music' ? 'm:a:' : 'm:t:';
          if (!key.startsWith(want)) {
            setMsg(GIFT_MEDIA[d.key] === 'music' ? (tr ? 'Albüm için bir sanatçı seç.' : 'Pick an artist for the album.') : tr ? 'Film / dizi seç.' : 'Pick a film or show.');
            return;
          }
          sendWith(d, key);
        }}
      />
    </Modal>
  );
}

const s = StyleSheet.create({
  bg: { flex: 1, backgroundColor: 'rgba(15,42,82,0.38)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 34 },
  grab: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#D9DEE7', alignSelf: 'center', marginBottom: 10 },
  loading: { height: 220, alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 50, textAlign: 'center', marginVertical: 2 },
  title: { fontFamily: F.bold, fontSize: 18, color: NAVY, textAlign: 'center' },
  sub: { fontFamily: F.regular, fontSize: 13, color: MUTED, textAlign: 'center', marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14, marginBottom: 12 },
  opt: { width: '31.5%', borderWidth: 1, borderColor: '#E6E8EF', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 4, alignItems: 'center' },
  optOn: { borderWidth: 2, borderColor: NAVY, backgroundColor: '#F3F5FA' },
  optEmoji: { fontSize: 26, marginBottom: 3 },
  optText: { fontFamily: F.bold, fontSize: 12, color: NAVY, textAlign: 'center' },
  err: { fontFamily: F.medium, fontSize: 12.5, color: '#B45309', textAlign: 'center', marginBottom: 8 },
  btn: { backgroundColor: NAVY, borderRadius: 14, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  btnOff: { backgroundColor: '#9CA3AF' },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  free: { fontFamily: F.bold, fontSize: 12, color: '#166534', textAlign: 'center', marginTop: 8 },
  doneWrap: { alignItems: 'center', paddingVertical: 18 },
  doneEmoji: { fontSize: 64, marginBottom: 6 },
});
