// 1.6.9w: "Sana benzeyenler" kartı ve listesi.
// - strip: an seçtikten sonra sonuç ekranında yatay kayan kartlar (en benzer 10 kişi) + "Tümünü gör"
// - list: Arkadaşlar > Sana benzeyenler sekmesinde tam liste
// Her kişide "Kabul et" ve "Bir daha gösterme". İki taraf da kabul edince arkadaş olunur, kutlama ekranı açılır.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { awardBadges } from '@/lib/badges';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { openTabFromNotification } from '@/lib/ask';
import {
  answerSimilar,
  clearSimilarCache,
  commonEmojis,
  commonLine,
  getSimilar,
  onSimilarChange,
  requestSimilarSeg,
  similarWho,
  type SimilarItem,
  type SimilarList,
} from '@/lib/similar';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';

const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const PEACH_BG = '#FFF4EA';
const MUTED = '#7A7F94';
const GREEN = '#1E8E5A';
const AVATARS = ['🙂', '😊', '😎', '🤗', '😌'];

type RowSt = 'idle' | 'busy' | 'waiting' | 'err';
type Match = { u: string; name: string; age: string | null; occ: string | null; count: number };

export function SimilarPeople({
  mode,
  lang,
  style,
  onOpenAll,
  onGoNow,
  reloadKey,
}: {
  mode: 'strip' | 'list';
  lang: Lang;
  style?: StyleProp<ViewStyle>;
  onOpenAll?: () => void; // strip: "Tümünü gör"
  onGoNow?: () => void; // list: henüz an seçmediyse
  reloadKey?: string | null; // strip: seçilen an değişince yeniden yükle
}) {
  const tr = (lang as string) === 'tr';
  const [data, setData] = useState<SimilarList | null>(null);
  const [rows, setRows] = useState<Record<string, RowSt>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [dailyFull, setDailyFull] = useState(false);
  const [offered, setOffered] = useState(false); // 1.7.0g: teklif gidince "kabul edince haber verelim mi?" // 1.7.0e: günlük 3 teklif doldu: düğmeler "Yarın" olur
  const [profileOpen, setProfileOpen] = useState(false);
  const [match, setMatch] = useState<Match | null>(null);
  const pendingAfterProfile = useRef<SimilarItem | null>(null);
  const alive = useRef(true);
  const shownOnce = useRef(false);

  const load = useCallback(async (force = false) => {
    const d = await getSimilar(force);
    if (!alive.current) return;
    setData(d);
    if (!shownOnce.current && d.state !== 'error') {
      shownOnce.current = true;
      track('similar_shown', { mode, state: d.state, n: d.count, inc: d.items.filter((x) => x.incoming).length });
    }
  }, [mode]);

  useEffect(() => {
    alive.current = true;
    // sonuç ekranında an az önce kaydedildi: sunucuya ulaşması için kısa bekle
    const t = setTimeout(() => load(mode === 'strip'), mode === 'strip' ? 1500 : 0);
    const off = onSimilarChange(() => {
      getSimilar().then((d) => alive.current && setData(d));
    });
    return () => {
      alive.current = false;
      clearTimeout(t);
      off();
    };
  }, [load, mode, reloadKey]);

  async function answer(it: SimilarItem, yes: boolean) {
    if (rows[it.u] === 'busy') return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setMsg(null);
    setRows((r) => ({ ...r, [it.u]: 'busy' }));
    const r = await answerSimilar(it.u, yes);
    if (!alive.current) return;
    track('similar_answer', { yes, inc: it.incoming, mode, result: r.ok ? (r.matched ? 'matched' : 'waiting') : r.error });
    if (!yes) return; // liste onSimilarChange ile güncellenir
    if (r.ok && r.matched) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMatch({ u: it.u, name: r.name, age: r.age, occ: r.occ, count: r.count });
      if (r.count >= 3) awardBadges(['benzer_ruh']).catch(() => {});
      return;
    }
    if (r.ok) {
      setRows((x) => ({ ...x, [it.u]: 'waiting' }));
      setOffered(true);
      return;
    }
    if (r.error === 'profile') {
      setRows((x) => ({ ...x, [it.u]: 'idle' }));
      pendingAfterProfile.current = it;
      setProfileOpen(true);
      return;
    }
    setRows((x) => ({ ...x, [it.u]: r.error === 'daily' ? 'idle' : 'err' }));
    if (r.error === 'daily') setDailyFull(true);
    setMsg(
      r.error === 'daily'
        ? tr
          ? 'Bugünlük 3 teklif hakkını kullandın, yarın yine dene.'
          : "You've used today's 3 offers."
        : r.error === 'limit'
          ? tr
            ? 'Arkadaş sınırına ulaşıldı.'
            : 'Friend limit reached.'
          : r.error === 'gone' || r.error === 'already'
            ? tr
              ? 'Bu kişi artık uygun değil.'
              : 'This person is no longer available.'
            : tr
              ? 'Bağlantı yok, biraz sonra tekrar dene.'
              : 'No connection, try again later.'
    );
  }

  function openAll() {
    Haptics.selectionAsync().catch(() => {});
    track('similar_all', {});
    requestSimilarSeg();
    if (onOpenAll) onOpenAll();
    else openTabFromNotification('friends');
  }

  const profileSheet = (
    <FriendProfileSheet
      visible={profileOpen}
      lang={lang}
      onClose={(saved) => {
        setProfileOpen(false);
        const it = pendingAfterProfile.current;
        pendingAfterProfile.current = null;
        if (saved) {
          clearSimilarCache();
          load(true).then(() => {
            if (it) setTimeout(() => answer(it, true), 250);
          });
        }
      }}
    />
  );

  const celebration = (
    <Modal visible={!!match} transparent animationType="fade" onRequestClose={() => setMatch(null)} statusBarTranslucent>
      <View style={s.modalRoot}>
        <View style={s.modalCard}>
          <Text style={{ fontSize: 46, textAlign: 'center' }}>🤝</Text>
          <Text style={s.mTitle}>{match ? (tr ? `${match.name} ile arkadaş oldunuz` : `You and ${match.name} are friends`) : ''}</Text>
          {match ? <Text style={s.mSub}>{similarWho(match, lang)}</Text> : null}
          <Text style={s.mSub}>{tr ? 'Günlük anlarınız çok benziyor' : 'Your daily moments are very alike'}</Text>
          <View style={s.rewRow}>
            <Text style={s.rew}>+30 {tr ? 'puan' : 'points'}</Text>
            {match && match.count >= 3 ? <Text style={s.rew}>🏅 {tr ? 'Benzer Ruh rozeti' : 'Kindred Spirit badge'}</Text> : null}
          </View>
          <View style={s.unl}>
            <Text style={s.unlHead}>{tr ? 'Artık açıldı:' : 'Now unlocked:'}</Text>
            <Text style={s.unlLine}>{tr ? '👀 Anlarını canlı görürsün' : '👀 See their moments live'}</Text>
            <Text style={s.unlLine}>{tr ? '💬 Hazır mesajlarla yazışırsınız' : '💬 Chat with quick messages'}</Text>
            <Text style={s.unlLine}>{tr ? '🎮 Birlikte oyun oynarsınız' : '🎮 Play games together'}</Text>
            <Text style={s.unlLine}>{tr ? '🔥 Aynı anı seçince ikinize "aynı anda!" bildirimi' : '🔥 A "same moment!" alert when you both pick it'}</Text>
          </View>
          <Pressable
            onPress={() => {
              const id = match?.u;
              setMatch(null);
              track('similar_first_msg', {});
              if (id) {
                openChatFromNotification(id, null);
                openTabFromNotification('inbox');
              }
            }}
            style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={s.btnText}>{match ? (tr ? `👋 ${match.name}'e ilk mesajı gönder` : `👋 Send ${match.name} a first message`) : ''}</Text>
          </Pressable>
          <Pressable onPress={() => setMatch(null)} hitSlop={10} accessibilityRole="button">
            <Text style={s.later}>{tr ? 'Sonra' : 'Later'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );

  const body = (() => {
  if (!data) {
    if (mode === 'list')
      return (
        <View style={[{ paddingVertical: 30, alignItems: 'center' }, style]}>
          <ActivityIndicator color={NAVY} />
        </View>
      );
    return null;
  }

  // ---- Profil yok: merak uyandıran sayı + profil oluştur ----
  if (data.state === 'profile') {
    if (!data.count) return mode === 'list' ? <EmptyNote lang={lang} style={style} /> : null;
    return (
      <View style={[s.card, style]}>
        <Text style={s.kick}>{tr ? '👥 SANA BENZEYENLER' : '👥 PEOPLE LIKE YOU'}</Text>
        <Text style={s.title}>
          {tr ? `Günlük anları sana benzeyen ${data.count} kişi var 👀` : `${data.count} people have daily moments like yours 👀`}
        </Text>
        <Text style={s.note}>{tr ? 'Görmek ve arkadaş olmak için kısa profilini oluştur.' : 'Create your short profile to see them and become friends.'}</Text>
        <Pressable onPress={() => setProfileOpen(true)} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={s.btnText}>{tr ? 'Profilimi oluştur' : 'Create my profile'}</Text>
        </Pressable>
        {profileSheet}
      </View>
    );
  }

  if (data.state === 'nopicks') {
    if (mode !== 'list') return null;
    return (
      <View style={[s.card, style]}>
        <Text style={s.title}>{tr ? 'Anını seç, sana benzeyenleri bulalım' : "Pick your moment and we'll find people like you"}</Text>
        <Text style={s.note}>{tr ? 'Son 7 günde seçtiğin anlara göre eşleşirsin.' : 'You match by the moments you picked in the last 7 days.'}</Text>
        {onGoNow ? (
          <Pressable onPress={onGoNow} style={({ pressed }) => [s.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={s.btnText}>{tr ? 'Anımı seç' : 'Pick my moment'}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const items = data.items;
  if (data.state !== 'ok' || !items.length) return mode === 'list' ? <EmptyNote lang={lang} style={style} /> : null;

  const actions = (it: SimilarItem, compact: boolean) => {
    const st = rows[it.u] ?? 'idle';
    if (dailyFull && !it.incoming && !(st === 'waiting' || it.sent))
      return <Text style={[s.sent, compact && { marginTop: 8 }]}>{tr ? '🔒 Yarın' : '🔒 Tomorrow'}</Text>;
    if (st === 'waiting' || it.sent)
      return <Text style={[s.sent, compact && { marginTop: 8 }]}>{tr ? '⏳ Cevap bekleniyor' : '⏳ Waiting'}</Text>;
    return (
      <View style={compact ? { marginTop: 8 } : s.actCol}>
        <Pressable
          onPress={() => answer(it, true)}
          disabled={st === 'busy'}
          style={({ pressed }) => [compact ? s.btnSm : s.btnMini, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          {st === 'busy' ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={s.btnSmText}>{tr ? 'Kabul et' : 'Accept'}</Text>}
        </Pressable>
        <Pressable onPress={() => answer(it, false)} hitSlop={8} accessibilityRole="button">
          <Text style={s.hide}>{tr ? 'Bir daha gösterme' : "Don't show again"}</Text>
        </Pressable>
      </View>
    );
  };

  if (mode === 'strip') {
    const top = items.slice(0, 10);
    return (
      <View style={[s.card, style]}>
        <View style={s.hd}>
          <Text style={s.title}>{tr ? '👥 Sana benzeyenler' : '👥 People like you'}</Text>
          <Text style={s.pill}>{tr ? `${data.count} kişi` : `${data.count}`}</Text>
        </View>
        <Text style={s.note}>{tr ? 'Günlük anları seninkine çok benziyor' : 'Their daily moments are very like yours'}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 10, paddingRight: 4 }}>
          {top.map((it, i) => (
            <View key={it.u} style={s.m}>
              <View style={s.av}>
                <Text style={{ fontSize: 18 }}>{AVATARS[i % AVATARS.length]}</Text>
              </View>
              {it.incoming ? <Text style={s.inc}>{tr ? '👀 Seni kabul etti' : '👀 Accepted you'}</Text> : null}
              <Text style={s.who} numberOfLines={1}>
                {similarWho(it, lang)}
              </Text>
              {it.common.map((c) => (
                <Text key={c.a} style={s.common} numberOfLines={1}>
                  {commonLine(c, lang)}
                </Text>
              ))}
              {actions(it, true)}
            </View>
          ))}
        </ScrollView>
        {msg ? <Text style={s.warn}>{msg}</Text> : null}
        {offered ? (
        <NotifNudge
          id="similar:offer"
          source="similar"
          title={tr ? '🔔 Teklifin kabul edilince haber verelim mi?' : '🔔 Want us to tell you when your offer is accepted?'}
          okText={tr ? '✓ Tamam, kabul edilince haber vereceğiz.' : "✓ Done, we'll let you know."}
          preview={tr ? '🎉 Sana benzeyen biriyle arkadaş oldun! Günlük anlarınız çok benziyor 🤝' : '🎉 You matched with someone like you! 🤝'}
          lang={lang}
          style={{ marginTop: 10 }}
        />
      ) : null}
        <Pressable onPress={openAll} hitSlop={8} accessibilityRole="button">
          <Text style={s.all}>{tr ? 'Tümünü gör ›' : 'See all ›'}</Text>
        </Pressable>
        <Text style={s.foot}>{tr ? 'İkiniz de kabul edince arkadaş olursunuz; adınız o zaman görünür.' : 'You become friends when you both accept; names show then.'}</Text>
        {profileSheet}
      </View>
    );
  }

  return (
    <View style={style}>
      {offered ? (
        <NotifNudge
          id="similar:offer"
          source="similar"
          title={tr ? '🔔 Teklifin kabul edilince haber verelim mi?' : '🔔 Want us to tell you when your offer is accepted?'}
          okText={tr ? '✓ Tamam, kabul edilince haber vereceğiz.' : "✓ Done, we'll let you know."}
          preview={tr ? '🎉 Sana benzeyen biriyle arkadaş oldun! Günlük anlarınız çok benziyor 🤝' : '🎉 You matched with someone like you! 🤝'}
          lang={lang}
          style={{ marginTop: 0, marginBottom: 10 }}
        />
      ) : null}
      {dailyFull ? <Text style={[s.warn, { marginTop: 0, marginBottom: 10 }]}>{tr ? '🔒 Bugünlük 3 teklif hakkını kullandın. Yarın yeni teklif gönderebilirsin; sana gelen teklifleri kabul etmek her zaman açık.' : "🔒 You've used today's 3 offers. Accepting incoming offers is always open."}</Text> : null}
      {/* 1.7.0d: gelen / önerilen / gönderdiğin teklifler ayrı başlıklarla */}
      {(
        [
          {
            k: 'in',
            title: tr ? '👀 Sana teklif gönderenler' : '👀 Sent you an offer',
            sub: tr ? 'Kabul edersen hemen arkadaş olursunuz.' : 'Accept and you become friends.',
            list: items.filter((x) => x.incoming),
          },
          {
            k: 'new',
            title: tr ? '✨ Sana benzeyenler' : '✨ People like you',
            sub: tr ? '"Kabul et" deyince teklifin gider; o da kabul ederse arkadaş olursunuz. Günde 3 teklif.' : 'Accept sends an offer; if they accept too, you become friends. 3 a day.',
            list: items.filter((x) => !x.incoming && !(x.sent || rows[x.u] === 'waiting')),
          },
          {
            k: 'sent',
            title: tr ? '⏳ Teklif gönderdiklerin' : '⏳ Offers you sent',
            sub: tr ? 'Cevap bekleniyor. 3 gün içinde kabul edilmezse sessizce düşer.' : 'Waiting. Expires quietly after 3 days.',
            list: items.filter((x) => !x.incoming && (x.sent || rows[x.u] === 'waiting')),
          },
        ] as const
      )
        .filter((g) => g.list.length)
        .map((g) => (
          <View key={g.k} style={{ marginBottom: 12 }}>
            <Text style={s.grpTitle}>{g.title}</Text>
            <Text style={s.grpSub}>{g.sub}</Text>
            <View style={s.listCard}>
              {g.list.map((it, i) => (
                <View key={it.u} style={[s.it, i > 0 && s.itLine]}>
                  <View style={s.av}>
                    <Text style={{ fontSize: 18 }}>{AVATARS[i % AVATARS.length]}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.who}>{similarWho(it, lang)}</Text>
                    <Text style={s.sm} numberOfLines={2}>
                      {it.common.map((c) => commonLine(c, lang)).join('  ·  ') || commonEmojis(it.common)}
                    </Text>
                  </View>
                  {actions(it, false)}
                </View>
              ))}
            </View>
          </View>
        ))}
      {msg ? <Text style={s.warn}>{msg}</Text> : null}
      <Text style={s.foot}>{tr ? 'Ne kadar çok an seçersen o kadar iyi eşleşirsin. Ad, ikiniz de kabul edince görünür.' : 'The more moments you pick, the better you match. Names show when you both accept.'}</Text>
      {profileSheet}
    </View>
  );
  })();
  return (
    <>
      {body}
      {celebration}
    </>
  );
}

function EmptyNote({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) === 'tr';
  return (
    <View style={[s.card, style]}>
      <Text style={s.title}>{tr ? 'Şimdilik yeni öneri yok' : 'No new suggestions right now'}</Text>
      <Text style={s.note}>{tr ? 'Farklı saatlerde an seçtikçe sana benzeyen yeni kişiler burada çıkacak.' : 'As you pick moments at different times, new people like you will show up here.'}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: PEACH_BG, borderRadius: 22, borderWidth: 2, borderColor: PEACH, padding: 14 },
  kick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.9, color: '#B5651D' },
  hd: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: F.bold, fontSize: 16, lineHeight: 22, color: NAVY, flexShrink: 1 },
  pill: { fontFamily: F.bold, fontSize: 11.5, color: NAVY, backgroundColor: '#FFE3CF', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, overflow: 'hidden' },
  note: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: MUTED, marginTop: 3 },
  m: { width: 210, backgroundColor: '#ffffff', borderRadius: 16, padding: 11 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFE3CF', alignItems: 'center', justifyContent: 'center' },
  inc: { fontFamily: F.bold, fontSize: 11.5, color: GREEN, marginTop: 6 },
  who: { fontFamily: F.bold, fontSize: 14, color: NAVY, marginTop: 6 },
  common: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: '#3B4152', marginTop: 2 },
  btnSm: { backgroundColor: PEACH, borderRadius: 12, paddingVertical: 9, alignItems: 'center', minHeight: 36, justifyContent: 'center' },
  btnMini: { backgroundColor: PEACH, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 7, alignItems: 'center', minHeight: 32, justifyContent: 'center' },
  btnSmText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  hide: { fontFamily: F.medium, fontSize: 11.5, color: MUTED, textAlign: 'center', marginTop: 7 },
  sent: { fontFamily: F.bold, fontSize: 12.5, color: MUTED },
  actCol: { alignItems: 'center', minWidth: 96 },
  all: { fontFamily: F.bold, fontSize: 13, color: NAVY, textAlign: 'center', marginTop: 11 },
  foot: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, marginTop: 8, textAlign: 'center' },
  warn: { fontFamily: F.bold, fontSize: 13, lineHeight: 18, color: '#B5651D', marginTop: 9 },
  btn: { backgroundColor: PEACH, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 12 },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  grpTitle: { fontFamily: F.bold, fontSize: 14, color: NAVY, marginTop: 4 },
  grpSub: { fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: MUTED, marginTop: 2, marginBottom: 6 },
  listCard: { backgroundColor: '#ffffff', borderRadius: 18, paddingHorizontal: 12 },
  it: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  itLine: { borderTopWidth: 1, borderTopColor: '#EEF0F5' },
  sm: { fontFamily: F.medium, fontSize: 12, lineHeight: 17, color: MUTED, marginTop: 2 },
  modalRoot: { flex: 1, backgroundColor: 'rgba(15,42,82,0.88)', justifyContent: 'center', paddingHorizontal: 22 },
  modalCard: { backgroundColor: '#ffffff', borderRadius: 24, padding: 20, borderWidth: 2, borderColor: PEACH },
  mTitle: { fontFamily: F.bold, fontSize: 20, color: NAVY, textAlign: 'center', marginTop: 6 },
  mSub: { fontFamily: F.medium, fontSize: 13.5, color: MUTED, textAlign: 'center', marginTop: 3 },
  rewRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12 },
  rew: { fontFamily: F.bold, fontSize: 12.5, color: GREEN, backgroundColor: '#ECFDF3', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5, overflow: 'hidden' },
  unl: { backgroundColor: '#F7F8FB', borderRadius: 14, padding: 12, marginTop: 12, gap: 4 },
  unlHead: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  unlLine: { fontFamily: F.medium, fontSize: 13, lineHeight: 19, color: '#3B4152' },
  later: { fontFamily: F.medium, fontSize: 13.5, color: MUTED, textAlign: 'center', marginTop: 12 },
});
