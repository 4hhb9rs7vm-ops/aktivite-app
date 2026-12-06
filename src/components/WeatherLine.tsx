// 1.6.8a: Ana ekranın üst kartında tek satır hava: "🌧️ İstanbul · 7° · hafif yağmurlu".
// Konum izni yok: şehri kişi seçer, telefonda saklanır. Hava sunucuda saatte bir MET Norway'den alınır (kişisel veri gitmez).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { ensureSession, supabase } from '@/lib/supabase';
import { track } from '@/lib/analytics';
import { SearchBox, normName } from '@/components/SearchBox';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const CITY_KEY = 'weather_city_v1'; // şehir anahtarı ya da 'off'
const REFRESH_MS = 20 * 60 * 1000;

type Weather = { name: string; temp: number; symbol: string };
type City = { key: string; name: string };

// MET Norway sembol kodu → emoji ve kısa Türkçe/İngilizce durum
export function weatherLabel(symbol: string, night: boolean): { emoji: string; tr: string; en: string } {
  const s = symbol.replace(/_(day|night|polartwilight)$/, '');
  if (s.includes('thunder')) return { emoji: '⛈️', tr: 'gök gürültülü', en: 'thunderstorms' };
  if (s.includes('sleet')) return { emoji: '🌨️', tr: 'karla karışık yağmur', en: 'sleet' };
  if (s.includes('snow')) return { emoji: '❄️', tr: s.startsWith('light') ? 'hafif karlı' : 'karlı', en: s.startsWith('light') ? 'light snow' : 'snow' };
  if (s.includes('rain')) return { emoji: '🌧️', tr: s.startsWith('light') ? 'hafif yağmurlu' : s.startsWith('heavy') ? 'sağanak' : 'yağmurlu', en: s.startsWith('light') ? 'light rain' : s.startsWith('heavy') ? 'heavy rain' : 'rain' };
  if (s === 'fog') return { emoji: '🌫️', tr: 'sisli', en: 'fog' };
  if (s === 'cloudy') return { emoji: '☁️', tr: 'bulutlu', en: 'cloudy' };
  if (s === 'partlycloudy') return { emoji: '⛅', tr: 'parçalı bulutlu', en: 'partly cloudy' };
  if (s === 'fair') return { emoji: night ? '🌙' : '🌤️', tr: 'az bulutlu', en: 'mostly clear' };
  return { emoji: night ? '🌙' : '☀️', tr: 'açık', en: 'clear' };
}

let citiesCache: City[] | null = null;

// 1.6.8d: şehir seçimi tek yerde; ana ekran ve Ben sekmesi aynı değeri dinler
type CityListener = (c: string | null) => void;
const cityListeners = new Set<CityListener>();
let cityValue: string | null | undefined;
export async function getWeatherCity(): Promise<string | null> {
  if (cityValue !== undefined) return cityValue;
  try {
    cityValue = (await AsyncStorage.getItem(CITY_KEY)) || null;
  } catch {
    cityValue = null;
  }
  return cityValue;
}
export function setWeatherCity(key: string): void {
  cityValue = key;
  AsyncStorage.setItem(CITY_KEY, key).catch(() => {});
  cityListeners.forEach((f) => f(key));
  track('weather_city', { city: key });
}
export function onWeatherCity(fn: CityListener): () => void {
  cityListeners.add(fn);
  return () => {
    cityListeners.delete(fn);
  };
}
export async function weatherCityName(key: string | null): Promise<string | null> {
  if (!key || key === 'off') return null;
  if (!citiesCache) await loadCities();
  return citiesCache?.find((c) => c.key === key)?.name ?? null;
}
async function loadCities(): Promise<void> {
  try {
    if (!(await ensureSession())) return;
    const { data } = await supabase.rpc('get_weather_cities');
    if (Array.isArray(data)) citiesCache = (data as any[]).map((c) => ({ key: String(c.key), name: String(c.name) }));
  } catch {}
}

export function WeatherLine({ lang, light = true }: { lang: Lang; light?: boolean }) {
  const tr = (lang as string) === 'tr';
  const [city, setCity] = useState<string | null | undefined>(undefined); // undefined: okunuyor, null: seçilmedi
  const [w, setW] = useState<Weather | null>(null);
  const [open, setOpen] = useState(false);
  const lastAt = useRef(0);

  useEffect(() => {
    getWeatherCity()
      .then(setCity)
      .catch(() => setCity(null));
    return onWeatherCity((c) => {
      setW(null);
      setCity(c);
    });
  }, []);

  async function load(key: string) {
    try {
      if (!(await ensureSession())) return;
      const { data } = await supabase.rpc('get_weather', { p_city: key });
      const d = data as any;
      lastAt.current = Date.now();
      setW(d && typeof d.temp === 'number' ? { name: String(d.name), temp: d.temp, symbol: String(d.symbol ?? '') } : null);
    } catch {}
  }

  useEffect(() => {
    if (!city || city === 'off') return;
    load(city);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && Date.now() - lastAt.current > REFRESH_MS) load(city);
    });
    return () => sub.remove();
  }, [city]);

  function choose(key: string) {
    setOpen(false);
    setWeatherCity(key);
  }

  if (city === undefined || city === 'off') return null;
  const color = light ? '#AFC0E8' : '#5B6078';
  const strong = light ? '#ffffff' : NAVY;
  const h = new Date().getHours();
  const lbl = w ? weatherLabel(w.symbol, h >= 19 || h < 7) : null;

  return (
    <>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
        }}
        hitSlop={6}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        {!city ? (
          <Text style={[styles.text, { color }]} numberOfLines={1}>
            📍 <Text style={{ color: strong, fontFamily: F.bold }}>{tr ? 'Şehrini seç' : 'Pick your city'}</Text>
            {tr ? ', havayı burada gör' : ' to see the weather here'}
          </Text>
        ) : w && lbl ? (
          <Text style={[styles.text, { color }]} numberOfLines={1}>
            {lbl.emoji} <Text style={{ color: strong, fontFamily: F.bold }}>{w.name} · {w.temp}°</Text> · {tr ? lbl.tr : lbl.en}
          </Text>
        ) : null}
      </Pressable>
      <CityPicker visible={open} lang={lang} current={city} onPick={choose} onClose={() => setOpen(false)} onOff={() => choose('off')} />
    </>
  );
}

export function CityPicker({
  visible,
  lang,
  current,
  onPick,
  onClose,
  onOff,
}: {
  visible: boolean;
  lang: Lang;
  current: string | null;
  onPick: (k: string) => void;
  onClose: () => void;
  onOff: () => void;
}) {
  const tr = (lang as string) === 'tr';
  const [list, setList] = useState<City[] | null>(citiesCache);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!visible) return;
    setQ('');
    if (citiesCache) return;
    loadCities().then(() => setList(citiesCache));
  }, [visible]);

  // Önce adı yazılanla başlayanlar ("ist" → İstanbul), sonra kelime başı eşleşenler; kelime ortası eşleşmez
  const k = normName(q);
  const shown = !k
    ? list ?? []
    : (list ?? [])
        .filter((c) => normName(c.name).startsWith(k) || c.name.split(/\s+/).some((w) => normName(w).startsWith(k)))
        .sort((a, b) => Number(!normName(a.name).startsWith(k)) - Number(!normName(b.name).startsWith(k)));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.backdrop}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={styles.sheet}>
          <Text style={styles.title}>{tr ? 'Hangi şehirdesin?' : 'Which city are you in?'}</Text>
          <Text style={styles.sub}>
            {tr
              ? 'Yalnızca hava için. Şehrin telefonunda kalır, kimseye gösterilmez.'
              : 'Only for the weather. Your city stays on your phone and is never shown to anyone.'}
          </Text>
          <SearchBox value={q} onChange={setQ} placeholder={tr ? 'Şehir ara' : 'Search city'} />
          {!list ? (
            <ActivityIndicator color={NAVY} style={{ marginVertical: 20 }} />
          ) : (
            <FlatList
              data={shown}
              keyExtractor={(c) => c.key}
              style={{ maxHeight: 260, minHeight: 120 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable onPress={() => onPick(item.key)} style={({ pressed }) => [styles.city, pressed && { opacity: 0.7 }]} accessibilityRole="button">
                  <Text style={[styles.cityText, item.key === current && { color: '#4F46E5' }]}>{item.name}</Text>
                  {item.key === current ? <Text style={styles.cityText}>✓</Text> : null}
                </Pressable>
              )}
            />
          )}
          {current !== 'off' ? (
            <Pressable onPress={onOff} hitSlop={8} accessibilityRole="button">
              <Text style={styles.off}>{tr ? 'Havayı gösterme' : "Don't show weather"}</Text>
            </Pressable>
          ) : (
            <Text style={styles.off}>{tr ? 'Hava kapalı. Şehir seçince yeniden açılır.' : 'Weather is off. Pick a city to turn it on.'}</Text>
          )}
          <Text style={styles.credit}>{tr ? 'Hava verisi: MET Norway' : 'Weather data: MET Norway'}</Text>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  row: { marginTop: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  text: { fontFamily: F.regular, fontSize: 14 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.45)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30 },
  title: { fontFamily: F.bold, fontSize: 19, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 13, color: '#5B6078', marginTop: 4, marginBottom: 12, lineHeight: 18 },
  city: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  cityText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  off: { fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94', textAlign: 'center', marginTop: 14 },
  credit: { fontFamily: F.medium, fontSize: 11, color: '#9AA0B4', textAlign: 'center', marginTop: 8 },
});
