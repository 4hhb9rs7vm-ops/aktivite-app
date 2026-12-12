// 1.7.0a: Sohbette "Ne dinliyorum / Ne izliyorum" kartı için sanatçı ya da dizi/film seçici.
// Arama, uygulamadaki "Müzik dinliyorum" / "Dizi izliyorum" anlarındaki listenin aynısı (search_artists / search_titles).
// Karşıya yalnızca listeden seçilen kayıt gider; aranan metin gitmez.
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';
import { registerMediaName, type MediaKind } from '@/lib/friendMsgs';
import { searchArtistsLive } from '@/lib/media';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const MUTED = '#6B6F7B';

type Row = { key: string; name: string; kind: MediaKind; sub: string | null };

async function rpc(fn: string, args?: Record<string, unknown>): Promise<any> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc(fn, args);
    return error ? null : data;
  } catch {
    return null;
  }
}

export function MediaPicker({
  visible,
  lang,
  initial,
  onPick,
  onClose,
}: {
  visible: boolean;
  lang: Lang;
  initial: 'music' | 'watch';
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const tr = (lang as string) === 'tr';
  const [tab, setTab] = useState<'music' | 'watch'>(initial);
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (visible) {
      setTab(initial);
      setQ('');
      setRes(null);
    }
  }, [visible, initial]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const v = q.trim();
    if (v.length < 2) {
      setRes(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(async () => {
      if (tab === 'music') {
        const d = await searchArtistsLive(v);
        setRes(d.map((x) => ({ key: `m:a:${x.qid}`, name: x.name, kind: 'artist' as MediaKind, sub: null })));
      } else {
        const d = await rpc('search_titles', { p_q: v });
        setRes(
          (Array.isArray(d) ? d : []).map((x: any) => ({
            key: `m:t:${x.qid}`,
            name: String(x.title),
            kind: (x.kind === 'tv' ? 'tv' : 'film') as MediaKind,
            sub: [x.kind === 'tv' ? (tr ? 'Dizi' : 'Series') : tr ? 'Film' : 'Film', x.year ? String(x.year) : null].filter(Boolean).join(' · '),
          }))
        );
      }
      setLoading(false);
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [q, tab, tr]);

  function pick(r: Row) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    registerMediaName(r.key, r.name, r.kind);
    onPick(r.key);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* 1.7.0f: klavye açılınca arama kutusu klavyenin üstünde kalsın */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,42,82,0.35)' }} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.grab} />
        <Text style={s.title}>{tab === 'music' ? (tr ? 'Ne dinliyorsun?' : 'What are you listening to?') : tr ? 'Ne izliyorsun?' : 'What are you watching?'}</Text>
        <View style={s.tabs}>
          {(['music', 'watch'] as const).map((k) => (
            <Pressable
              key={k}
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setTab(k);
                setRes(null);
              }}
              style={[s.tab, tab === k && s.tabOn]}
              accessibilityRole="tab"
            >
              <Text style={[s.tabText, tab === k && s.tabTextOn]}>{k === 'music' ? (tr ? '🎧 Müzik' : '🎧 Music') : tr ? '📺 Dizi / film' : '📺 Shows / films'}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={q}
          onChangeText={(v) => setQ(v.slice(0, 30))}
          placeholder={tab === 'music' ? (tr ? 'Sanatçı ara: Sezen, Ezhel…' : 'Search artist…') : tr ? 'Dizi ya da film ara…' : 'Search shows or films…'}
          placeholderTextColor="#8A93A6"
          style={s.search}
          autoCorrect={false}
          autoCapitalize="none"
          autoFocus
          maxLength={30}
        />
        <ScrollView style={{ maxHeight: 240 }} keyboardShouldPersistTaps="handled">
          {loading ? <ActivityIndicator color={NAVY} style={{ marginVertical: 16 }} /> : null}
          {!loading && res && res.length
            ? res.map((r, i) => (
                <Pressable key={r.key} onPress={() => pick(r)} style={({ pressed }) => [s.it, i > 0 && s.itLine, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <View style={s.ic}>
                    <Text style={{ fontSize: 17 }}>{r.kind === 'artist' ? '🎤' : r.kind === 'tv' ? '📺' : '🎬'}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.itName} numberOfLines={1}>
                      {r.name}
                    </Text>
                    {r.sub ? <Text style={s.itSub}>{r.sub}</Text> : null}
                  </View>
                </Pressable>
              ))
            : null}
          {!loading && res && !res.length ? (
            <Text style={s.empty}>{tr ? 'Bulamadık 🙈 Farklı yazmayı dene.' : 'Nothing found 🙈 Try another spelling.'}</Text>
          ) : null}
          {!res && !loading ? <Text style={s.empty}>{tr ? 'En az 2 harf yaz.' : 'Type at least 2 letters.'}</Text> : null}
        </ScrollView>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
          <Text style={s.close}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
        </Pressable>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Karttaki "Spotify / YouTube" düğmeleri: o adla arama açılır (uygulama içinde çalma yok)
export function MediaLinks({ name, kind, mine, lang }: { name: string; kind: MediaKind; mine: boolean; lang: Lang }) {
  const tr = (lang as string) === 'tr';
  const enc = encodeURIComponent(name);
  const open = (url: string) => Linking.openURL(url).catch(() => {});
  return (
    <View style={[s.links, mine && { justifyContent: 'flex-end' }]}>
      {kind === 'artist' ? (
        <>
          <Pressable onPress={() => open(`https://open.spotify.com/search/${enc}`)} style={[s.link, { backgroundColor: '#1DB954' }]} accessibilityRole="link">
            <Text style={s.linkText}>▶ Spotify</Text>
          </Pressable>
          <Pressable onPress={() => open(`https://www.youtube.com/results?search_query=${enc}`)} style={[s.link, { backgroundColor: '#FF0033' }]} accessibilityRole="link">
            <Text style={s.linkText}>▶ YouTube</Text>
          </Pressable>
        </>
      ) : (
        <Pressable onPress={() => open(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${tr ? 'fragman' : 'trailer'}`)}`)} style={[s.link, { backgroundColor: '#FF0033' }]} accessibilityRole="link">
          <Text style={s.linkText}>{tr ? '▶ Fragman' : '▶ Trailer'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 30 },
  grab: { width: 40, height: 4, borderRadius: 4, backgroundColor: '#D9DCE4', alignSelf: 'center', marginBottom: 10 },
  title: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  tabs: { flexDirection: 'row', backgroundColor: '#EEF0F5', borderRadius: 10, padding: 3, marginTop: 10 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 8 },
  tabOn: { backgroundColor: '#FFFFFF' },
  tabText: { fontFamily: F.bold, fontSize: 13, color: MUTED },
  tabTextOn: { color: NAVY },
  search: { borderWidth: 1.5, borderColor: NAVY, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 9, fontFamily: F.medium, fontSize: 14, color: '#1F2433', marginTop: 10, marginBottom: 4 },
  it: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  itLine: { borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  ic: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#F2F4F8', alignItems: 'center', justifyContent: 'center' },
  itName: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  itSub: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 1 },
  empty: { fontFamily: F.medium, fontSize: 13, color: MUTED, textAlign: 'center', marginVertical: 14 },
  close: { fontFamily: F.medium, fontSize: 13.5, color: MUTED, textAlign: 'center', marginTop: 12 },
  links: { flexDirection: 'row', gap: 6, marginTop: 6, paddingHorizontal: 4 },
  link: { borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6 },
  linkText: { fontFamily: F.bold, fontSize: 12, color: '#FFFFFF' },
});
