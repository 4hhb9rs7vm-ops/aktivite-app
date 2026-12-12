// 1.6.8a: Ana ekranın üst kartında tek satır hava: "🌧️ İstanbul · 7° · hafif yağmurlu".
// Konum izni yok: şehri kişi seçer, telefonda saklanır. Hava sunucuda saatte bir MET Norway'den alınır (kişisel veri gitmez).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';

import { isAbroad, type Lang } from '@/lib/i18n';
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

// 1.6.3v: havaya göre tek cümlelik öneri (günde bir kez, günün ilk açılışında). Bulutlu/ılık havada null.
export function weatherTip(symbol: string, temp: number, name: string, tr: boolean): string | null {
  const s = symbol.replace(/_(day|night|polartwilight)$/, '');
  if (s.includes('thunder')) return tr ? '⚡ Fırtına var, dışarıdaysan dikkatli ol.' : '⚡ Thunderstorms today, take care outside.';
  if (s.includes('snow') || s.includes('sleet')) return tr ? '🧣 Kar var, sıkı giyin; yollar kaygan olabilir.' : '🧣 Snow today, dress warm; roads may be slippery.';
  if (s.includes('rain')) return tr ? '☂️ Bugün yağmur var, şemsiyeni unutma.' : `☂️ Rain in ${name} today, don't forget your umbrella.`;
  if (s === 'fog') return tr ? '🚗 Sis var, yolda dikkatli ol.' : '🚗 Foggy today, take care on the road.';
  if (temp <= 3) return tr ? '🧥 Hava soğuk, kalın giyin.' : '🧥 It\'s cold, wrap up warm.';
  if (temp >= 30) return tr ? '💧 Çok sıcak, bol su iç.' : '💧 It\'s hot, drink plenty of water.';
  if ((s === 'clearsky' || s === 'fair') && temp >= 12 && temp <= 25) return tr ? '🚶 Hava güzel, biraz yürümeye ne dersin?' : '🚶 Lovely weather, how about a short walk?';
  return null;
}
const TIP_DAY_KEY = 'weather_tip_day_v1';
function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
// Bu oturumda gösterilecek mi: günün ilk açılışında true olur ve oturum boyunca kalır; ertesi açılışlarda false
let tipSession: boolean | undefined;
async function tipAllowed(): Promise<boolean> {
  if (tipSession !== undefined) return tipSession;
  try {
    const last = await AsyncStorage.getItem(TIP_DAY_KEY);
    tipSession = last !== todayKey();
  } catch {
    tipSession = false;
  }
  return tipSession;
}
function markTipShown(): void {
  AsyncStorage.setItem(TIP_DAY_KEY, todayKey()).catch(() => {});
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

// 1.6.3w: aynı hava iki yerde (üst satır + öneri) çekilmesin diye kısa önbellek
let wCache: { city: string; w: Weather; at: number } | null = null;

// mode: 'line' = eski tek satır (öneri altında), 'inline' = üst satıra eklenen kısa hava ("· ☁️ İstanbul 10°"), 'tip' = yalnız öneri satırı
export function WeatherLine({ lang, light = true, mode = 'line' }: { lang: Lang; light?: boolean; mode?: 'line' | 'inline' | 'tip' }) {
  const tr = (lang as string) === 'tr';
  const [city, setCity] = useState<string | null | undefined>(undefined); // undefined: okunuyor, null: seçilmedi
  const [w, setW] = useState<Weather | null>(null);
  const [open, setOpen] = useState(false);
  const [tipOk, setTipOk] = useState(false);
  const lastAt = useRef(0);

  useEffect(() => {
    tipAllowed().then(setTipOk).catch(() => {});
  }, []);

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
      if (wCache && wCache.city === key && Date.now() - wCache.at < REFRESH_MS) {
        lastAt.current = wCache.at;
        setW(wCache.w);
        return;
      }
      if (!(await ensureSession())) return;
      const { data } = await supabase.rpc('get_weather', { p_city: key });
      const d = data as any;
      lastAt.current = Date.now();
      const nw = d && typeof d.temp === 'number' ? { name: String(d.name), temp: d.temp, symbol: String(d.symbol ?? '') } : null;
      if (nw) wCache = { city: key, w: nw, at: lastAt.current };
      setW(nw);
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

  // Öneri ekrana geldiyse bugün için işaretle (aynı oturumda kalır, sonraki açılışlarda çıkmaz)
  const tipShown = mode !== 'inline' && tipOk && !!w && !!city && city !== 'off' && !!weatherTip(w.symbol, w.temp, w.name, tr);
  useEffect(() => {
    if (tipShown) markTipShown();
  }, [tipShown]);

  function choose(key: string) {
    setOpen(false);
    setWeatherCity(key);
  }

  if (city === undefined || city === 'off') return null;
  const color = light ? '#AFC0E8' : '#5B6078';
  const strong = light ? '#ffffff' : NAVY;
  const h = new Date().getHours();
  const lbl = w ? weatherLabel(w.symbol, h >= 19 || h < 7) : null;
  const tip = tipOk && w && city && city !== 'off' ? weatherTip(w.symbol, w.temp, w.name, tr) : null;

  if (mode === 'tip') {
    return tip ? (
      <Text style={[styles.tip, { color: strong }]} numberOfLines={2}>
        {tip}
      </Text>
    ) : null;
  }
  // 1.6.3z: yurt dışındaki kullanıcıya "Şehrini seç" (Türkiye illeri) gösterilmez
  if (!city && isAbroad()) return null;
  if (mode === 'inline') {
    return (
      <>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setOpen(true);
          }}
          hitSlop={6}
          style={({ pressed }) => [{ flexShrink: 1 }, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={tr ? 'Şehrini seç' : 'Pick your city'}
        >
          {!city ? (
            <Text style={styles.inline} numberOfLines={1}>
              · 📍 <Text style={styles.inlineStrong}>{tr ? 'Şehrini seç' : 'Pick your city'}</Text>
            </Text>
          ) : w && lbl ? (
            <Text style={styles.inline} numberOfLines={1}>
              · {lbl.emoji} <Text style={styles.inlineStrong}>{w.name} {w.temp}°</Text>
            </Text>
          ) : null}
        </Pressable>
        <CityPicker visible={open} lang={lang} current={city} onPick={choose} onClose={() => setOpen(false)} onOff={() => choose('off')} />
      </>
    );
  }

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
      {tip ? (
        <Text style={[styles.tip, { color: strong }]} numberOfLines={2}>
          {tip}
        </Text>
      ) : null}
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
  tip: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, marginTop: 6, opacity: 0.92 },
  inline: { fontFamily: F.regular, fontSize: 13, color: 'rgba(255,255,255,0.75)' },
  inlineStrong: { fontFamily: F.bold, color: '#ffffff' },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,20,43,0.45)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30 },
  title: { fontFamily: F.bold, fontSize: 19, color: NAVY },
  sub: { fontFamily: F.medium, fontSize: 13, color: '#5B6078', marginTop: 4, marginBottom: 12, lineHeight: 18 },
  city: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  cityText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  off: { fontFamily: F.bold, fontSize: 13.5, color: '#7A7F94', textAlign: 'center', marginTop: 14 },
  credit: { fontFamily: F.medium, fontSize: 11, color: '#9AA0B4', textAlign: 'center', marginTop: 8 },
});
