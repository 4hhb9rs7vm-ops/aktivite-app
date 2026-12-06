// 1.6.8a: Sonuç ekranında, oran kartının altında anın küçük yardımcısı.
// Sıkılıyorum / Boş boş oturuyorum / Erteliyorum → 3 kısa öneri (saate göre değişir; "Başka öneriler").
// Yemek yapıyorum → tarif yalnızca istenince açılır ("Ne pişirsem?"); ekranın geri kalanı önde kalır.
// Dizi/film izliyorum, Sinemadayım → "Ne izliyorsun?" (kapalı liste, isteğe bağlı).
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { openRandomGames } from '@/lib/games';
import { WatchCard, WATCH_ACTS } from '@/components/WatchCard';
import { ListenCard, LISTEN_ACTS } from '@/components/ListenCard';
import {
  chooseExtra,
  getRecipe,
  getRecipeTop,
  getSuggestions,
  RECIPE_ACTS,
  SUGGEST_ACTS,
  type Recipe,
  type RecipeTop,
  type SuggestBox,
  type Suggestion,
} from '@/lib/extras';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#6B7280';
const ACCENT = '#4F46E5';

type Props = { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> };

export function MomentExtras({ activityId, lang, style }: Props) {
  if (SUGGEST_ACTS.includes(activityId)) return <SuggestCard key={activityId} activityId={activityId} lang={lang} style={style} />;
  if (RECIPE_ACTS.includes(activityId)) return <CookCard key={activityId} lang={lang} style={style} />;
  if (WATCH_ACTS.includes(activityId)) return <WatchCard key={activityId} lang={lang} style={style} />;
  if (LISTEN_ACTS.includes(activityId)) return <ListenCard key={activityId} lang={lang} style={style} />;
  return null;
}

const LINE: Record<string, { tr: string; en: string }> = {
  bored: { tr: 'Sıkılanlara 3 öneri', en: '3 ideas for the bored' },
  nothing: { tr: 'Boş oturanlara 3 öneri', en: '3 ideas for doing nothing' },
  procrastinating: { tr: 'Erteleyenlere 3 öneri', en: '3 ideas for procrastinators' },
};

const KICK: Record<string, { tr: string; en: string }> = {
  bored: { tr: 'SIKILANLARA 3 ÖNERİ', en: '3 IDEAS FOR THE BORED' },
  nothing: { tr: 'BOŞ OTURANLARA 3 ÖNERİ', en: '3 IDEAS FOR DOING NOTHING' },
  procrastinating: { tr: 'ERTELEYENLERE 3 ÖNERİ', en: '3 IDEAS FOR PROCRASTINATORS' },
};

function SuggestCard({ activityId, lang, style }: { activityId: string; lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [box, setBox] = useState<SuggestBox | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [open, setOpen] = useState(false); // 1.6.8d: önce tek satır, dokununca açılır
  const seen = useRef<string[]>([]);

  useEffect(() => {
    let alive = true;
    getSuggestions(activityId)
      .then((b) => {
        if (!alive || !b) return;
        setBox(b);
        setPicked(b.picked);
        seen.current = b.items.map((x) => x.key);
        if (b.items.length) track('extra_show', { kind: 'sug', activity: activityId });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [activityId]);

  async function another() {
    if (more) return;
    Haptics.selectionAsync().catch(() => {});
    setMore(true);
    const b = await getSuggestions(activityId, seen.current);
    setMore(false);
    if (!b) return;
    seen.current = [...seen.current, ...b.items.map((x) => x.key)];
    setBox((cur) => (cur ? { ...cur, items: b.items } : b));
    setRecipe(null);
  }

  async function pick(s: Suggestion) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    track('extra_pick', { kind: 'sug', key: s.key, activity: activityId });
    if (s.action === 'rgame') {
      openRandomGames();
      chooseExtra('sug', s.key).catch(() => {});
      setPicked(s.key);
      return;
    }
    setBusy(s.key);
    if (s.action?.startsWith('recipe:')) {
      const r = await getRecipe([], s.action.slice(7));
      if (r) setRecipe(r);
    }
    const n = await chooseExtra('sug', s.key);
    setBusy(null);
    if (n !== null) setPicked(s.key);
  }

  if (!box || !box.items.length) return null;
  const kick = KICK[activityId] ?? KICK.bored;

  if (!open) {
    const done = box.items.find((x) => x.key === picked);
    return (
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
          track('extra_open', { kind: 'sug', activity: activityId });
        }}
        style={({ pressed }) => [styles.line, style, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={styles.lineText} numberOfLines={2}>
          {done ? `✓ ${done.emoji} ` : '💡 '}
          <Text style={styles.lineB}>{done ? (tr ? done.tr : done.en) : tr ? LINE[activityId]?.tr ?? LINE.bored.tr : LINE[activityId]?.en ?? LINE.bored.en}</Text>
        </Text>
        <Text style={styles.lineGo}>{tr ? 'Gör ›' : 'See ›'}</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.kick}>{tr ? kick.tr : kick.en}</Text>
      {box.items.map((s, i) => {
        const on = picked === s.key;
        const label = s.action === 'rgame' ? (tr ? 'Oyna ›' : 'Play ›') : s.action?.startsWith('recipe:') ? (tr ? 'Tarif ›' : 'Recipe ›') : tr ? 'Yapıyorum' : "I'll do it";
        return (
          <View key={s.key} style={[styles.sRow, i === box.items.length - 1 && { borderBottomWidth: 0 }]}>
            <Text style={styles.sEmoji}>{s.emoji}</Text>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sText}>{tr ? s.tr : s.en}</Text>
              {s.dur ? <Text style={styles.sMeta}>{tr ? `${s.dur} dk` : `${s.dur} min`}</Text> : null}
            </View>
            {on && s.action !== 'rgame' ? (
              <Text style={styles.sDone}>✓ {tr ? 'Yapıyorsun' : 'On it'}</Text>
            ) : (
              <Pressable onPress={() => pick(s)} disabled={!!busy} hitSlop={8} style={({ pressed }) => [styles.sBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                {busy === s.key ? <ActivityIndicator size="small" color={ACCENT} /> : <Text style={styles.sBtnText}>{label}</Text>}
              </Pressable>
            )}
          </View>
        );
      })}
      {recipe ? <RecipeView recipe={recipe} lang={lang} onClose={() => setRecipe(null)} compact /> : null}
      <Pressable onPress={another} disabled={more} hitSlop={8} accessibilityRole="button" style={{ marginTop: 8 }}>
        {more ? <ActivityIndicator size="small" color={ACCENT} /> : <Text style={styles.link}>🔁 {tr ? 'Başka öneriler' : 'Other ideas'}</Text>}
      </Pressable>
      {box.stats && box.stats.length ? (
        <View style={styles.stats}>
          <Text style={styles.kick}>{tr ? 'BUGÜN NE YAPMAYA KARAR VERDİLER' : 'WHAT PEOPLE CHOSE TODAY'}</Text>
          {box.stats.map((x) => (
            <View key={x.key} style={styles.statRow}>
              <Text style={styles.statText} numberOfLines={1}>
                {x.emoji} {tr ? x.tr : x.en}
              </Text>
              <Text style={styles.statPct}>%{x.pct}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function CookCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  const [top, setTop] = useState<RecipeTop | null>(null);
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef<string[]>([]);

  useEffect(() => {
    let alive = true;
    getRecipeTop()
      .then((t) => alive && setTop(t))
      .catch(() => {});
    track('extra_show', { kind: 'recipe' });
    return () => {
      alive = false;
    };
  }, []);

  async function open(next: boolean) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const r = await getRecipe(seen.current);
    setBusy(false);
    if (!r) return;
    seen.current = [...seen.current, r.key];
    setRecipe(r);
    track(next ? 'recipe_next' : 'recipe_open', { key: r.key });
  }

  if (recipe) return <RecipeView recipe={recipe} lang={lang} onNext={() => open(true)} onClose={() => setRecipe(null)} busy={busy} style={style} />;

  return (
    <View style={[styles.cookBox, style]}>
      <Pressable onPress={() => open(false)} disabled={busy} style={({ pressed }) => [styles.cookBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        {busy ? <ActivityIndicator color={NAVY} /> : <Text style={styles.cookBtnText}>🍲 {tr ? 'Ne pişirsem? Tarif ver' : 'What should I cook? Give me a recipe'}</Text>}
      </Pressable>
      {top ? (
        <Text style={styles.cookTop}>
          {tr ? `Bugün en çok seçilen: ${top.emoji} ${top.tr} · ${top.n} kişi` : `Most picked today: ${top.emoji} ${top.en} · ${top.n} people`}
        </Text>
      ) : null}
    </View>
  );
}

function RecipeView({
  recipe,
  lang,
  onNext,
  onClose,
  busy,
  compact,
  style,
}: {
  recipe: Recipe;
  lang: Lang;
  onNext?: () => void;
  onClose: () => void;
  busy?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const tr = (lang as string) === 'tr';
  const [mine, setMine] = useState(recipe.mine === recipe.key);
  const [n, setN] = useState(recipe.n);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMine(recipe.mine === recipe.key);
    setN(recipe.n);
  }, [recipe]);

  async function cookThis() {
    if (saving || mine) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setSaving(true);
    const c = await chooseExtra('recipe', recipe.key);
    setSaving(false);
    if (c === null) return;
    setMine(true);
    setN(c);
    track('recipe_pick', { key: recipe.key });
  }

  const meta = [recipe.mins ? (tr ? `${recipe.mins} dk` : `${recipe.mins} min`) : null, recipe.serves ? (tr ? `${recipe.serves} kişilik` : `serves ${recipe.serves}`) : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.recipe, compact && { marginTop: 10 }, style]}>
      <View style={styles.rHead}>
        <Text style={styles.kick}>{tr ? 'BU AKŞAM NE PİŞİRSEM?' : 'WHAT TO COOK'}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
          <Text style={styles.rClose}>✕</Text>
        </Pressable>
      </View>
      <Text style={styles.rName}>
        {recipe.emoji} {tr ? recipe.tr : recipe.en}
      </Text>
      {meta ? <Text style={styles.rMeta}>{meta}</Text> : null}
      <View style={styles.ings}>
        {recipe.ing.map((x) => (
          <Text key={x} style={styles.ing}>
            {x}
          </Text>
        ))}
      </View>
      {recipe.steps.map((s, i) => (
        <Text key={i} style={styles.step}>
          <Text style={{ fontFamily: F.bold, color: NAVY }}>{i + 1}. </Text>
          {s}
        </Text>
      ))}
      <View style={styles.rBtns}>
        {onNext ? (
          <Pressable onPress={onNext} disabled={busy} hitSlop={8} accessibilityRole="button">
            {busy ? <ActivityIndicator size="small" color={ACCENT} /> : <Text style={styles.link}>🔁 {tr ? 'Başka tarif' : 'Another'}</Text>}
          </Pressable>
        ) : (
          <View />
        )}
        <Pressable onPress={cookThis} disabled={saving || mine} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.link, mine && { color: '#1E8E5A' }]}>
            {mine ? `✓ ${tr ? 'Bunu yapıyorsun' : "You're making this"}` : `❤️ ${tr ? 'Bunu yapıyorum' : "I'm making this"}`}
            {n > 0 ? (tr ? ` · ${n} kişi` : ` · ${n}`) : ''}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#ffffff', borderRadius: 22, padding: 14 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  lineText: { flex: 1, fontFamily: F.medium, fontSize: 14, color: '#3D4160' },
  lineB: { fontFamily: F.bold, color: NAVY },
  lineGo: { fontFamily: F.bold, fontSize: 13.5, color: ACCENT },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  sRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  sEmoji: { fontSize: 24, width: 30, textAlign: 'center' },
  sText: { fontFamily: F.bold, fontSize: 14.5, lineHeight: 19, color: NAVY },
  sMeta: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginTop: 1 },
  sBtn: { paddingVertical: 6, paddingHorizontal: 4, minWidth: 64, alignItems: 'flex-end' },
  sBtnText: { fontFamily: F.bold, fontSize: 13, color: ACCENT },
  sDone: { fontFamily: F.bold, fontSize: 12.5, color: '#1E8E5A' },
  link: { fontFamily: F.bold, fontSize: 13.5, color: ACCENT },
  stats: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  statText: { fontFamily: F.medium, fontSize: 13.5, color: NAVY, flex: 1, marginRight: 8 },
  statPct: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  cookBox: { alignItems: 'stretch' },
  cookBtn: { backgroundColor: '#FFF4EA', borderRadius: 16, borderWidth: 2, borderColor: PEACH, paddingVertical: 13, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  cookBtnText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  cookTop: { fontFamily: F.medium, fontSize: 12.5, color: MUTED, textAlign: 'center', marginTop: 7 },
  recipe: { backgroundColor: '#FFF7EF', borderRadius: 20, padding: 14 },
  rHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rClose: { fontFamily: F.bold, fontSize: 16, color: MUTED },
  rName: { fontFamily: F.bold, fontSize: 18, color: NAVY, marginTop: 6 },
  rMeta: { fontFamily: F.medium, fontSize: 12.5, color: MUTED, marginTop: 2 },
  ings: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  ing: { fontFamily: F.bold, fontSize: 12, color: NAVY, backgroundColor: '#ffffff', borderRadius: 999, paddingVertical: 4, paddingHorizontal: 9, overflow: 'hidden' },
  step: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: '#374151', marginTop: 7 },
  rBtns: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
});
