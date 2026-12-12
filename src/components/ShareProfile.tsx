// 1.6.9q: Şehrini / durumunu arkadaşlarına gösterme.
// - FriendMetaLine: sohbet başlığında "📍 Ankara · 🎓 Öğrenci" (karşı taraf açtıysa)
// - ShareCityPrompt: sohbette tek seferlik "İstersen şehrini göster"
// - ShareToggles: Ben sekmesinde kalıcı anahtarlar
// - CitySheet: aranabilir il listesi
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { countryNameByCode, flagOf, isAbroad, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { SEGMENTS } from '@/lib/me';
import { canAskCity, getFriendCard, getMyShare, normTr, onShareChanged, POPULAR_CITIES, profileCity, setMyShare, snoozeCityAsk, TR_CITIES, type Share } from '@/lib/share';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

function segText(seg: string | null, tr: boolean): string | null {
  const s = SEGMENTS.find((x) => x.id === seg);
  if (!s) return null;
  // Başlıkta kısa hâl
  const short: Record<string, [string, string]> = {
    student: ['🎓 Öğrenci', '🎓 Student'],
    worker: ['💼 Çalışıyor', '💼 Working'],
    both: ['🎓💼 Okul + iş', '🎓💼 Study + work'],
    home: ['🏡 Evde', '🏡 At home'],
  };
  return (short[s.id] ?? [s.tr, s.en])[tr ? 0 : 1];
}

// ---------------------------------------------------------------- Sohbet başlığı satırı
export function FriendMetaLine({ friendId, lang }: { friendId: string; lang: Lang }) {
  const tr = (lang as string) !== 'en';
  const [c, setC] = useState<Share | null>(null);
  useEffect(() => {
    let alive = true;
    setC(null);
    getFriendCard(friendId).then((v) => alive && setC(v));
    return () => {
      alive = false;
    };
  }, [friendId]);
  if (!c) return null;
  // 1.6.3z: yurt dışında ülke gösterilir, şehir asla (sunucu city'yi o durumda göndermez)
  const place = c.city ? `📍 ${c.city}` : c.country ? `${flagOf(c.country)} ${countryNameByCode(c.country, tr ? 'tr' : 'en')}` : null;
  const parts = [place, segText(c.seg, tr)].filter(Boolean) as string[];
  if (!parts.length) return null;
  return (
    <Text style={s.meta} numberOfLines={1}>
      {parts.join(' · ')}
    </Text>
  );
}

// ---------------------------------------------------------------- İl seçici
export function CitySheet({ visible, lang, selected, onPick, onClose }: { visible: boolean; lang: Lang; selected: string | null; onPick: (c: string) => void; onClose: () => void }) {
  const tr = (lang as string) !== 'en';
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = normTr(q);
    return n ? TR_CITIES.filter((c) => normTr(c).includes(n)) : TR_CITIES;
  }, [q]);
  function pick(c: string) {
    setQ('');
    onPick(c);
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      {/* 1.6.9s: klavye açılınca liste klavyenin üstünde kalsın */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={s.backdrop} onPress={onClose}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle}>{tr ? 'Hangi ilde yaşıyorsun?' : 'Which city do you live in?'}</Text>
              <Pressable onPress={onClose} hitSlop={10}>
                <Ionicons name="close" size={22} color="#6B7280" />
              </Pressable>
            </View>
            {/* Tek dokunuşla en çok seçilen iller */}
            <View style={s.popRow}>
              {POPULAR_CITIES.map((c) => (
                <Pressable key={c} onPress={() => pick(c)} style={({ pressed }) => [s.pop, c === selected && s.popOn, pressed && { opacity: 0.8 }]}>
                  <Text style={[s.popText, c === selected && { color: '#ffffff' }]}>{c}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={q} onChangeText={setQ} placeholder={tr ? 'İl ara' : 'Search city'} placeholderTextColor="#9CA3AF" style={s.search} autoCorrect={false} autoCapitalize="none" />
            <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
              {list.map((c) => (
                <Pressable key={c} onPress={() => pick(c)} style={({ pressed }) => [s.cityRow, pressed && { backgroundColor: '#F3F4F6' }]}>
                  <Text style={[s.cityText, c === selected && { color: '#0284C7' }]}>{c}</Text>
                  {c === selected ? <Ionicons name="checkmark" size={18} color="#0284C7" /> : null}
                </Pressable>
              ))}
              {list.length === 0 ? <Text style={[s.cityText, { color: '#9CA3AF', paddingVertical: 12 }]}>{tr ? 'Bulunamadı' : 'Not found'}</Text> : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------- Sohbette tek seferlik soru
export function ShareCityPrompt({ lang, active }: { lang: Lang; active: boolean }) {
  const tr = (lang as string) !== 'en';
  const [show, setShow] = useState(false);
  const [city, setCity] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!active) return;
    if (isAbroad()) return; // 1.6.3z: yurt dışındaki kullanıcıya Türkiye ili sorulmaz
    (async () => {
      const [ok, my, pc] = await Promise.all([canAskCity(), getMyShare(), profileCity()]);
      if (!alive || !ok || my.city) return;
      setCity(pc);
      setShow(true);
      track('share_city', { act: 'prompt', has: !!pc });
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  if (done)
    return (
      <View style={[s.box, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
        <Text style={[s.title, { color: '#065F46' }]}>{tr ? `✓ Arkadaşların artık 📍 ${done} görecek` : `✓ Friends will now see 📍 ${done}`}</Text>
      </View>
    );
  if (!show) return null;

  async function confirm() {
    if (!city || busy) return;
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    const ok = await setMyShare({ city });
    setBusy(false);
    track('share_city', { act: 'on', from: 'chat', ok });
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setShow(false);
      setDone(city);
      setTimeout(() => setDone(null), 3000);
    }
  }
  function later() {
    track('share_city', { act: 'later' });
    snoozeCityAsk();
    setShow(false);
  }

  return (
    <View style={s.box}>
      <View style={s.row}>
        <Text style={[s.title, { flex: 1 }]}>{tr ? '📍 İstersen şehrini göster' : '📍 Show your city if you like'}</Text>
        <Pressable onPress={later} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
          <Ionicons name="close" size={18} color="#7DD3FC" />
        </Pressable>
      </View>
      <Text style={s.sub}>
        {tr
          ? 'Seçersen arkadaşların profilinde ve sohbette adının altında görebilir. Sadece şehir görünür, istediğin an Ben sekmesinden kapatabilirsin.'
          : 'If you choose, your friends can see it on your profile and under your name in chats. Only the city is shown, and you can turn it off anytime in Me.'}
      </Text>
      <View style={s.chips}>
        {city ? (
          <View style={[s.chip, s.chipOn]}>
            <Text style={[s.chipText, { color: '#ffffff' }]}>{city}</Text>
          </View>
        ) : null}
        <Pressable onPress={() => setSheet(true)} style={({ pressed }) => [s.chip, pressed && { opacity: 0.8 }]}>
          <Text style={s.chipText}>{city ? (tr ? 'Başka şehir…' : 'Other city…') : tr ? 'Şehrini seç…' : 'Pick your city…'}</Text>
        </Pressable>
      </View>
      <Pressable onPress={confirm} disabled={!city || busy} style={({ pressed }) => [s.btn, !city && { opacity: 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{tr ? 'Arkadaşlarım görsün' : 'Let my friends see it'}</Text>}
      </Pressable>
      <Pressable onPress={later} style={s.later} accessibilityRole="button">
        <Text style={s.laterText}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
      </Pressable>
      <CitySheet
        visible={sheet}
        lang={lang}
        selected={city}
        onPick={(c) => {
          setCity(c);
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </View>
  );
}

// ---------------------------------------------------------------- Ben sekmesi anahtarları
export function ShareToggles({ lang, profileCityValue, segment }: { lang: Lang; profileCityValue: string | null; segment: string | null }) {
  const tr = (lang as string) !== 'en';
  const [sh, setSh] = useState<Share | null>(null);
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    getMyShare(true).then(setSh);
    return onShareChanged(() => getMyShare().then(setSh));
  }, []);
  // Profil şehri değişince paylaşılan şehir de güncellensin
  useEffect(() => {
    if (sh?.city && profileCityValue && sh.city !== profileCityValue) setMyShare({ city: profileCityValue });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileCityValue]);
  // Durum değişince (ya da silinince) paylaşılan durum da güncellensin
  useEffect(() => {
    if (sh?.seg && sh.seg !== segment) setMyShare({ seg: segment });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segment]);
  if (!sh) return null;

  async function toggleCity(on: boolean) {
    Haptics.selectionAsync().catch(() => {});
    if (on) {
      if (!profileCityValue && !sh?.city) {
        setSheet(true);
        return;
      }
      await setMyShare({ city: profileCityValue ?? sh?.city ?? null });
    } else await setMyShare({ city: null });
    track('share_city', { act: on ? 'on' : 'off', from: 'me' });
  }
  async function toggleSeg(on: boolean) {
    Haptics.selectionAsync().catch(() => {});
    await setMyShare({ seg: on ? segment : null });
    track('share_seg', { act: on ? 'on' : 'off' });
  }

  const segLabel = segText(segment, tr);
  return (
    <View style={s.tCard}>
      <View style={s.tRow}>
        <Text style={s.tIcon}>📍</Text>
        <View style={{ flex: 1 }}>
          <Text style={s.tLabel}>{tr ? 'Şehrimi arkadaşlarım görsün' : 'Friends can see my city'}</Text>
          <Text style={s.tSub}>
            {sh.city ? (tr ? `${sh.city} · sohbette adının altında görünür` : `${sh.city} · shown under your name`) : tr ? 'Sohbette adının altında görünür' : 'Shown under your name in chats'}
          </Text>
        </View>
        <Switch value={!!sh.city} onValueChange={toggleCity} trackColor={{ true: '#22C55E', false: '#D1D5DB' }} thumbColor="#ffffff" />
      </View>
      {segment ? (
        <View style={[s.tRow, { borderTopWidth: 1, borderTopColor: '#F1F2F5' }]}>
          <Text style={s.tIcon}>💼</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.tLabel}>{tr ? 'Durumumu arkadaşlarım görsün' : 'Friends can see my status'}</Text>
            <Text style={s.tSub}>{segLabel ?? ''}</Text>
          </View>
          <Switch value={!!sh.seg} onValueChange={toggleSeg} trackColor={{ true: '#22C55E', false: '#D1D5DB' }} thumbColor="#ffffff" />
        </View>
      ) : null}
      <CitySheet
        visible={sheet}
        lang={lang}
        selected={sh.city}
        onPick={async (c) => {
          setSheet(false);
          await setMyShare({ city: c });
          track('share_city', { act: 'on', from: 'me' });
        }}
        onClose={() => setSheet(false)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  meta: { fontFamily: F.medium, fontSize: 12, color: '#9CA3AF' },

  box: { backgroundColor: '#F0F9FF', borderRadius: 16, padding: 12, marginTop: 10, marginHorizontal: 2, borderWidth: 1.5, borderColor: '#BAE6FD' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: F.bold, fontSize: 14.5, lineHeight: 19, color: '#0C4A6E' },
  sub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#0369A1', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  chip: { backgroundColor: '#ffffff', borderRadius: 999, borderWidth: 1.5, borderColor: '#BAE6FD', paddingVertical: 7, paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#0284C7', borderColor: '#0284C7' },
  chipText: { fontFamily: F.bold, fontSize: 13, color: '#0C4A6E' },
  btn: { backgroundColor: '#0284C7', borderRadius: 12, paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  btnText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  later: { alignItems: 'center', paddingVertical: 8 },
  laterText: { fontFamily: F.bold, fontSize: 13, color: '#0369A1' },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 34 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontFamily: F.bold, fontSize: 17, color: '#111827' },
  search: { backgroundColor: '#F3F4F6', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: F.medium, fontSize: 15, color: '#111827', marginTop: 12, marginBottom: 6 },
  cityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  cityText: { fontFamily: F.medium, fontSize: 15.5, color: '#111827' },
  popRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  pop: { borderRadius: 999, borderWidth: 1.5, borderColor: '#BAE6FD', paddingVertical: 7, paddingHorizontal: 12, backgroundColor: '#F0F9FF' },
  popOn: { backgroundColor: '#0284C7', borderColor: '#0284C7' },
  popText: { fontFamily: F.bold, fontSize: 13, color: '#0C4A6E' },

  tCard: { backgroundColor: '#ffffff', borderRadius: 22, overflow: 'hidden' },
  tRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 18 },
  tIcon: { fontSize: 20, width: 26, textAlign: 'center' },
  tLabel: { fontFamily: F.medium, fontSize: 15.5, color: '#111827' },
  tSub: { fontFamily: F.medium, fontSize: 12, color: '#6B7280', marginTop: 2 },
});
