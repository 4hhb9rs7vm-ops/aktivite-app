// 1.6.8d: "Müzik dinliyorum": Ne dinliyorsun? Tür (zorunlu tek seçim) + istersen sanatçı (kapalı liste, Wikidata).
// Şarkı adı yok (argo/müstehcen ad riski). Aynı türü / sanatçıyı bugün seçenlerin sayısı gösterilir.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import { SearchBox } from '@/components/SearchBox';
import { dropFriendsMedia, getMediaShare, searchArtistsLive, setMediaShare } from '@/lib/media';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#6B7280';
const ACCENT = '#4F46E5';
const PEACH = '#F4B88A';

export const LISTEN_ACTS = ['music'];

type Genre = { key: string; emoji: string; tr: string; en: string; n: number };
type Box = {
  genres: Genre[];
  mine: { genre: string; qid: string | null; artist: string | null; gn: number; an: number } | null;
  top: { qid: string; name: string; n: number }[];
  team: boolean;
};

async function rpc(fn: string, args?: Record<string, unknown>): Promise<any> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc(fn, args);
    return error ? null : data;
  } catch {
    return null;
  }
}

export function ListenCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [box, setBox] = useState<Box | null>(null);
  const [open, setOpen] = useState(false);
  const [genre, setGenre] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ qid: string; name: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [share, setShare] = useState(true); // 1.6.8f: arkadaşların görsün
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load() {
    const d = await rpc('get_listen_box');
    if (!d) return;
    setBox({ genres: Array.isArray(d.genres) ? d.genres : [], mine: d.mine ?? null, top: Array.isArray(d.top) ? d.top : [], team: d.team === true });
    if (d.mine?.genre) setGenre(d.mine.genre);
  }
  useEffect(() => {
    load();
    getMediaShare().then(setShare).catch(() => {});
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const v = q.trim();
    if (v.length < 2) {
      setRes(null);
      return;
    }
    timer.current = setTimeout(async () => {
      const d = await searchArtistsLive(v); // 1.7.0b: liste + Deezer
      setRes(d);
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  async function save(g: string, qid: string | null) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const d = await rpc('pick_listen', { p_genre: g, p_qid: qid, p_share: share });
    dropFriendsMedia();
    setBusy(false);
    if (!d?.ok) return;
    track('listen_pick', { genre: g, artist: !!qid });
    setQ('');
    setRes(null);
    setOpen(false);
    load();
  }

  async function hide(qid: string) {
    const d = await rpc('hide_artist', { p_qid: qid });
    if (d?.ok) load();
  }

  if (!box || !box.genres.length) return null;
  const gOf = (k: string | null) => box.genres.find((g) => g.key === k) ?? null;

  // Seçtiyse: tek satır özet
  if (box.mine && !open) {
    const g = gOf(box.mine.genre);
    const others = Math.max(0, (box.mine.artist ? box.mine.an : box.mine.gn) - 1);
    return (
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [styles.line, style, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={styles.lineText} numberOfLines={2}>
          {g?.emoji} <Text style={styles.b}>{[tr ? g?.tr : g?.en, box.mine.artist].filter(Boolean).join(' · ')}</Text>
          {others > 0 ? (tr ? `  ·  bugün ${others} kişi daha` : `  ·  ${others} more today`) : ''}
        </Text>
        <Text style={styles.lineGo}>{tr ? 'Değiştir' : 'Change'}</Text>
      </Pressable>
    );
  }

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} style={({ pressed }) => [styles.line, style, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={styles.lineText}>
          🎧 <Text style={styles.b}>{tr ? 'Ne dinliyorsun?' : 'What are you listening to?'}</Text>
          {tr ? ' Aynı şeyi dinleyenleri gör' : ' See who listens to the same'}
        </Text>
        <Text style={styles.lineGo}>{tr ? 'Seç ›' : 'Pick ›'}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tr ? 'NE DİNLİYORSUN?' : 'WHAT ARE YOU LISTENING TO?'}</Text>
      <View style={styles.chips}>
        {box.genres.map((g) => (
          <Pressable
            key={g.key}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              setGenre(g.key);
            }}
            style={[styles.chip, genre === g.key && styles.chipOn]}
            accessibilityRole="button"
          >
            <Text style={styles.chipText}>
              {g.emoji} {tr ? g.tr : g.en}
              {g.n > 0 ? <Text style={styles.chipN}>{` ${g.n}`}</Text> : null}
            </Text>
          </Pressable>
        ))}
      </View>
      {genre ? (
        <>
          <Text style={[styles.kick, { marginTop: 14 }]}>{tr ? 'SANATÇI (İSTERSEN)' : 'ARTIST (OPTIONAL)'}</Text>
          <View style={{ marginTop: 8 }}>
            <SearchBox value={q} onChange={setQ} placeholder={tr ? 'Sanatçı ya da grup ara' : 'Search an artist or band'} />
          </View>
          {res && !res.length ? <Text style={styles.empty}>{tr ? 'Bulunamadı. Sadece türle devam edebilirsin.' : 'Not found. You can continue with the genre.'}</Text> : null}
          {(res ?? []).map((a) => (
            <Pressable key={a.qid} onPress={() => save(genre, a.qid)} disabled={busy} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]} accessibilityRole="button">
              <Text style={styles.rowText}>🎤 {a.name}</Text>
            </Pressable>
          ))}
          {!q && box.top.length ? (
            <View style={styles.chips}>
              {box.top.map((t) => (
                <View key={t.qid} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Pressable onPress={() => save(genre, t.qid)} disabled={busy} style={styles.chip} accessibilityRole="button">
                    <Text style={styles.chipText} numberOfLines={1}>
                      🎤 {t.name} · {t.n}
                    </Text>
                  </Pressable>
                  {box.team ? (
                    <Pressable onPress={() => hide(t.qid)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Gizle">
                      <Text style={{ fontSize: 16, marginLeft: 4 }}>🙈</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          <Pressable onPress={() => save(genre, null)} disabled={busy} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.9 }]} accessibilityRole="button">
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.btnText}>{tr ? `Sadece "${gOf(genre)?.tr}" olarak kaydet` : `Save as "${gOf(genre)?.en}"`}</Text>}
          </Pressable>
        </>
      ) : null}
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          const v = !share;
          setShare(v);
          setMediaShare(v);
                  }}
        hitSlop={8}
        style={styles.shareRow}
        accessibilityRole="switch"
        accessibilityState={{ checked: share }}
      >
        <View style={[styles.shareBox, share && styles.shareBoxOn]}>{share ? <Text style={styles.shareTick}>✓</Text> : null}</View>
        <Text style={styles.shareText}>{tr ? '👁 Arkadaşların görsün' : '👁 Friends can see'}</Text>
      </Pressable>
      <View style={styles.foot}>
        <Pressable onPress={() => setOpen(false)} hitSlop={8} accessibilityRole="button">
          <Text style={styles.link}>{tr ? 'Kapat' : 'Close'}</Text>
        </Pressable>
        <Text style={styles.credit}>{tr ? 'Sanatçılar: Wikidata' : 'Artists: Wikidata'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  lineText: { flex: 1, fontFamily: F.medium, fontSize: 14, color: '#3D4160' },
  b: { fontFamily: F.bold, color: NAVY },
  lineGo: { fontFamily: F.bold, fontSize: 13.5, color: ACCENT },
  card: { backgroundColor: '#ffffff', borderRadius: 22, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  chip: { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, maxWidth: 260 },
  chipOn: { backgroundColor: PEACH, borderColor: PEACH },
  chipText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  chipN: { fontFamily: F.medium, fontSize: 12, color: MUTED },
  empty: { fontFamily: F.medium, fontSize: 13, color: MUTED, marginVertical: 6 },
  row: { paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  rowText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  btn: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  btnText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  shareBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#B9BFD3', alignItems: 'center', justifyContent: 'center' },
  shareBoxOn: { backgroundColor: NAVY, borderColor: NAVY },
  shareTick: { color: '#ffffff', fontFamily: F.bold, fontSize: 12 },
  shareText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  link: { fontFamily: F.bold, fontSize: 13.5, color: ACCENT },
  credit: { fontFamily: F.medium, fontSize: 11, color: '#9AA0B4' },
});
