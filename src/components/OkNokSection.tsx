// 1.6.5a: OK mu NOK mu? Anketler sekmesinin en üstünde günün 5 kartı.
// Akış: kart → (cevap) → sonuç + arkadaşların cevabı → sıradaki kart … → bitti: arkadaş uyumu + hazır mesajlar.
// Arkadaşı az olana: "5/5 seninle aynı düşünen biri" (ikisi de evet derse arkadaş; kimlik önceden gösterilmez).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { sendFriendMsg } from '@/lib/friendMsgs';
import {
  answerOkNok,
  answerOkNokMatch,
  getOkNokMatch,
  getOkNokToday,
  type OkNokCard,
  type OkNokMatch,
  type OkNokToday,
} from '@/lib/oknok';
import { FriendProfileSheet } from '@/components/FriendProfileSheet';
import { NotifNudge } from '@/components/NotifNudge';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';
const RED = '#C2413A';
const GREEN = '#1E8E5A';

// 1.6.5i: Türkçe ek uyumu: 1'i, 2'si, 3'ü, 4'ü, 5'i, 6'sı, 7'si, 8'i, 9'u, 10'u
const TR_OF: Record<number, string> = { 1: "1'i", 2: "2'si", 3: "3'ü", 4: "4'ü", 5: "5'i", 6: "6'sı", 7: "7'si", 8: "8'i", 9: "9'u", 10: "10'u" };
function outOf10(p: number): string {
  const n = Math.min(10, Math.max(1, Math.round(p / 10)));
  return TR_OF[n];
}

const TX = {
  tr: {
    title: 'OK mu NOK mu?',
    sub: (i: number, n: number) => `Bugünün ${n} kartı · ${i}/${n}`,
    card: (i: number, n: number) => `KART ${i} / ${n}`,
    ok: '👍 OK',
    nok: '👎 NOK',
    hint: 'Cevabını sadece arkadaşların görür; diğerleri yalnızca oranı görür',
    you: (ok: boolean) => `Sen: ${ok ? '👍 OK' : '👎 NOK'}`,
    majority: (p: number) => `🙌 Çoğunluktasın, 10 kişiden ${outOf10(p)} seninle aynı fikirde`,
    minority: (p: number) => `😄 Azınlıktasın, 10 kişiden ${outOf10(p)} seninle aynı fikirde`,
    first: '🥇 Bu kartı ilk cevaplayanlardansın',
    friendsKick: 'ARKADAŞLARIN',
    resultsKick: 'BUGÜNÜN SONUÇLARI',
    segAll: 'Herkes',
    early: '🥇 Bugün ilk cevaplayanlardansın; oranlar gün içinde netleşecek.',
    segFriends: 'Arkadaşların',
    noFriendAnswer: 'Henüz cevaplayan arkadaşın yok',
    next: 'Sıradaki kart ›',
    finish: 'Sonuçları gör ›',
    doneTitle: 'Bugün bitti 🎉',
    doneSub: (st: number) => (st > 1 ? `Yarın 5 yeni kart · seri: ${st} gün 🔥` : 'Yarın 5 yeni kart'),
    withFriends: 'ARKADAŞLARINLA BUGÜN',
    twin: 'Neredeyse ikiz 🤝',
    mostly: 'Çoğunda aynı',
    split: 'Yarı yarıya',
    opposite: 'Çoğunda ters 👀',
    talk: (n: string) => `💬 ${n}'e yaz: "Bugünün kartlarını konuşmamız lazım 😄"`,
    same: (n: string) => `🤝 ${n}'e yaz: "Kartlarda aynı kafadayız galiba 😄"`,
    idleKick: 'HENÜZ ÇÖZMEYENLER',
    sendCards: 'Kartları gönder',
    sent: 'Gönderildi ✓',
    noFriends: 'Arkadaşların kartları çözünce burada kimle ne kadar aynı düşündüğünü göreceksin.',
    matchKick: '👀 SENİNLE AYNI DÜŞÜNEN BİRİ VAR',
    matchTitle: (n: number) => `Bugün ${n} kartın ${n}'inde seninle aynı cevabı veren biri`,
    matchLiked: 'O da seninle arkadaş olmak istiyor!',
    matchYes: '🤝 Arkadaş ol',
    matchNo: 'Geç',
    matchNote: 'İkiniz de evet derseniz arkadaş olursunuz. Ad ve yaş, arkadaş olunca görünür.',
    matched: (n: string | null) => (n ? `🎉 ${n} ile artık arkadaşsınız. Mesajlar'dan bir selam ver 👋` : '🎉 Artık arkadaşsınız.'),
    waiting: '✅ Teklifin gitti. O da evet derse arkadaş olursunuz, sana haber veririz.',
    gone: 'Bu kişi artık uygun değil.',
    limit: 'Arkadaş sınırına ulaşıldı.',
    err: 'Bağlantı yok, biraz sonra tekrar dene.',
    msgErr: 'Gönderilemedi',
  },
  en: {
    title: 'OK or NOK?',
    sub: (i: number, n: number) => `Today's ${n} cards · ${i}/${n}`,
    card: (i: number, n: number) => `CARD ${i} / ${n}`,
    ok: '👍 OK',
    nok: '👎 NOK',
    hint: 'Only your friends see your answer; everyone else sees just the percentage',
    you: (ok: boolean) => `You: ${ok ? '👍 OK' : '👎 NOK'}`,
    majority: (p: number) => `🙌 You're with the majority, ${Math.round(p / 10)} in 10 agree`,
    minority: (p: number) => `😄 You're in the minority, ${Math.max(1, Math.round(p / 10))} in 10 agree`,
    first: '🥇 You are one of the first to answer',
    friendsKick: 'YOUR FRIENDS',
    resultsKick: "TODAY'S RESULTS",
    segAll: 'Everyone',
    early: "🥇 You're one of today's first; the percentages will settle during the day.",
    segFriends: 'Friends',
    noFriendAnswer: 'No friends have answered yet',
    next: 'Next card ›',
    finish: 'See results ›',
    doneTitle: 'All done 🎉',
    doneSub: (st: number) => (st > 1 ? `5 new cards tomorrow · streak: ${st} days 🔥` : '5 new cards tomorrow'),
    withFriends: 'YOU AND YOUR FRIENDS TODAY',
    twin: 'Practically twins 🤝',
    mostly: 'Mostly the same',
    split: 'Half and half',
    opposite: 'Mostly opposite 👀',
    talk: (n: string) => `💬 Write to ${n}: "We need to talk about today's cards 😄"`,
    same: (n: string) => `🤝 Write to ${n}: "Looks like we think alike 😄"`,
    idleKick: 'NOT DONE YET',
    sendCards: 'Send the cards',
    sent: 'Sent ✓',
    noFriends: "When your friends do the cards, you'll see how alike you think here.",
    matchKick: '👀 SOMEONE THINKS JUST LIKE YOU',
    matchTitle: (n: number) => `Someone gave the same answer as you on all ${n} cards today`,
    matchLiked: 'They want to be friends with you too!',
    matchYes: '🤝 Be friends',
    matchNo: 'Skip',
    matchNote: 'If you both say yes you become friends. Name and age show once you are friends.',
    matched: (n: string | null) => (n ? `🎉 You and ${n} are now friends. Say hi from Messages 👋` : "🎉 You're now friends."),
    waiting: "✅ Sent. If they say yes too you'll be friends, we'll let you know.",
    gone: 'This person is no longer available.',
    limit: 'Friend limit reached.',
    err: 'No connection, try again a bit later.',
    msgErr: "Couldn't send",
  },
};

function pctOf(c: OkNokCard, ok: boolean): number {
  if (c.total <= 0) return 0;
  const n = ok ? c.okN : c.total - c.okN;
  return Math.round((n * 100) / c.total);
}

export function OkNokSection({ lang, onChange, flat }: { lang: Lang; onChange?: (d: OkNokToday) => void; flat?: boolean }) {
  const tr = (lang as string) === 'tr';
  const tx = tr ? TX.tr : TX.en;
  const [data, setData] = useState<OkNokToday | null>(null);
  const [resultId, setResultId] = useState<string | null>(null); // az önce cevaplanan kartın sonucu
  const [busy, setBusy] = useState(false);
  const [seg, setSeg] = useState<'all' | 'friends'>('all'); // 1.6.5d
  const [match, setMatch] = useState<OkNokMatch | null>(null);
  const [matchMsg, setMatchMsg] = useState<{ text: string; good: boolean } | null>(null);
  const [matchBusy, setMatchBusy] = useState(false);
  const [profile, setProfile] = useState(false);
  const [sent, setSent] = useState<Record<string, 'ok' | 'err' | 'busy'>>({});
  const alive = useRef(true);
  const doneTracked = useRef(false);

  const load = useCallback(async () => {
    const d = await getOkNokToday();
    if (!alive.current || !d) return;
    setData(d);
    onChange?.(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') load();
    });
    return () => {
      alive.current = false;
      sub.remove();
    };
  }, [load]);

  const cards = data?.cards ?? [];
  const n = cards.length;
  const answered = cards.filter((c) => c.mine !== null).length;
  const allDone = n > 0 && answered === n;
  const showingResult = resultId ? cards.find((c) => c.id === resultId) ?? null : null;
  const current = cards.find((c) => c.mine === null) ?? null;

  // Hepsi bitince (sonuç ekranı kapanınca) eşleşme adayı
  useEffect(() => {
    if (!allDone || showingResult) return;
    if (!doneTracked.current) {
      doneTracked.current = true;
      track('oknok_done', { friends: data?.friends.length ?? 0 });
    }
    let on = true;
    getOkNokMatch().then((m) => {
      if (!on || !alive.current || !m) return;
      setMatch(m);
      track('oknok_match_shown', { liked_me: m.likedMe });
    });
    return () => {
      on = false;
    };
  }, [allDone, showingResult, data?.friends.length]);

  async function answer(ok: boolean) {
    if (!current || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    const id = current.id;
    // iyimser: hemen işaretle
    setData((d) => (d ? { ...d, cards: d.cards.map((c) => (c.id === id ? { ...c, mine: ok } : c)) } : d));
    const r = await answerOkNok(id, ok);
    setBusy(false);
    if (!alive.current) return;
    if (r) {
      setData(r);
      onChange?.(r);
    }
    // 1.6.5d: kartlar arasında sonuç gösterilmez; sorular art arda gelir, sonuçlar en sonda
    track('oknok_answer', { card: id, ok });
  }

  async function message(friendId: string, key: string) {
    if (sent[friendId] === 'busy' || sent[friendId] === 'ok') return;
    Haptics.selectionAsync().catch(() => {});
    setSent((s) => ({ ...s, [friendId]: 'busy' }));
    const r = await sendFriendMsg(friendId, key);
    if (!alive.current) return;
    setSent((s) => ({ ...s, [friendId]: r.ok ? 'ok' : 'err' }));
    track('oknok_msg', { key, ok: r.ok });
  }

  async function answerMatch(yes: boolean) {
    if (!match || matchBusy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setMatchBusy(true);
    const r = await answerOkNokMatch(match.cand, yes);
    setMatchBusy(false);
    if (!alive.current) return;
    track('oknok_match_answer', { yes, result: r.ok ? (r.matched ? 'matched' : 'waiting') : r.error });
    if (!yes) {
      setMatch(null);
      return;
    }
    if (r.ok) {
      if (r.matched) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMatchMsg({ text: r.matched ? tx.matched(r.name) : tx.waiting, good: true });
      if (r.matched) load();
      return;
    }
    if (r.error === 'profile') {
      setProfile(true);
      return;
    }
    setMatchMsg({ text: r.error === 'gone' || r.error === 'already' ? tx.gone : r.error === 'limit' ? tx.limit : tx.err, good: false });
  }

  if (!data) {
    return (
      <View style={[styles.wrap, { alignItems: 'center', paddingVertical: 24 }]}>
        <ActivityIndicator color={NAVY} />
      </View>
    );
  }
  if (n === 0) return null;

  const headSub = allDone && !showingResult ? tx.doneSub(data.streak) : tx.sub(Math.min(answered + (showingResult ? 0 : 1), n), n);

  return (
    <View style={[styles.wrap, flat && styles.wrapFlat]}>
      <View style={styles.head}>
        <Text style={styles.title}>{allDone && !showingResult ? tx.doneTitle : tx.title}</Text>
        <Text style={styles.sub}>{headSub}</Text>
        <View style={styles.dots}>
          {cards.map((c) => (
            <View key={c.id} style={[styles.dot, c.mine !== null && styles.dotOn]} />
          ))}
        </View>
      </View>

      <View style={styles.body}>
        {showingResult ? (
          <ResultView
            card={showingResult}
            tx={tx}
            tr={tr}
            last={allDone}
            onNext={() => {
              Haptics.selectionAsync().catch(() => {});
              setResultId(null);
            }}
          />
        ) : current ? (
          <>
            <View style={styles.card}>
              <Text style={styles.cardNo}>{tx.card(cards.indexOf(current) + 1, n)}</Text>
              <Text style={styles.emoji}>{current.emoji}</Text>
              <Text style={styles.q}>{tr ? current.tr : current.en}</Text>
            </View>
            <View style={styles.btns}>
              <Pressable
                onPress={() => answer(false)}
                disabled={busy}
                style={({ pressed }) => [styles.nok, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.nokText}>{tx.nok}</Text>
              </Pressable>
              <Pressable
                onPress={() => answer(true)}
                disabled={busy}
                style={({ pressed }) => [styles.ok, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.okText}>{tx.ok}</Text>
              </Pressable>
            </View>
            <Text style={styles.hint}>{tx.hint}</Text>
          </>
        ) : (
          <>
            {match && !matchMsg ? (
              <View style={styles.match}>
                <Text style={styles.matchKick}>{tx.matchKick}</Text>
                <Text style={styles.matchTitle}>{tx.matchTitle(match.n)}</Text>
                {match.likedMe ? <Text style={styles.matchLiked}>{tx.matchLiked}</Text> : null}
                <View style={styles.pills}>
                  {cards.map((c) => (
                    <View key={c.id} style={styles.pill}>
                      <Text style={styles.pillText}>
                        {c.emoji} {c.mine ? 'OK' : 'NOK'}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={styles.btns}>
                  <Pressable onPress={() => answerMatch(true)} disabled={matchBusy} style={[styles.ok, { flex: 1 }]} accessibilityRole="button">
                    {matchBusy ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.okText}>{tx.matchYes}</Text>}
                  </Pressable>
                  <Pressable onPress={() => answerMatch(false)} disabled={matchBusy} style={[styles.skip, { flex: 1 }]} accessibilityRole="button">
                    <Text style={styles.skipText}>{tx.matchNo}</Text>
                  </Pressable>
                </View>
                <Text style={styles.note}>{tx.matchNote}</Text>
              </View>
            ) : null}
            {matchMsg ? <Text style={matchMsg.good ? styles.good : styles.warn}>{matchMsg.text}</Text> : null}
            {matchMsg?.good ? (
              <NotifNudge
                id={`oknok-match:${data.day}`}
                source="friend"
                lang={lang}
                title={tr ? 'Arkadaşın evet deyince ya da sana yazınca haber verelim mi?' : 'Should we let you know when they say yes or write to you?'}
                preview={tr ? '🎉 Arkadaş oldunuz! Bugünün kartlarında 5/5 aynı düşündünüz 🃏' : '🎉 You are friends now! You matched 5/5 on today’s cards 🃏'}
                okText={tr ? '🔔 Tamam, haber vereceğiz' : "🔔 OK, we'll let you know"}
                style={{ marginBottom: 10 }}
              />
            ) : null}

            {/* 1.6.5d: sonuçlar en sonda. Önce herkesin sonucu; "Arkadaşların" sekmesinde arkadaş cevapları ve uyum */}
            <View style={styles.seg} accessibilityRole="tablist">
              {(['all', 'friends'] as const).map((k) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSeg(k);
                  }}
                  style={[styles.segItem, seg === k && styles.segOn]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: seg === k }}
                >
                  <Text style={[styles.segText, seg === k && styles.segTextOn]}>
                    {k === 'all' ? tx.segAll : `${tx.segFriends}${data.friends.length ? ` · ${data.friends.length}` : ''}`}
                  </Text>
                </Pressable>
              ))}
            </View>

            {seg === 'all' ? (
              <>
                <Text style={styles.kick}>{tx.resultsKick}</Text>
                {cards.some((c) => c.total < 5) ? <Text style={styles.earlyNote}>{tx.early}</Text> : null}
                {cards.map((c) => (
                  <CardResult key={c.id} card={c} tx={tx} tr={tr} />
                ))}
              </>
            ) : (
            <>
            {data.friends.length ? (
              <>
                <Text style={styles.kick}>{tx.withFriends}</Text>
                {data.friends.map((f) => {
                  const ratio = f.common ? f.same / f.common : 0;
                  const label = ratio >= 0.99 ? tx.twin : ratio >= 0.7 ? tx.mostly : ratio >= 0.4 ? tx.split : tx.opposite;
                  return (
                    <View key={f.id} style={styles.fr}>
                      <View style={styles.av}>
                        <Text style={styles.avText}>{(f.name.trim()[0] || '?').toLocaleUpperCase('tr-TR')}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.frName} numberOfLines={1}>
                          {f.name}
                        </Text>
                        <Text style={styles.frSub}>{label}</Text>
                      </View>
                      <Text style={[styles.score, ratio < 0.5 && styles.scoreLo]}>
                        {f.same}/{f.common}
                      </Text>
                    </View>
                  );
                })}
                {(() => {
                  // En ters düşülen arkadaşa "konuşmamız lazım", yoksa en uyumluya "aynı kafadayız"
                  const opp = [...data.friends].filter((f) => f.common >= 3).sort((a, b) => a.same / a.common - b.same / b.common)[0];
                  const pick = opp && opp.same / opp.common < 0.6 ? { f: opp, key: 'o_talk' } : data.friends[0]?.common >= 3 ? { f: data.friends[0], key: 'o_same' } : null;
                  if (!pick) return null;
                  const st = sent[pick.f.id];
                  return (
                    <Pressable
                      onPress={() => message(pick.f.id, pick.key)}
                      disabled={st === 'busy' || st === 'ok'}
                      style={({ pressed }) => [styles.cta, st === 'ok' && styles.ctaDone, pressed && { opacity: 0.85 }]}
                      accessibilityRole="button"
                    >
                      <Text style={[styles.ctaText, st === 'ok' && { color: GREEN }]}>
                        {st === 'ok' ? tx.sent : st === 'err' ? tx.msgErr : pick.key === 'o_talk' ? tx.talk(pick.f.name) : tx.same(pick.f.name)}
                      </Text>
                    </Pressable>
                  );
                })()}
              </>
            ) : !match && !matchMsg ? (
              <Text style={styles.empty}>{tx.noFriends}</Text>
            ) : null}

            {data.idle.length ? (
              <>
                <Text style={styles.kick}>{tx.idleKick}</Text>
                {data.idle.map((f) => {
                  const st = sent[f.id];
                  return (
                    <View key={f.id} style={styles.fr}>
                      <View style={styles.av}>
                        <Text style={styles.avText}>{(f.name.trim()[0] || '?').toLocaleUpperCase('tr-TR')}</Text>
                      </View>
                      <Text style={[styles.frName, { flex: 1 }]} numberOfLines={1}>
                        {f.name}
                      </Text>
                      <Pressable
                        onPress={() => message(f.id, 'o_send')}
                        disabled={st === 'busy' || st === 'ok'}
                        style={({ pressed }) => [styles.sendBtn, st === 'ok' && styles.sendDone, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                      >
                        <Text style={[styles.sendText, st === 'ok' && { color: GREEN }]}>
                          {st === 'ok' ? tx.sent : st === 'err' ? tx.msgErr : tx.sendCards}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}
              </>
            ) : null}
            {data.friends.length ? (
              <>
                <Text style={styles.kick}>{tx.friendsKick}</Text>
                {cards.map((c) => (
                  <View key={c.id} style={styles.cr}>
                    <Text style={styles.crQ}>
                      {c.emoji} {tr ? c.tr : c.en} · <Text style={{ color: c.mine ? NAVY : RED }}>{c.mine ? '👍' : '👎'}</Text>
                    </Text>
                    <Text style={styles.crFriends}>
                      {c.friends.length ? c.friends.map((f) => `${f.name} ${f.ok ? '👍 OK' : '👎 NOK'}`).join(' · ') : tx.noFriendAnswer}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}
            </>
            )}
          </>
        )}
      </View>

      <FriendProfileSheet
        visible={profile}
        lang={lang}
        onClose={(saved) => {
          setProfile(false);
          if (saved) setTimeout(() => answerMatch(true), 250);
        }}
      />
    </View>
  );
}

function ResultView({
  card,
  tx,
  tr,
  last,
  onNext,
}: {
  card: OkNokCard;
  tx: (typeof TX)['tr'];
  tr: boolean;
  last: boolean;
  onNext: () => void;
}) {
  const mine = card.mine === true;
  const okP = pctOf(card, true);
  const myP = mine ? okP : 100 - okP;
  return (
    <>
      <View style={styles.res}>
        <Text style={styles.resKick}>
          {card.emoji} {(tr ? card.tr : card.en).toLocaleUpperCase(tr ? 'tr-TR' : 'en-US')}
        </Text>
        <Text style={styles.resYou}>{tx.you(mine)}</Text>
        <View style={styles.bar}>
          <View style={[styles.barOk, { flex: Math.max(okP, 12) }]}>
            <Text style={styles.barOkText}>OK %{okP}</Text>
          </View>
          <View style={[styles.barNok, { flex: Math.max(100 - okP, 12) }]}>
            <Text style={styles.barNokText}>NOK %{100 - okP}</Text>
          </View>
        </View>
        <Text style={[styles.verdict, myP < 50 && styles.verdictMin]}>
          {card.total < 5 ? tx.first : myP >= 50 ? tx.majority(myP) : tx.minority(myP)}
        </Text>
      </View>
      {card.friends.length ? (
        <View style={styles.res}>
          <Text style={[styles.resKick, { color: '#5B5FC7' }]}>{tx.friendsKick}</Text>
          <Text style={styles.frLine}>
            {card.friends.map((f) => `${f.name} ${f.ok ? '👍 OK' : '👎 NOK'}`).join(' · ')}
          </Text>
        </View>
      ) : null}
      <Pressable onPress={onNext} style={({ pressed }) => [styles.next, pressed && { opacity: 0.85 }]} accessibilityRole="button">
        <Text style={styles.nextText}>{last ? tx.finish : tx.next}</Text>
      </Pressable>
    </>
  );
}

// 1.6.5d: sonuç ekranında her kart için kısa özet
// Çubuk: %0 olan taraf hiç çizilmez; dar tarafta yazı gizlenir (taşmasın).
function OkBar({ okP }: { okP: number }) {
  const nokP = 100 - okP;
  return (
    <View style={[styles.bar, { height: 26, marginTop: 8 }]}>
      {okP > 0 ? (
        <View style={[styles.barOk, { flex: okP }]}>
          {okP >= 22 ? <Text style={[styles.barOkText, { fontSize: 11.5 }]}>OK %{okP}</Text> : null}
        </View>
      ) : null}
      {nokP > 0 ? (
        <View style={[styles.barNok, { flex: nokP }]}>
          {nokP >= 22 ? <Text style={[styles.barNokText, { fontSize: 11.5 }]}>NOK %{nokP}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

function CardResult({ card, tx, tr }: { card: OkNokCard; tx: (typeof TX)['tr']; tr: boolean }) {
  const mine = card.mine === true;
  const okP = pctOf(card, true);
  const myP = mine ? okP : 100 - okP;
  return (
    <View style={styles.cr}>
      <View style={styles.crTop}>
        <Text style={styles.crQ} numberOfLines={2}>
          {card.emoji} {tr ? card.tr : card.en}
        </Text>
        <Text style={[styles.crMine, !mine && { color: RED }]}>{mine ? '👍 OK' : '👎 NOK'}</Text>
      </View>
      <OkBar okP={okP} />
      {card.total >= 5 ? (
        <Text style={[styles.crVerdict, myP < 50 && { color: '#B5651D' }]}>{myP >= 50 ? tx.majority(myP) : tx.minority(myP)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#F2F3FA', borderRadius: 24, overflow: 'hidden', marginBottom: 16, borderWidth: 1, borderColor: '#E3E6EE' },
  seg: { flexDirection: 'row', backgroundColor: '#E6E8F0', borderRadius: 14, padding: 3, marginBottom: 8 },
  segItem: { flex: 1, borderRadius: 11, paddingVertical: 8, alignItems: 'center' },
  segOn: { backgroundColor: '#ffffff' },
  segText: { fontFamily: F.bold, fontSize: 13.5, color: MUTED },
  segTextOn: { color: NAVY },
  earlyNote: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: GREEN, backgroundColor: '#E8F6EE', borderRadius: 12, padding: 10, marginBottom: 8, overflow: 'hidden' },
  crCount: { fontFamily: F.medium, fontSize: 11.5, color: MUTED, marginTop: 3 },
  cr: { backgroundColor: '#ffffff', borderRadius: 16, padding: 12, marginBottom: 8 },
  crTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  crQ: { flex: 1, fontFamily: F.bold, fontSize: 14.5, lineHeight: 20, color: NAVY },
  crMine: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  crVerdict: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: GREEN, marginTop: 6 },
  crFriends: { fontFamily: F.bold, fontSize: 12.5, lineHeight: 18, color: '#5B5FC7', marginTop: 4 },
  wrapFlat: { borderRadius: 0, borderWidth: 0, marginBottom: 0 },
  head: { backgroundColor: NAVY, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  title: { fontFamily: F.bold, fontSize: 20, color: '#ffffff' },
  sub: { fontFamily: F.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  dots: { flexDirection: 'row', gap: 5, marginTop: 10 },
  dot: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.22)' },
  dotOn: { backgroundColor: PEACH },
  body: { padding: 14 },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 22,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
    shadowColor: NAVY,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardNo: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.6, color: MUTED },
  emoji: { fontSize: 54, marginTop: 8 },
  q: { fontFamily: F.bold, fontSize: 21, lineHeight: 27, color: NAVY, textAlign: 'center', marginTop: 10 },
  btns: { flexDirection: 'row', gap: 10, marginTop: 12 },
  nok: { flex: 1, backgroundColor: '#ffffff', borderRadius: 18, paddingVertical: 14, alignItems: 'center', borderWidth: 2, borderColor: '#F3C7C3' },
  nokText: { fontFamily: F.bold, fontSize: 17, color: RED },
  ok: { flex: 1, backgroundColor: NAVY, borderRadius: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  okText: { fontFamily: F.bold, fontSize: 17, color: '#ffffff' },
  skip: { backgroundColor: '#ffffff', borderRadius: 18, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', minHeight: 50 },
  skipText: { fontFamily: F.bold, fontSize: 16, color: NAVY },
  hint: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, textAlign: 'center', marginTop: 9 },
  res: { backgroundColor: '#ffffff', borderRadius: 18, padding: 14, marginBottom: 10 },
  resKick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.6, color: '#B5651D' },
  resYou: { fontFamily: F.bold, fontSize: 16.5, color: NAVY, marginTop: 5 },
  bar: { flexDirection: 'row', height: 34, borderRadius: 12, overflow: 'hidden', marginTop: 10 },
  barOk: { backgroundColor: NAVY, justifyContent: 'center', paddingLeft: 10 },
  barOkText: { fontFamily: F.bold, fontSize: 12.5, color: '#ffffff' },
  barNok: { backgroundColor: '#F7E1DF', justifyContent: 'center', alignItems: 'flex-end', paddingRight: 10 },
  barNokText: { fontFamily: F.bold, fontSize: 12.5, color: RED },
  verdict: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 19, color: GREEN, backgroundColor: '#E8F6EE', borderRadius: 12, padding: 10, marginTop: 10, overflow: 'hidden' },
  verdictMin: { color: '#B5651D', backgroundColor: '#FFF4EA' },
  frLine: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 20, color: NAVY, marginTop: 6 },
  next: { backgroundColor: NAVY, borderRadius: 16, paddingVertical: 13, alignItems: 'center' },
  nextText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  kick: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, color: MUTED, marginTop: 6, marginBottom: 6 },
  fr: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 7 },
  av: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#DCE3F2', alignItems: 'center', justifyContent: 'center' },
  avText: { fontFamily: F.bold, fontSize: 15, color: NAVY },
  frName: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  frSub: { fontFamily: F.medium, fontSize: 12.5, color: '#5D6478', marginTop: 1 },
  score: { fontFamily: F.bold, fontSize: 14.5, color: GREEN, backgroundColor: '#E8F6EE', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 4, overflow: 'hidden' },
  scoreLo: { color: '#B5651D', backgroundColor: '#FFF4EA' },
  cta: { backgroundColor: NAVY, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center', marginTop: 4, marginBottom: 6 },
  ctaDone: { backgroundColor: '#E8F6EE' },
  ctaText: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 19, color: '#ffffff', textAlign: 'center' },
  sendBtn: { backgroundColor: '#EEF0FF', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8 },
  sendDone: { backgroundColor: '#E8F6EE' },
  sendText: { fontFamily: F.bold, fontSize: 12.5, color: '#4F46E5' },
  empty: { fontFamily: F.medium, fontSize: 13, lineHeight: 19, color: '#5D6478', textAlign: 'center', paddingVertical: 6 },
  match: { backgroundColor: '#FFF4EA', borderRadius: 20, borderWidth: 2, borderColor: PEACH, padding: 14, marginBottom: 10 },
  matchKick: { fontFamily: F.bold, fontSize: 11.5, letterSpacing: 0.8, color: '#B5651D' },
  matchTitle: { fontFamily: F.bold, fontSize: 16.5, lineHeight: 22, color: NAVY, marginTop: 6 },
  matchLiked: { fontFamily: F.bold, fontSize: 13.5, color: GREEN, marginTop: 4 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  pill: { backgroundColor: '#ffffff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  note: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: MUTED, marginTop: 9 },
  good: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: GREEN, backgroundColor: '#E8F6EE', borderRadius: 14, padding: 12, marginBottom: 10, overflow: 'hidden' },
  warn: { fontFamily: F.bold, fontSize: 14, lineHeight: 20, color: '#B5651D', marginBottom: 10 },
});
