// 1.6.8a: "Dizi/film izliyorum" ve "Sinemadayım": Ne izliyorsun? (isteğe bağlı)
// Liste kapalı: sunucudaki süzülmüş dizi/film adları (Wikidata; yetişkin türler hariç, ekip gizleyebilir).
// Serbest yazı hiçbir yerde görünmez; yalnızca listeden seçilir. Aynı yapımı bugün seçenlerin sayısı gösterilir.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import { SearchBox } from '@/components/SearchBox';
import { dropFriendsMedia, getMediaShare, setMediaShare } from '@/lib/media';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#6B7280';
const ACCENT = '#4F46E5';
const SKIP_KEY = 'watch_skip_day_v1';

export const WATCH_ACTS = ['tv', 'cinema'];

type Title = { qid: string; kind: 'tv' | 'film'; title: string; year: number | null };
type Box = { mine: (Title & { n: number }) | null; top: { qid: string; kind: 'tv' | 'film'; title: string; n: number }[]; team: boolean };

async function rpc(fn: string, args?: Record<string, unknown>): Promise<any> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc(fn, args);
    return error ? null : data;
  } catch {
    return null;
  }
}
const today = () => new Date().toDateString();
const kindIcon = (k: string) => (k === 'tv' ? '📺' : '🎬');

export function WatchCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [box, setBox] = useState<Box | null>(null);
  const [skipped, setSkipped] = useState(false);
  const [changing, setChanging] = useState(false);
  const [open, setOpen] = useState(false); // 1.6.8d: önce tek satır
  const [share, setShare] = useState(true); // 1.6.8f: arkadaşların görsün
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Title[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function load() {
    const d = await rpc('get_watch_box');
    if (d) setBox({ mine: d.mine ?? null, top: Array.isArray(d.top) ? d.top : [], team: d.team === true });
  }

  useEffect(() => {
    getMediaShare().then(setShare).catch(() => {});
    AsyncStorage.getItem(SKIP_KEY)
      .then((v) => setSkipped(v === today()))
      .catch(() => {});
    load();
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const v = q.trim();
    if (v.length < 2) {
      setRes(null);
      return;
    }
    timer.current = setTimeout(async () => {
      const d = await rpc('search_titles', { p_q: v });
      setRes(Array.isArray(d) ? d : []);
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q]);

  async function pick(t: { qid: string }) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(t.qid);
    const d = await rpc('pick_title', { p_qid: t.qid, p_share: share });
    dropFriendsMedia();
    setBusy(null);
    if (!d?.ok) return;
    track('watch_pick', { qid: t.qid, from: q ? 'search' : 'top' });
    setQ('');
    setRes(null);
    setChanging(false);
    load();
  }

  async function hide(qid: string) {
    const d = await rpc('hide_title', { p_qid: qid });
    if (d?.ok) load();
  }

  function skip() {
    Haptics.selectionAsync().catch(() => {});
    AsyncStorage.setItem(SKIP_KEY, today()).catch(() => {});
    setSkipped(true);
    track('watch_skip', {});
  }

  if (!box) return null;

  if (box.mine && !changing) {
    const others = Math.max(0, box.mine.n - 1);
    return (
      <View style={[styles.hero, style]}>
        <Text style={styles.heroKick}>
          {kindIcon(box.mine.kind)} {box.mine.kind === 'tv' ? (tr ? 'DİZİ' : 'SERIES') : tr ? 'FİLM' : 'FILM'}
        </Text>
        <Text style={styles.heroTitle}>{box.mine.title}</Text>
        <Text style={styles.heroSub}>
          {others > 0
            ? tr
              ? `Bugün ${others} kişi daha bunu izliyor 🍿`
              : `${others} more people are watching this today 🍿`
            : tr
              ? 'Bugün bunu ilk seçen sensin. Başkası seçince burada görürsün.'
              : "You're the first to pick this today."}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable onPress={() => setChanging(true)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.heroLink}>{tr ? 'Değiştir' : 'Change'}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              const v = !share;
              setShare(v);
              setMediaShare(v);
              rpc('pick_title', { p_qid: box.mine!.qid, p_share: v }).then(() => dropFriendsMedia());
            }}
            hitSlop={8}
            accessibilityRole="switch"
            accessibilityState={{ checked: share }}
          >
            <Text style={styles.heroLink}>{share ? (tr ? '👁 Arkadaşların görüyor' : '👁 Friends can see') : tr ? '🙈 Arkadaşlarından gizli' : '🙈 Hidden from friends'}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (skipped && !changing) return null;

  if (!open && !changing) {
    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
        }}
        style={({ pressed }) => [styles.line, style, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={styles.lineText}>
          📺 <Text style={styles.lineB}>{tr ? 'Ne izliyorsun?' : 'What are you watching?'}</Text>
          {tr ? ' Aynı şeyi izleyenleri gör' : ' See who watches the same'}
        </Text>
        <Text style={styles.link}>{tr ? 'Seç ›' : 'Pick ›'}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tr ? 'NE İZLİYORSUN?' : 'WHAT ARE YOU WATCHING?'}</Text>
      <Text style={styles.sub}>{tr ? 'Aynı şeyi izleyenleri gör. İstemezsen geç.' : 'See who is watching the same. Skip if you like.'}</Text>
      <View style={{ marginTop: 10 }}>
        <SearchBox value={q} onChange={setQ} placeholder={tr ? 'Dizi ya da film ara' : 'Search a series or film'} />
      </View>
      {res === null && q.trim().length >= 2 ? <ActivityIndicator color={ACCENT} style={{ marginVertical: 8 }} /> : null}
      {res && !res.length ? <Text style={styles.empty}>{tr ? 'Bulunamadı. Listede yoksa sadece "Dizi/film" olarak kalabilirsin.' : 'Not found.'}</Text> : null}
      {(res ?? []).map((t) => (
        <Pressable key={t.qid} onPress={() => pick(t)} disabled={!!busy} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]} accessibilityRole="button">
          <View style={[styles.box, { backgroundColor: t.kind === 'tv' ? '#DBEAFE' : '#FEF3C7' }]}>
            <Text style={{ fontSize: 17 }}>{kindIcon(t.kind)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {t.title}
            </Text>
            <Text style={styles.rowMeta}>
              {t.kind === 'tv' ? (tr ? 'Dizi' : 'Series') : tr ? 'Film' : 'Film'}
              {t.year ? ` · ${t.year}` : ''}
            </Text>
          </View>
          {busy === t.qid ? <ActivityIndicator size="small" color={ACCENT} /> : null}
        </Pressable>
      ))}
      {!q && box.top.length ? (
        <>
          <Text style={[styles.kick, { marginTop: 12 }]}>{tr ? 'BUGÜN EN ÇOK' : 'MOST PICKED TODAY'}</Text>
          <View style={styles.chips}>
            {box.top.map((t) => (
              <View key={t.qid} style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Pressable onPress={() => pick(t)} disabled={!!busy} style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                  <Text style={styles.chipText} numberOfLines={1}>
                    {kindIcon(t.kind)} {t.title} · {t.n}
                  </Text>
                </Pressable>
                {box.team ? (
                  <Pressable onPress={() => hide(t.qid)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Gizle">
                    <Text style={styles.hide}>🙈</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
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
        {changing ? (
          <Pressable onPress={() => setChanging(false)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={skip} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{tr ? 'Geç' : 'Skip'}</Text>
          </Pressable>
        )}
        <Text style={styles.credit}>{tr ? 'Kaynak: Wikidata' : 'Source: Wikidata'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#ffffff', borderRadius: 22, padding: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  lineText: { flex: 1, fontFamily: F.medium, fontSize: 14, color: '#3D4160' },
  lineB: { fontFamily: F.bold, color: NAVY },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  sub: { fontFamily: F.medium, fontSize: 13, color: MUTED, marginTop: 3 },
  empty: { fontFamily: F.medium, fontSize: 13, color: MUTED, marginVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  box: { width: 36, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  rowMeta: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 8 },
  chip: { borderWidth: 2, borderColor: '#E5E7EB', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, maxWidth: 260 },
  chipText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  hide: { fontSize: 16, marginLeft: 4 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  link: { fontFamily: F.bold, fontSize: 13.5, color: ACCENT },
  credit: { fontFamily: F.medium, fontSize: 11, color: '#9AA0B4' },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  shareBox: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, borderColor: '#B9BFD3', alignItems: 'center', justifyContent: 'center' },
  shareBoxOn: { backgroundColor: NAVY, borderColor: NAVY },
  shareTick: { color: '#ffffff', fontFamily: F.bold, fontSize: 12 },
  shareText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  hero: { backgroundColor: '#EEF0FF', borderRadius: 22, padding: 14 },
  heroKick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: ACCENT },
  heroTitle: { fontFamily: F.bold, fontSize: 18, color: NAVY, marginTop: 4 },
  heroSub: { fontFamily: F.medium, fontSize: 13.5, color: '#3D4160', marginTop: 4, lineHeight: 19 },
  heroLink: { fontFamily: F.bold, fontSize: 13, color: ACCENT, marginTop: 8 },
});
