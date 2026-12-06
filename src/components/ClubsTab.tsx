// 1.6.6v: Mesajlar › Kulüpler. Sadece o anki anının kulübüne girilir; kulüp an seçtirmez.
// Girince anın bu dönem için kilitlenir (deneme yanılma yok). Sayı yok: yoğunluk + oranlar.
// Sürekli yoklama yok: liste açılınca ve kulüp ekranı açılınca bir kez yüklenir.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { activityName, type Lang } from '@/lib/i18n';
import {
  clubAnswer,
  clubEnter,
  clubPost,
  clubReact,
  clubReport,
  clubVote,
  getClubWall,
  getClubs,
  type Club,
  type ClubDensity,
  type ClubLine,
  type ClubPost,
  type ClubWall,
  type ClubsState,
} from '@/lib/clubs';
import { track } from '@/lib/analytics';

const INK = '#0F2A52';
const MUTED = '#6B7280';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

const DENS: Record<ClubDensity, { tr: string; en: string; dots: string; bg: string; fg: string }> = {
  calm: { tr: 'Sakin', en: 'Calm', dots: '●', bg: '#E0F2FE', fg: '#0369A1' },
  busy: { tr: 'Hareketli', en: 'Lively', dots: '●●', bg: '#FEF3C7', fg: '#92400E' },
  crowd: { tr: 'Kalabalık', en: 'Crowded', dots: '●●●', bg: '#FFE4E6', fg: '#BE123C' },
};

function DensChip({ d, tr, light }: { d: ClubDensity; tr: boolean; light?: boolean }) {
  const x = DENS[d];
  return (
    <View style={[s.dens, { backgroundColor: light ? 'rgba(255,255,255,0.2)' : x.bg }]}>
      <Text style={[s.densText, { color: light ? '#fff' : x.fg }]}>
        {x.dots} {tr ? x.tr : x.en}
      </Text>
    </View>
  );
}

export function ClubsTab({ lang, onGoNow }: { lang: Lang; onGoNow: () => void }) {
  const tr = (lang as string) !== 'en';
  const [st, setSt] = useState<ClubsState | null>(null);
  const [failed, setFailed] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Club | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const r = await getClubs();
    if (!alive.current) return;
    if (r) {
      setSt(r);
      setFailed(false);
    } else setFailed(true);
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    track('clubs_open', {});
    return () => {
      alive.current = false;
    };
  }, [load]);

  function tapClub(c: Club) {
    Haptics.selectionAsync().catch(() => {});
    setMsg(null);
    if (!st?.myActivity) {
      setMsg(tr ? '⚡ Önce anını seç, kulübün açılsın.' : '⚡ Pick your moment first to open your club.');
      return;
    }
    if (c.activity !== st.myActivity) {
      track('club_locked_tap', { club: c.id });
      const names = c.acts.length ? c.acts.map((a) => activityName(a, lang)).join(', ') : tr ? 'kulübü olmayan anlar' : 'moments without a club';
      setMsg(
        tr
          ? `${c.emoji} ${c.nameTr} şu anlara açık: ${names}. Senin anın: ${activityName(st.myActivity, lang)}.`
          : `${c.emoji} ${c.nameEn} is for: ${names}. Your moment: ${activityName(st.myActivity, lang)}.`
      );
      return;
    }
    if (c.entered) {
      setOpenId(c.id);
      return;
    }
    setConfirm(c);
  }

  async function doEnter() {
    if (!confirm || busy) return;
    setBusy(true);
    const ok = await clubEnter(confirm.id);
    setBusy(false);
    const id = confirm.id;
    setConfirm(null);
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await load();
      setTimeout(() => alive.current && setOpenId(id), 300);
    } else {
      setMsg(tr ? 'Kulübe girilemedi. Anın değişmiş olabilir, tekrar dene.' : "Couldn't enter. Your moment may have changed.");
      load();
    }
  }

  const open = st?.clubs.find((c) => c.id === openId) ?? null;

  return (
    <View>
      {!st && !failed ? <ActivityIndicator color={INK} style={{ marginTop: 30 }} /> : null}
      {failed && !st ? (
        <Pressable onPress={load} style={s.retry} accessibilityRole="button">
          <Text style={s.retryText}>{tr ? 'Kulüpler yüklenemedi · tekrar dene' : "Couldn't load clubs · retry"}</Text>
        </Pressable>
      ) : null}
      {st && !st.myActivity ? (
        <View style={s.gate}>
          <Text style={s.gateTitle}>{tr ? '⚡ Önce anını seç, kulübün açılsın' : '⚡ Pick your moment to open your club'}</Text>
          <Pressable onPress={onGoNow} style={s.gateBtn} accessibilityRole="button">
            <Text style={s.gateBtnText}>{tr ? 'An seç ›' : 'Pick a moment ›'}</Text>
          </Pressable>
        </View>
      ) : null}
      {msg ? <Text style={s.msg}>{msg}</Text> : null}
      {(st?.clubs ?? []).map((c) => {
        const mine = !!st?.myActivity && c.activity === st.myActivity;
        return (
          <Pressable key={c.id} onPress={() => tapClub(c)} style={[s.card, mine && { borderColor: c.color, borderWidth: 2 }, !mine && { opacity: 0.6 }]} accessibilityRole="button">
            <View style={[s.emo, { backgroundColor: c.color + '1A' }]}>
              <Text style={{ fontSize: 22 }}>{c.emoji}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <DensChip d={c.density} tr={tr} />
              <Text style={s.name} numberOfLines={1}>
                {tr ? c.nameTr : c.nameEn}
              </Text>
              <Text style={s.sub} numberOfLines={1}>
                {mine ? (tr ? 'Senin anın · ' : 'Your moment · ') + activityName(c.activity, lang) : c.acts.length ? c.acts.map((a) => activityName(a, lang)).join(' · ') : tr ? 'Diğer tüm anlar' : 'All other moments'}
              </Text>
            </View>
            {mine ? <Text style={[s.go, { color: c.color }]}>{c.entered ? (tr ? 'Aç ›' : 'Open ›') : tr ? 'Gir ›' : 'Enter ›'}</Text> : <Text style={{ fontSize: 15 }}>🔒</Text>}
          </Pressable>
        );
      })}
      {st ? <Text style={s.hint}>{tr ? '🔒 Kulübe girmek için o anı seçmiş olmalısın' : '🔒 You need to be in that moment to enter'}</Text> : null}

      {/* Giriş onayı: an kilidi */}
      <Modal visible={!!confirm} transparent animationType="slide" onRequestClose={() => setConfirm(null)} statusBarTranslucent>
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setConfirm(null)} />
          {confirm ? (
            <View style={s.sheet}>
              <Text style={{ fontSize: 40, textAlign: 'center' }}>{confirm.emoji}</Text>
              <Text style={s.sheetTitle}>{tr ? `${confirm.nameTr}'ne giriyorsun` : `Entering ${confirm.nameEn}`}</Text>
              <Text style={s.sheetText}>
                {tr
                  ? 'Kulüptekiler gerçekten şu an bu anı yaşayanlar. Girince anın bu dönem için kilitlenir; başka kulübe geçmek için yeni anını seçme süresini beklersin.'
                  : "Everyone here is really in this moment. Entering locks your moment for this period; to switch clubs you'll wait for your next pick."}
              </Text>
              <Pressable onPress={doEnter} disabled={busy} style={[s.btn, { backgroundColor: confirm.color }]} accessibilityRole="button">
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>{tr ? 'Gir, anım kilitlensin' : 'Enter, lock my moment'}</Text>}
              </Pressable>
              <Pressable onPress={() => setConfirm(null)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }} accessibilityRole="button">
                <Text style={s.cancel}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>

      {open ? <ClubScreen club={open} lang={lang} onClose={() => setOpenId(null)} onChanged={load} /> : null}
    </View>
  );
}

// 1.6.6w: takımlar satır satır (renk tonlarına bakmadan okunur): ad + kendi çubuğu + "önde / yakın takipte / az"
function ShareBar({ items, color, tr }: { items: { key: string; share: number; label: string }[]; color: string; tr: boolean }) {
  const top = items[0]?.share || 1;
  const rows = items.slice(0, 4);
  return (
    <View style={{ marginTop: 8, gap: 8 }}>
      {rows.map((it, i) => {
        const rel = it.share / top;
        const tag = i === 0 ? (tr ? 'önde' : 'leading') : rel >= 0.7 ? (tr ? 'yakın takipte' : 'close behind') : rel >= 0.3 ? (tr ? 'takipte' : 'behind') : tr ? 'az' : 'few';
        return (
          <View key={it.key}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={[s.rowLabel, i === 0 && { fontFamily: F.bold }]} numberOfLines={1}>
                {it.label}
              </Text>
              <Text style={[s.rowTag, i === 0 && { color, fontFamily: F.bold }]}>{tag}</Text>
            </View>
            <View style={s.rowTrack}>
              <View style={{ width: `${Math.max(6, Math.round(rel * 100))}%`, height: 8, borderRadius: 4, backgroundColor: i === 0 ? color : '#94A3B8' }} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

type Tab = 'wall' | 'q' | 'teams';
function ago(m: number, tr: boolean) {
  if (m < 1) return tr ? 'şimdi' : 'now';
  if (m < 60) return tr ? `${m} dk` : `${m}m`;
  return tr ? `${Math.floor(m / 60)} sa` : `${Math.floor(m / 60)}h`;
}

// 1.6.6x: kulüp içi: Duvar (sessiz kulüplerde Masa) · Saatin sorusu · Takımlar. Yazı serbest değil: hazır satırlar.
// Yoklama yok: açılınca yüklenir, aşağı çekince yenilenir; kendi hareketinden sonra bir kez yenilenir.
function ClubScreen({ club, lang, onClose, onChanged }: { club: Club; lang: Lang; onClose: () => void; onChanged: () => void }) {
  const tr = (lang as string) !== 'en';
  const insets = useSafeAreaInsets();
  const quiet = club.mode === 'quiet';
  const [tab, setTab] = useState<Tab>('wall');
  const [wall, setWall] = useState<ClubWall | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [composer, setComposer] = useState(false);
  const [replyFor, setReplyFor] = useState<ClubPost | null>(null);
  const [reportFor, setReportFor] = useState<number | null>(null); // 1.6.9d: şikâyet önce onay + neden ister
  const [note, setNote] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(club.myAnswer);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const w = await getClubWall(club.id);
    if (!alive.current) return;
    if (w) {
      setWall(w);
      setFailed(false);
    } else setFailed(true);
  }, [club.id]);

  useEffect(() => {
    alive.current = true;
    track('club_view', { club: club.id });
    load();
    return () => {
      alive.current = false;
    };
  }, [club.id, load]);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([load(), onChanged()]);
    if (alive.current) setRefreshing(false);
  }

  function errText(e: string) {
    if (e === 'limit') return tr ? 'Bugünlük 3 yazma hakkın doldu. Tepki ve cevap serbest 🙂' : 'You used your 3 posts today. Reactions are free 🙂';
    if (e === 'dup') return tr ? 'Bunu az önce yazdın, bir saat sonra tekrar yazabilirsin.' : 'You just posted that; try again in an hour.';
    if (e === 'not_your_moment') return tr ? 'Anın değişmiş, bu kulüp artık sana kapalı.' : 'Your moment changed; this club is closed for you.';
    return tr ? 'Bağlantı yavaş, tekrar dene.' : 'Connection is slow, try again.';
  }

  async function post(line: ClubLine) {
    setComposer(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const r = await clubPost(club.id, line.key);
    if (r.ok) {
      setNote(null);
      load();
    } else setNote(errText(r.error));
  }
  async function react(p: ClubPost, kind: 'emoji' | 'reply', key: string) {
    if (p.mine) return;
    Haptics.selectionAsync().catch(() => {});
    setReplyFor(null);
    // anında göster
    setWall((w) => (w ? { ...w, posts: w.posts.map((x) => (x.id === p.id ? (kind === 'emoji' ? { ...x, myEmoji: key } : { ...x, myReply: key }) : x)) } : w));
    const r = await clubReact(p.id, kind, key);
    if (!r.ok) setNote(errText(r.error));
    load();
  }
  async function report(p: ClubPost, reason: 'name' | 'rude') {
    setReportFor(null);
    setWall((w) => (w ? { ...w, posts: w.posts.filter((x) => x.id !== p.id) } : w));
    await clubReport(p.id, reason);
    setNote(tr ? 'Gizlendi. Teşekkürler, inceleyeceğiz.' : 'Hidden. Thanks, we will review it.');
  }
  async function vote(opt: string) {
    if (!wall?.question || wall.question.my) return;
    Haptics.selectionAsync().catch(() => {});
    setWall((w) => (w && w.question ? { ...w, question: { ...w.question, my: opt } } : w));
    const r = await clubVote(club.id, opt);
    if (!r.ok) setNote(errText(r.error));
    load();
  }
  async function pick(key: string) {
    Haptics.selectionAsync().catch(() => {});
    setAnswer(key);
    if (await clubAnswer(club.id, key)) onChanged();
  }

  const tapE = (k: string) => club.taps.find((t) => t.key === k)?.e ?? '';
  const replyTxt = (k: string) => {
    const r = wall?.replies.find((x) => x.key === k);
    return r ? (tr ? r.tr : r.en) : '';
  };
  const teamItems = (club.teams ?? []).map((t) => ({ key: t.key, share: t.share, label: (tr ? t.tr : t.en) ?? t.key }));
  const qTop = club.q?.[0] ? club.opts.find((o) => o.key === club.q![0].key) : null;
  const q = wall?.question ?? null;

  const tabs: { k: Tab; label: string }[] = [
    { k: 'wall', label: quiet ? (tr ? '🤫 Masa' : '🤫 Table') : tr ? '💬 Duvar' : '💬 Wall' },
    { k: 'q', label: tr ? '⏱ Saatin sorusu' : '⏱ Hourly question' },
    { k: 'teams', label: tr ? '🏁 Takımlar' : '🏁 Teams' },
  ];

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[s.root, { paddingTop: insets.top + 8 }]}>
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={INK} />}
        >
          <View style={[s.hero, { backgroundColor: club.color }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <Text style={[s.heroTitle, { flex: 1 }]}>
                {club.emoji} {tr ? club.nameTr : club.nameEn}
              </Text>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
                <Text style={s.heroX}>✕</Text>
              </Pressable>
            </View>
            <Text style={s.heroSub}>{tr ? club.vibeTr : club.vibeEn}</Text>
            <View style={{ flexDirection: 'row', marginTop: 10 }}>
              <DensChip d={club.density} tr={tr} light />
            </View>
          </View>

          <View style={s.tabs}>
            {tabs.map((t) => (
              <Pressable key={t.k} onPress={() => setTab(t.k)} style={[s.tabBtn, tab === t.k && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === t.k }}>
                <Text style={[s.tabText, tab === t.k && s.tabTextOn]} numberOfLines={1}>
                  {t.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {note ? (
            <Pressable onPress={() => setNote(null)}>
              <Text style={s.msg}>{note}</Text>
            </Pressable>
          ) : null}
          {!wall && !failed ? <ActivityIndicator color={INK} style={{ marginTop: 24 }} /> : null}
          {failed && !wall ? (
            <Pressable onPress={load} style={s.retry} accessibilityRole="button">
              <Text style={s.retryText}>{tr ? 'Bağlantı yavaş · tekrar dene' : 'Connection slow · retry'}</Text>
            </Pressable>
          ) : null}

          {wall && tab === 'wall' ? (
            <View>
              {quiet ? (
                <View style={s.quiet}>
                  <Text style={s.quietText}>
                    {tr
                      ? '🤫 Burası sessiz masa. Herkes işinde; sadece kısa bir durum bırak, başkalarına sessizce destek ver.'
                      : '🤫 Quiet table. Everyone is focused; leave a short status and cheer others silently.'}
                  </Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => (wall.postsLeft > 0 ? setComposer(true) : setNote(errText('limit')))}
                style={[s.compose, { borderColor: club.color }]}
                accessibilityRole="button"
              >
                <Text style={[s.composeText, { color: club.color }]}>{quiet ? (tr ? '✍️ Masaya durum bırak' : '✍️ Leave a status') : tr ? '✍️ Duvara yaz' : '✍️ Post to the wall'}</Text>
                <Text style={s.composeLeft}>{tr ? `bugün ${wall.postsLeft} hak` : `${wall.postsLeft} left today`}</Text>
              </Pressable>

              {wall.posts.length === 0 ? (
                <Text style={s.empty}>{tr ? 'Henüz kimse yazmadı. İlk sen başla 👋' : 'Nobody posted yet. Be the first 👋'}</Text>
              ) : null}

              {wall.posts.map((p) => (
                <View key={p.id} style={[s.post, p.mine && { borderLeftColor: club.color, borderLeftWidth: 4 }]}>
                  <View style={s.postHead}>
                    <Text style={s.nick}>{p.mine ? (tr ? 'Sen' : 'You') : p.nick}</Text>
                    <Text style={s.mins}>{ago(p.mins, tr)}</Text>
                    {!p.mine ? (
                      <Pressable onPress={() => setReportFor(reportFor === p.id ? null : p.id)} hitSlop={6} accessibilityRole="button" accessibilityLabel={tr ? 'Gizle ve bildir' : 'Hide and report'}>
                        <Text style={s.more}>⚑</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={s.postText}>{tr ? p.tr : p.en}</Text>
                  {reportFor === p.id ? (
                    <View style={s.repBox}>
                      <Text style={s.repTitle}>{tr ? 'Bu gönderiyi şikâyet etmek istiyor musun?' : 'Report this post?'}</Text>
                      <View style={s.repRow}>
                        <Pressable onPress={() => report(p, 'name')} style={s.repBtn} accessibilityRole="button">
                          <Text style={s.repBtnText}>{tr ? 'Uygunsuz ad / avatar' : 'Inappropriate name / avatar'}</Text>
                        </Pressable>
                        <Pressable onPress={() => report(p, 'rude')} style={s.repBtn} accessibilityRole="button">
                          <Text style={s.repBtnText}>{tr ? 'Rahatsız edici' : 'Offensive'}</Text>
                        </Pressable>
                        <Pressable onPress={() => setReportFor(null)} style={[s.repBtn, s.repCancel]} accessibilityRole="button">
                          <Text style={[s.repBtnText, { color: '#6B7280' }]}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  {p.topReply && !quiet ? (
                    <Text style={s.topReply}>
                      ↳ {replyTxt(p.topReply.key)}
                      {p.topReply.many ? (tr ? '  · birkaç kişi' : '  · several') : ''}
                    </Text>
                  ) : null}

                  <View style={s.rxRow}>
                    {club.taps.map((t) => {
                      const on = p.myEmoji === t.key;
                      const has = p.emojis.find((e) => e.key === t.key);
                      return (
                        <Pressable
                          key={t.key}
                          onPress={() => react(p, 'emoji', t.key)}
                          disabled={p.mine}
                          style={[s.rx, on && { backgroundColor: club.color, borderColor: club.color }, !on && has && { borderColor: '#94A3B8' }]}
                          accessibilityRole="button"
                        >
                          <Text style={{ fontSize: 16 }}>{t.e}</Text>
                          {has ? <Text style={[s.rxN, on && { color: '#fff' }]}>{has.many ? '+' : '·'}</Text> : null}
                        </Pressable>
                      );
                    })}
                    {!quiet && !p.mine ? (
                      <Pressable onPress={() => setReplyFor(p)} style={[s.replyBtn, p.myReply && { backgroundColor: INK }]} accessibilityRole="button">
                        <Text style={[s.replyBtnText, p.myReply && { color: '#fff' }]}>{p.myReply ? (tr ? '✓ Cevapladın' : '✓ Replied') : tr ? '↩ Cevap' : '↩ Reply'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  {p.mine && (p.emojis.length || p.topReply) ? (
                    <Text style={s.mineNote}>
                      {tr ? 'Sana tepki geldi ' : 'You got reactions '}
                      {p.emojis.map((e) => tapE(e.key)).join(' ')}
                    </Text>
                  ) : null}
                </View>
              ))}
              {wall.posts.length ? <Text style={s.hint}>{tr ? 'Aşağı çek, yenilensin · son 24 saat' : 'Pull to refresh · last 24 hours'}</Text> : null}
            </View>
          ) : null}

          {wall && tab === 'q' ? (
            <View>
              {q ? (
                <View style={s.box}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={s.boxH}>{tr ? 'SAATİN SORUSU' : 'QUESTION OF THE HOUR'}</Text>
                    <Text style={s.boxH}>{tr ? `${q.minsLeft} dk kaldı` : `${q.minsLeft} min left`}</Text>
                  </View>
                  <Text style={s.qTitle}>{tr ? q.tr : q.en}</Text>
                  <View style={{ gap: 8, marginTop: 10 }}>
                    {q.opts.map((o) => {
                      const res = q.results?.find((x) => x.key === o.key);
                      const mine = q.my === o.key;
                      const lead = !!q.results && q.results[0]?.key === o.key;
                      return (
                        <Pressable key={o.key} onPress={() => vote(o.key)} disabled={!!q.my} style={[s.opt, mine && { borderColor: club.color }]} accessibilityRole="button">
                          {q.my && res ? <View style={[s.optFill, { width: `${Math.round(res.share * 100)}%`, backgroundColor: lead ? club.color + '33' : '#E5E7EB' }]} /> : null}
                          <Text style={[s.optText, mine && { fontFamily: F.bold }]}>
                            {mine ? '✓ ' : ''}
                            {tr ? o.tr : o.en}
                          </Text>
                          {q.my && res ? <Text style={[s.optPct, lead && { color: INK }]}>{lead ? (tr ? 'önde' : 'leading') : ''}</Text> : null}
                        </Pressable>
                      );
                    })}
                  </View>
                  {q.my && !q.results ? <Text style={s.lineMuted}>{tr ? 'Oylar biriktikçe sonuç görünecek.' : 'Results show as votes come in.'}</Text> : null}
                  {!q.my ? <Text style={s.lineMuted}>{tr ? 'Oy ver, kulübün ne dediğini gör.' : 'Vote to see what the club says.'}</Text> : null}
                </View>
              ) : null}
              {wall.prev?.win ? (
                <View style={s.box}>
                  <Text style={s.boxH}>{tr ? 'GEÇEN SAAT' : 'LAST HOUR'}</Text>
                  <Text style={s.line}>
                    {tr ? wall.prev.tr : wall.prev.en} → <Text style={{ fontFamily: F.bold }}>{tr ? wall.prev.win.tr : wall.prev.win.en}</Text>
                  </Text>
                </View>
              ) : null}
              {club.opts.length ? (
                <View style={s.box}>
                  <Text style={s.boxH}>{(tr ? club.qTr : club.qEn)?.toLocaleUpperCase(tr ? 'tr-TR' : 'en-US')}</Text>
                  <View style={s.chips}>
                    {club.opts.map((o) => (
                      <Pressable key={o.key} onPress={() => pick(o.key)} style={[s.chip, answer === o.key && { backgroundColor: club.color, borderColor: club.color }]} accessibilityRole="button">
                        <Text style={[s.chipText, answer === o.key && { color: '#fff' }]}>{tr ? o.tr : o.en}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {qTop ? (
                    <Text style={s.line}>
                      {tr ? 'Bugün çoğu ' : 'Today most say '}
                      <Text style={{ fontFamily: F.bold }}>{tr ? qTop.tr : qTop.en}</Text>
                      {tr ? ' diyor' : ''}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {tab === 'teams' ? (
            teamItems.length ? (
              <View style={s.box}>
                <Text style={s.boxH}>{tr ? 'TAKIMLAR · BUGÜN' : 'TEAMS · TODAY'}</Text>
                <ShareBar items={teamItems} color={club.color} tr={tr} />
              </View>
            ) : (
              <Text style={s.empty}>{tr ? 'Takımlar, kulüp biraz kalabalıklaşınca görünecek.' : 'Teams show up once the club gets busier.'}</Text>
            )
          ) : null}
        </ScrollView>

        {/* Yazı seçici: hazır satırlar */}
        <Modal visible={composer} transparent animationType="slide" onRequestClose={() => setComposer(false)} statusBarTranslucent>
          <View style={s.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setComposer(false)} />
            <View style={s.sheet}>
              <Text style={s.sheetTitle}>{quiet ? (tr ? 'Masaya ne bırakıyorsun?' : 'Your status?') : tr ? 'Duvara ne yazıyorsun?' : 'What do you post?'}</Text>
              <ScrollView style={{ maxHeight: 360, marginTop: 10 }}>
                {(wall?.lines ?? []).map((l) => (
                  <Pressable key={l.key} onPress={() => post(l)} style={s.pickRow} accessibilityRole="button">
                    <Text style={s.pickText}>{tr ? l.tr : l.en}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Pressable onPress={() => setComposer(false)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }} accessibilityRole="button">
                <Text style={s.cancel}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Cevap seçici */}
        <Modal visible={!!replyFor} transparent animationType="slide" onRequestClose={() => setReplyFor(null)} statusBarTranslucent>
          <View style={s.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setReplyFor(null)} />
            {replyFor ? (
              <View style={s.sheet}>
                <Text style={s.sheetText}>
                  {replyFor.nick}: “{tr ? replyFor.tr : replyFor.en}”
                </Text>
                <ScrollView style={{ maxHeight: 320, marginTop: 10 }}>
                  {(wall?.replies ?? []).map((r) => (
                    <Pressable key={r.key} onPress={() => react(replyFor, 'reply', r.key)} style={[s.pickRow, replyFor.myReply === r.key && { borderColor: club.color }]} accessibilityRole="button">
                      <Text style={s.pickText}>{tr ? r.tr : r.en}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <Pressable onPress={() => setReplyFor(null)} hitSlop={8} style={{ alignSelf: 'center', marginTop: 12 }} accessibilityRole="button">
                  <Text style={s.cancel}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, padding: 12, marginTop: 8, borderWidth: 2, borderColor: 'transparent' },
  emo: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dens: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 3 },
  densText: { fontFamily: F.bold, fontSize: 11 },
  name: { fontFamily: F.bold, fontSize: 15, color: INK },
  sub: { fontFamily: F.regular, fontSize: 12, color: MUTED, marginTop: 1 },
  go: { fontFamily: F.bold, fontSize: 13 },
  hint: { fontFamily: F.regular, fontSize: 12, color: MUTED, textAlign: 'center', marginTop: 12 },
  msg: { fontFamily: F.medium, fontSize: 13, color: INK, backgroundColor: '#EEF0FF', borderRadius: 12, padding: 10, marginTop: 8, lineHeight: 18 },
  gate: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 8, alignItems: 'center' },
  gateTitle: { fontFamily: F.bold, fontSize: 15, color: INK, textAlign: 'center' },
  gateBtn: { marginTop: 10, backgroundColor: INK, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
  gateBtnText: { fontFamily: F.bold, fontSize: 14, color: '#fff' },
  retry: { marginTop: 20, alignSelf: 'center', padding: 10 },
  retryText: { fontFamily: F.bold, fontSize: 13, color: INK },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,20,30,0.45)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34 },
  sheetTitle: { fontFamily: F.bold, fontSize: 19, color: INK, textAlign: 'center', marginTop: 6 },
  sheetText: { fontFamily: F.regular, fontSize: 14, color: MUTED, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  btn: { borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 16 },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#fff' },
  cancel: { fontFamily: F.medium, fontSize: 14, color: MUTED },
  root: { flex: 1, backgroundColor: '#F4F5F7' },
  hero: { borderRadius: 22, padding: 16 },
  heroTitle: { fontFamily: F.bold, fontSize: 20, color: '#fff' },
  heroSub: { fontFamily: F.medium, fontSize: 14, color: 'rgba(255,255,255,0.92)', marginTop: 4, lineHeight: 19 },
  quiet: { backgroundColor: '#1E293B', borderRadius: 14, padding: 12, marginTop: 10 },
  quietText: { fontFamily: F.medium, fontSize: 13, color: '#E2E8F0', lineHeight: 18 },
  box: { backgroundColor: '#fff', borderRadius: 16, padding: 12, marginTop: 10 },
  boxH: { fontFamily: F.bold, fontSize: 12, color: MUTED, letterSpacing: 0.3 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 999, overflow: 'hidden', marginTop: 8 },
  rowLabel: { fontFamily: F.medium, fontSize: 14, color: INK, flexShrink: 1 },
  rowTag: { fontFamily: F.medium, fontSize: 12, color: MUTED, marginLeft: 8 },
  rowTrack: { height: 8, borderRadius: 4, backgroundColor: '#EEF0F4', marginTop: 4, overflow: 'hidden' },
  legend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, gap: 8 },
  legendText: { fontFamily: F.regular, fontSize: 12, color: '#374151', flexShrink: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#F3F4F6', borderWidth: 1.5, borderColor: 'transparent' },
  chipText: { fontFamily: F.medium, fontSize: 13, color: INK },
  line: { fontFamily: F.regular, fontSize: 13, color: '#374151', marginTop: 8 },
  lineMuted: { fontFamily: F.regular, fontSize: 12, color: MUTED, marginTop: 8 },
  taps: { flexDirection: 'row', gap: 8, marginTop: 8 },
  tap: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: '#E9EBF0', borderWidth: 1.5, borderColor: 'transparent' },
  heroX: { fontFamily: F.bold, fontSize: 18, color: '#fff', paddingLeft: 10 },
  tabs: { flexDirection: 'row', backgroundColor: '#E5E7EB', borderRadius: 14, padding: 4, marginTop: 12, gap: 4 },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: 'center' },
  tabOn: { backgroundColor: '#fff' },
  tabText: { fontFamily: F.medium, fontSize: 12.5, color: '#4B5563' },
  tabTextOn: { fontFamily: F.bold, color: INK },
  compose: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', padding: 12, marginTop: 10 },
  composeText: { fontFamily: F.bold, fontSize: 14 },
  composeLeft: { fontFamily: F.medium, fontSize: 12, color: MUTED },
  empty: { fontFamily: F.medium, fontSize: 13, color: MUTED, textAlign: 'center', marginTop: 20 },
  post: { backgroundColor: '#fff', borderRadius: 14, padding: 12, marginTop: 8 },
  postHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nick: { fontFamily: F.bold, fontSize: 13, color: INK },
  mins: { fontFamily: F.regular, fontSize: 12, color: MUTED, flex: 1 },
  more: { fontSize: 14, color: '#9CA3AF' },
  repBox: { marginTop: 8, backgroundColor: '#FEF2F2', borderRadius: 12, padding: 10 },
  repTitle: { fontFamily: F.bold, fontSize: 13, color: '#991B1B' },
  repRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  repBtn: { backgroundColor: '#ffffff', borderRadius: 999, borderWidth: 1.5, borderColor: '#FCA5A5', paddingVertical: 6, paddingHorizontal: 12 },
  repCancel: { borderColor: '#E5E7EB' },
  repBtnText: { fontFamily: F.bold, fontSize: 12.5, color: '#991B1B' },
  postText: { fontFamily: F.medium, fontSize: 15, color: '#111827', marginTop: 4, lineHeight: 21 },
  topReply: { fontFamily: F.regular, fontSize: 13, color: '#374151', marginTop: 6, backgroundColor: '#F3F4F6', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  rxRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: 8 },
  rx: { flexDirection: 'row', alignItems: 'center', gap: 2, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, backgroundColor: '#F3F4F6', borderWidth: 1.5, borderColor: 'transparent' },
  rxN: { fontFamily: F.bold, fontSize: 12, color: '#374151' },
  replyBtn: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: '#F3F4F6', marginLeft: 'auto' },
  replyBtnText: { fontFamily: F.bold, fontSize: 12, color: INK },
  mineNote: { fontFamily: F.medium, fontSize: 12, color: '#374151', marginTop: 6 },
  qTitle: { fontFamily: F.bold, fontSize: 18, color: INK, marginTop: 6 },
  opt: { borderRadius: 12, borderWidth: 2, borderColor: '#E5E7EB', paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', backgroundColor: '#fff' },
  optFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  optText: { fontFamily: F.medium, fontSize: 14, color: '#111827', flex: 1 },
  optPct: { fontFamily: F.bold, fontSize: 12, color: MUTED },
  pickRow: { borderRadius: 12, borderWidth: 1.5, borderColor: '#E5E7EB', padding: 12, marginTop: 6 },
  pickText: { fontFamily: F.medium, fontSize: 14, color: '#111827' },
});
