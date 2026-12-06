// 1.6.6a: Avatar oluşturucu. Parça parça seçilir, 🎲 rastgele başlatır (arkadaşlarının parçalarından kaçınır).
// Bir arkadaşının avatarına çok benziyorsa kaydedilmez (sunucu da kontrol eder).
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarArt } from '@/components/AvatarArt';
import {
  BADGES, BEARDS, BGC, BROWS, EARS, EYES, FACES, FACEX, GLASSES, HAIRS, HATS, HC, MOUTHS, NOSES, PATS, SHIRTC, SHIRTS, SKIN,
  friendAvatars, getAvatar, getAvatarSlots, loadAvatars, myAvatarLoaded, randomAvatar, sameish, saveAvatarSlot, saveMyAvatar, switchAvatarSlot, useAvatar,
  type AvatarCfg, type AvatarSlots,
} from '@/lib/avatar';
import { track } from '@/lib/analytics';
import { claimPromptSlot } from '@/lib/firstVisit';

const INK = '#0F2A52';
const UNLOCK_SEEN_KEY = 'avatar_unlock_seen_v1'; // 1.6.6r: kutlaması gösterilen yuva sayısı
const MUTED = '#6B7185';
const ORANGE = '#F0602F';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

type Key = keyof AvatarCfg;
type Tab = { id: string; tr: string; en: string; key?: Key; list?: string[]; color?: { key: Key; colors: string[] }; badge?: boolean };
const TABS: Tab[] = [
  { id: 'hair', tr: 'Saç', en: 'Hair', key: 'hair', list: HAIRS, color: { key: 'hc', colors: HC } },
  { id: 'face', tr: 'Yüz · ten', en: 'Face', key: 'face', list: FACES, color: { key: 'skin', colors: SKIN } },
  { id: 'eyes', tr: 'Göz', en: 'Eyes', key: 'eyes', list: EYES },
  { id: 'brow', tr: 'Kaş', en: 'Brows', key: 'brow', list: BROWS },
  { id: 'mouth', tr: 'Ağız', en: 'Mouth', key: 'mouth', list: MOUTHS },
  { id: 'nose', tr: 'Burun', en: 'Nose', key: 'nose', list: NOSES },
  { id: 'beard', tr: 'Sakal', en: 'Beard', key: 'beard', list: BEARDS },
  { id: 'glass', tr: 'Gözlük', en: 'Glasses', key: 'glass', list: GLASSES },
  { id: 'hat', tr: 'Başlık', en: 'Hat', key: 'hat', list: HATS },
  { id: 'ear', tr: 'Küpe', en: 'Earrings', key: 'ear', list: EARS },
  { id: 'fx', tr: 'Detay', en: 'Details', key: 'fx', list: FACEX },
  { id: 'shirt', tr: 'Kıyafet', en: 'Outfit', key: 'shirt', list: SHIRTS, color: { key: 'sc', colors: SHIRTC } },
  { id: 'pat', tr: 'Arka plan', en: 'Background', key: 'pat', list: PATS, color: { key: 'bg', colors: BGC } },
  { id: 'badge', tr: 'Rozet', en: 'Badge', key: 'badge', list: BADGES, badge: true },
];

export function AvatarBuilder({ visible, onClose, lang, source }: { visible: boolean; onClose: () => void; lang: string; source?: string }) {
  const tr = lang !== 'en';
  const insets = useSafeAreaInsets();
  const [cfg, setCfg] = useState<AvatarCfg | null>(null);
  const [tab, setTab] = useState('hair');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [isTeam, setIsTeam] = useState(false);
  // 1.6.6r: 3 avatar yuvası (ödül)
  const [slots, setSlots] = useState<AvatarSlots | null>(null);
  const [edit, setEdit] = useState(0); // düzenlenen yuva
  const [lockInfo, setLockInfo] = useState<number | null>(null); // kilitli yuvaya dokunuldu
  const [reward, setReward] = useState<number | null>(null); // yeni açılan yuva kutlaması
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setMsg(null);
    setTab('hair');
    setLockInfo(null);
    setReward(null);
    track('avatar_open', { src: source ?? 'me' });
    loadAvatars(true).finally(() => {
      const m = getAvatar('me');
      setIsTeam(m?.t === 'team');
      setCfg(m && m.t !== 'team' ? m : randomAvatar(friendAvatars()));
    });
    getAvatarSlots().then(async (s) => {
      if (!s) return;
      setSlots(s);
      setEdit(s.active);
      const seen = Number((await AsyncStorage.getItem(UNLOCK_SEEN_KEY).catch(() => null)) ?? '1') || 1;
      if (s.unlocked > seen) {
        setReward(s.unlocked);
        track('avatar_slot_reward', { unlocked: s.unlocked });
        AsyncStorage.setItem(UNLOCK_SEEN_KEY, String(s.unlocked)).catch(() => {});
      }
    });
  }, [visible, source]);

  function pickSlot(i: number) {
    if (!slots) return;
    Haptics.selectionAsync().catch(() => {});
    setMsg(null);
    if (i + 1 > slots.unlocked) {
      setLockInfo(i);
      track('avatar_slot_locked', { slot: i, points: slots.points });
      return;
    }
    setLockInfo(null);
    setEdit(i);
    const c = i === slots.active ? getAvatar('me') : slots.slots[i];
    setCfg(c && c.t !== 'team' ? c : randomAvatar(friendAvatars()));
  }

  async function useSlot() {
    if (!slots || switching) return;
    const c = slots.slots[edit];
    if (!c) return;
    setSwitching(true);
    const r = await switchAvatarSlot(edit, c);
    setSwitching(false);
    track('avatar_slot_use', { slot: edit, ok: r.ok });
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const next = await getAvatarSlots();
      if (next) setSlots(next);
      return;
    }
    setMsg(
      r.error === 'limit'
        ? tr
          ? 'Bugün avatarını 5 kez değiştirdin. Yarın yine değiştirebilirsin.'
          : 'You changed your avatar 5 times today. Try again tomorrow.'
        : r.error === 'similar'
          ? tr
            ? `${r.name ?? 'Bir arkadaşın'} adlı arkadaşının avatarına çok benziyor. Bir iki parça değiştir 🙂`
            : `Too similar to ${r.name ?? 'a friend'}’s avatar.`
          : tr
            ? 'Değiştirilemedi. İnternetini kontrol edip tekrar dene.'
            : 'Couldn’t switch. Check your connection.',
    );
  }

  const cur = TABS.find((t) => t.id === tab)!;
  const set = (k: Key, v: any) => {
    Haptics.selectionAsync().catch(() => {});
    setMsg(null);
    setCfg((c) => (c ? { ...c, [k]: v, ...(k === 'hair' && v === 'hijab' ? { hat: 'none' } : {}), ...(k === 'hat' && v !== 'none' && c.hair === 'hijab' ? { hair: 'long' } : {}) } : c));
  };
  const dice = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setMsg(null);
    setCfg(randomAvatar(friendAvatars()));
  };
  const save = async () => {
    if (!cfg || saving) return;
    const clash = friendAvatars().find((a) => sameish(a, cfg));
    if (clash) {
      setMsg(tr ? 'Bir arkadaşının avatarına çok benziyor. Bir iki parça değiştir 🙂' : 'Too similar to a friend’s avatar. Change a part or two 🙂');
      return;
    }
    setSaving(true);
    // 1.6.6r: yuva sistemi yüklendiyse düzenlenen yuvaya kaydet (aktif değilse arkadaşların gördüğü değişmez)
    const isActive = !slots || edit === slots.active;
    const r = slots ? await saveAvatarSlot(edit, cfg, isActive) : await saveMyAvatar(cfg);
    setSaving(false);
    if (r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      track('avatar_save', { src: source ?? 'me', slot: slots ? edit : 0, active: isActive });
      if (isActive) {
        onClose();
        return;
      }
      const next = await getAvatarSlots();
      if (next) setSlots(next);
      setMsg(tr ? 'Kaydedildi. "Bu avatarı kullan" ile geçebilirsin.' : 'Saved. Tap "Use this avatar" to switch.');
      return;
    }
    setMsg(
      r.error === 'similar'
        ? tr
          ? `${r.name ?? 'Bir arkadaşın'} adlı arkadaşının avatarına çok benziyor. Bir iki parça değiştir 🙂`
          : `Too similar to ${r.name ?? 'a friend'}’s avatar. Change a part or two 🙂`
        : r.error === 'profile'
          ? tr
            ? 'Önce arkadaş profilini oluştur (Arkadaşlar sekmesi).'
            : 'Set up your friend profile first (Friends tab).'
          : tr
            ? 'Kaydedilemedi. İnternetini kontrol edip tekrar dene.'
            : 'Couldn’t save. Check your connection and try again.',
    );
  };

  const options = useMemo(() => {
    if (!cfg || !cur.key || !cur.list) return [];
    return cur.list.map((v) => ({ v, preview: { ...cfg, [cur.key as string]: v, ...(cur.badge ? {} : { badge: '' }) } as AvatarCfg }));
  }, [cfg, cur]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 10 }]}>
        <View style={styles.head}>
          <Text style={styles.title}>{tr ? 'Avatarım' : 'My avatar'}</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
            <Ionicons name="close" size={22} color={INK} />
          </Pressable>
        </View>

        {isTeam ? (
          <View style={styles.teamBox}>
            <AvatarArt cfg={getAvatar('me')!} size={150} />
            <Text style={styles.teamTitle}>{tr ? 'Şu An Ekibi avatarı' : 'Şu An Team avatar'}</Text>
            <Text style={styles.teamText}>{tr ? 'Bu hesaba özel. Herkes ekibi bu avatarla görür.' : 'Unique to this account.'}</Text>
          </View>
        ) : !cfg ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={INK} />
        ) : (
          <>
            {slots && !slots.team ? (
              <>
                {reward ? (
                  <View style={styles.reward}>
                    <Text style={styles.rewardText}>
                      {tr ? `🏆 Ödül kazandın: ${reward}. avatar yuvan açıldı!` : `🏆 Reward: avatar slot ${reward} unlocked!`}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.slots}>
                  {[0, 1, 2].map((i) => {
                    const locked = i + 1 > slots.unlocked;
                    const c = i === slots.active ? getAvatar('me') : slots.slots[i];
                    return (
                      <Pressable key={i} onPress={() => pickSlot(i)} style={styles.slot} accessibilityRole="button">
                        <View style={[styles.slotC, i === edit && !locked && styles.slotOn, locked && styles.slotLocked]}>
                          {locked ? (
                            <Text style={{ fontSize: 22 }}>🔒</Text>
                          ) : c && c.t !== 'team' ? (
                            <AvatarArt cfg={c} size={52} />
                          ) : (
                            <Ionicons name="add" size={24} color={MUTED} />
                          )}
                        </View>
                        <Text style={[styles.slotT, i === slots.active && styles.slotTOn]} numberOfLines={1}>
                          {locked
                            ? `🏆 ${slots.need[i]} ${tr ? 'puan' : 'pts'}`
                            : i === slots.active
                              ? tr
                                ? 'Kullanılıyor'
                                : 'In use'
                              : c
                                ? tr
                                  ? `${i + 1}. avatar`
                                  : `Avatar ${i + 1}`
                                : tr
                                  ? 'Boş'
                                  : 'Empty'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {lockInfo !== null ? (
                  <View style={styles.lock}>
                    <Text style={styles.lockT}>
                      {tr ? `🏆 Bu yuva ${slots.need[lockInfo]} puana ulaşınca ödül olarak açılır` : `🏆 Unlocks as a reward at ${slots.need[lockInfo]} points`}
                    </Text>
                    <View style={styles.bar}>
                      <View style={[styles.barIn, { width: `${Math.min(100, Math.round((slots.points / Math.max(1, slots.need[lockInfo])) * 100))}%` }]} />
                    </View>
                    <Text style={styles.lockS}>
                      {tr
                        ? `Puanın: ${slots.points} · ${Math.max(0, slots.need[lockInfo] - slots.points)} puan kaldı. Puan harcanmaz; Günün Sorusu, an seçmek, paylaşmak ve davet puan kazandırır.`
                        : `Your points: ${slots.points} · ${Math.max(0, slots.need[lockInfo] - slots.points)} to go. Points aren't spent.`}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
            <View style={[styles.prev, slots && !slots.team ? { height: 156 } : null]}>
              <AvatarArt cfg={cfg} size={slots && !slots.team ? 128 : 160} />
              <Pressable onPress={dice} style={({ pressed }) => [styles.dice, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                <Text style={styles.diceText}>🎲 {tr ? 'Zar at' : 'Shuffle'}</Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.tabs}>
              {TABS.map((t) => (
                <Pressable key={t.id} onPress={() => setTab(t.id)} style={[styles.tab, t.id === tab && styles.tabOn]} accessibilityRole="button">
                  <Text style={[styles.tabText, t.id === tab && styles.tabTextOn]}>{tr ? t.tr : t.en}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 12 }}>
              {cur.color ? (
                <View style={styles.sw}>
                  {cur.color.colors.map((c, i) => (
                    <Pressable
                      key={c + i}
                      onPress={() => set(cur.color!.key, i)}
                      style={[styles.swc, { backgroundColor: c }, cfg[cur.color!.key] === i && styles.swcOn]}
                      accessibilityRole="button"
                    />
                  ))}
                </View>
              ) : null}
              <View style={styles.grid}>
                {options.map(({ v, preview }) => {
                  const on = cfg[cur.key!] === v;
                  return (
                    <Pressable key={v || 'none'} onPress={() => set(cur.key!, v)} style={[styles.opt, on && styles.optOn]} accessibilityRole="button">
                      {cur.badge ? (
                        <Text style={{ fontSize: 28 }}>{v || '∅'}</Text>
                      ) : (
                        <AvatarArt cfg={preview} size={58} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {msg ? <Text style={styles.msg}>{msg}</Text> : null}
            {slots && edit !== slots.active && slots.slots[edit] ? (
              <Pressable onPress={useSlot} disabled={switching} style={({ pressed }) => [styles.use, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                {switching ? <ActivityIndicator color={INK} /> : <Text style={styles.useText}>{tr ? `Bu avatarı kullan · bugün ${slots.switchesLeft} hak` : `Use this avatar · ${slots.switchesLeft} left today`}</Text>}
              </Pressable>
            ) : null}
            <Pressable onPress={save} disabled={saving} style={({ pressed }) => [styles.save, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>{tr ? 'Kaydet' : 'Save'}</Text>}
            </Pressable>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2F3FA' },
  reward: { marginHorizontal: 16, marginBottom: 8, backgroundColor: '#FEF3C7', borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12 },
  rewardText: { fontFamily: F.bold, fontSize: 13.5, color: '#92400E', textAlign: 'center' },
  slots: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginBottom: 10 },
  slot: { alignItems: 'center', width: 78 },
  slotC: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'transparent', overflow: 'hidden' },
  slotOn: { borderColor: ORANGE },
  slotLocked: { backgroundColor: '#EEF0F4', borderStyle: 'dashed', borderColor: '#C7CBD6', borderWidth: 2 },
  slotT: { marginTop: 4, fontFamily: F.medium, fontSize: 11.5, color: MUTED },
  slotTOn: { fontFamily: F.bold, color: ORANGE },
  lock: { marginHorizontal: 16, marginBottom: 10, backgroundColor: '#fff', borderRadius: 16, padding: 12 },
  lockT: { fontFamily: F.bold, fontSize: 13.5, color: INK },
  lockS: { marginTop: 6, fontFamily: F.regular, fontSize: 12, color: MUTED, lineHeight: 16 },
  bar: { marginTop: 8, height: 8, borderRadius: 4, backgroundColor: '#E5E7EB', overflow: 'hidden' },
  barIn: { height: 8, borderRadius: 4, backgroundColor: ORANGE },
  use: { marginHorizontal: 16, marginBottom: 8, borderRadius: 16, paddingVertical: 13, alignItems: 'center', backgroundColor: '#fff', borderWidth: 1.5, borderColor: INK },
  useText: { fontFamily: F.bold, fontSize: 15, color: INK },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontFamily: F.bold, fontSize: 22, color: INK },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  prev: { marginHorizontal: 16, height: 196, borderRadius: 24, backgroundColor: '#FFF1E6', alignItems: 'center', justifyContent: 'center' },
  dice: { position: 'absolute', right: 10, top: 10, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 7, paddingHorizontal: 11 },
  diceText: { fontFamily: F.bold, fontSize: 13, color: INK },
  tabs: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  tab: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#fff' },
  tabOn: { backgroundColor: INK },
  tabText: { fontFamily: F.bold, fontSize: 13, color: MUTED },
  tabTextOn: { color: '#fff' },
  sw: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 12 },
  swc: { width: 32, height: 32, borderRadius: 16, borderWidth: 3, borderColor: '#fff' },
  swcOn: { borderColor: ORANGE },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { width: '23%', aspectRatio: 1, backgroundColor: '#fff', borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  optOn: { borderColor: ORANGE },
  msg: { fontFamily: F.medium, fontSize: 13, color: '#B42318', textAlign: 'center', paddingHorizontal: 20, paddingBottom: 6 },
  save: { marginHorizontal: 16, backgroundColor: ORANGE, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  saveText: { fontFamily: F.bold, fontSize: 16, color: '#fff' },
  teamBox: { alignItems: 'center', marginTop: 40, gap: 10, paddingHorizontal: 30 },
  teamTitle: { fontFamily: F.bold, fontSize: 18, color: INK },
  teamText: { fontFamily: F.regular, fontSize: 14, color: MUTED, textAlign: 'center' },
});

// 1.6.6a: Arkadaşlar listesinin üstünde "Avatarını yap" daveti (avatarı olmayanlara; "Sonra" bu açılışta gizler)
let nudgeHidden = false;
const SAMPLE: AvatarCfg[] = [
  { skin: 1, face: 'oval', hair: 'curly', hc: 3, eyes: 'happy', brow: 'arch', nose: 'dot', mouth: 'grin', beard: 'none', glass: 'round', hat: 'none', ear: 'none', fx: 'freckles', shirt: 'hoodie', sc: 2, bg: 1, pat: 'dots', badge: '' },
  { skin: 4, face: 'round', hair: 'bun', hc: 0, eyes: 'big', brow: 'flat', nose: 'round', mouth: 'smile', beard: 'none', glass: 'none', hat: 'none', ear: 'hoop', fx: 'none', shirt: 'tee', sc: 3, bg: 4, pat: 'none', badge: '' },
  { skin: 2, face: 'square', hair: 'quiff', hc: 1, eyes: 'dot', brow: 'thick', nose: 'line', mouth: 'smirk', beard: 'stubble', glass: 'none', hat: 'none', ear: 'none', fx: 'none', shirt: 'jacket', sc: 0, bg: 2, pat: 'waves', badge: '' },
];
export function AvatarNudge({ lang }: { lang: string }) {
  const tr = lang !== 'en';
  const mine = useAvatarState();
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(nudgeHidden);
  // 1.6.6p: ilk gün çıkmaz; sonra açılış başına en fazla bir "ara ara" kartı
  const [slotOk, setSlotOk] = useState(false);
  useEffect(() => {
    if (mine !== null || hide || slotOk) return;
    let alive = true;
    claimPromptSlot('avatar')
      .then((ok) => {
        if (!alive || !ok) return;
        setSlotOk(true);
        track('avatar_nudge', {});
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mine, hide, slotOk]);
  if (mine !== null || hide || !slotOk) return open ? <AvatarBuilder visible lang={lang} source="nudge" onClose={() => setOpen(false)} /> : null;
  return (
    <View style={nStyles.nudge}>
      <View style={{ flexDirection: 'row', marginRight: 4 }}>
        {SAMPLE.map((c, i) => (
          <View key={i} style={{ marginLeft: i ? -12 : 0 }}>
            <AvatarArt cfg={c} size={34} />
          </View>
        ))}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={nStyles.nTitle}>{tr ? 'Avatarını yap ✨' : 'Make your avatar ✨'}</Text>
        <Text style={nStyles.nSub} numberOfLines={2}>
          {tr ? 'Arkadaşların seni listede bununla görür.' : 'Friends will see you with it.'}
        </Text>
      </View>
      <Pressable
        onPress={() => {
          Haptics.selectionAsync().catch(() => {});
          setOpen(true);
        }}
        style={({ pressed }) => [nStyles.nBtn, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={nStyles.nBtnText}>{tr ? 'Yap' : 'Make'}</Text>
      </Pressable>
      <Pressable
        onPress={() => {
          nudgeHidden = true;
          setHide(true);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={tr ? 'Sonra' : 'Later'}
      >
        <Ionicons name="close" size={18} color={MUTED} />
      </Pressable>
      <AvatarBuilder visible={open} lang={lang} source="nudge" onClose={() => setOpen(false)} />
    </View>
  );
}

// undefined = henüz yüklenmedi, null = avatarı yok
function useAvatarState(): AvatarCfg | null | undefined {
  const a = useAvatar('me');
  return a ?? (myAvatarLoaded() ? null : undefined);
}

const nStyles = StyleSheet.create({
  nudge: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF6EF', borderRadius: 18, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: '#FFE1CC' },
  nTitle: { fontFamily: F.bold, fontSize: 14.5, color: INK },
  nSub: { fontFamily: F.regular, fontSize: 12.5, color: MUTED, marginTop: 1 },
  nBtn: { backgroundColor: ORANGE, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 14 },
  nBtnText: { fontFamily: F.bold, fontSize: 13.5, color: '#fff' },
});
