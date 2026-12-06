// 1.6.5h: Sohbetteki oyunlar. GameMenu (oyun seçimi + skor) ve GameCard (tek oyun: davet / oyun / sonuç).
// Kurallar ve gizlilik sunucuda: rakibin TKM seçimi ve tutulan sayı istemciye gelmez.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { cancelGame, forfeitGame, GAME_COLORS, GAME_META, inviteGame, levelText, markGameSeen, moveGame, respondGame, type Game, type GameError, type GameKind, type GamesState, type RpsPick } from '@/lib/games';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';
const GREEN = '#1E8E5A';
const ORANGE = '#E07A3F';
const RPS: Record<RpsPick, string> = { r: '✊', p: '✋', s: '✌️' };

function errText(e: GameError, tr: boolean): string {
  switch (e) {
    case 'no_moment':
      return tr ? 'Oynamak için önce bugün bir an seç ⚡' : 'Pick a moment today to play ⚡';
    case 'daily':
      return tr ? 'Bugünkü 6 oyun davetini kullandın. Yarın yine!' : "You've used today's 6 game invites.";
    case 'wait':
      return tr ? 'Sıra sende değil.' : "It's not your turn.";
    case 'bad':
      return tr ? 'Bu hamle olmaz.' : "That move isn't allowed.";
    case 'gone':
    case 'not_active':
      return tr ? 'Bu oyun bitti.' : 'This game is over.';
    default:
      return tr ? 'Bağlantı yok, tekrar dene.' : 'No connection, try again.';
  }
}

// ---------------------------------------------------------------- oyun menüsü
export function GameMenu({
  lang,
  state,
  name,
  onInvite,
  busyKind,
  msg,
  onClose,
}: {
  lang: Lang;
  state: GamesState | null;
  name: string;
  onInvite: (k: GameKind) => void;
  busyKind: GameKind | null;
  msg: string | null;
  onClose: () => void;
}) {
  const tr = (lang as string) === 'tr';
  const sc = state?.scores ?? {};
  const scoreLine = (['rps', 'xox', 'num'] as GameKind[])
    .filter((k) => sc[k])
    .map((k) => `${GAME_META[k].emoji} ${sc[k]!.me}–${sc[k]!.them}`)
    .join(' · ');
  return (
    <View style={m.wrap}>
      <View style={m.head}>
        <Text style={m.kick}>{tr ? '🎮 OYUN OYNA' : '🎮 PLAY A GAME'}</Text>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button">
          <Text style={m.close}>{tr ? 'Kapat ▾' : 'Close ▾'}</Text>
        </Pressable>
      </View>
      {state && !state.meMoment ? (
        <Text style={m.warn}>{tr ? '⚡ Oyun daveti için önce bugün bir an seçmelisin.' : '⚡ Pick a moment today before inviting.'}</Text>
      ) : null}
      <View style={m.row}>
        {(['rps', 'xox', 'num'] as GameKind[]).map((k) => (
          <Pressable
            key={k}
            onPress={() => onInvite(k)}
            disabled={busyKind !== null || (state ? !state.meMoment : false)}
            style={({ pressed }) => [m.game, { backgroundColor: GAME_COLORS[k] }, state && !state.meMoment && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
          >
            {busyKind === k ? <ActivityIndicator color="#ffffff" /> : <Text style={m.emoji}>{GAME_META[k].emoji}</Text>}
            <Text style={[m.gname, { color: '#ffffff' }]}>{tr ? GAME_META[k].tr : GAME_META[k].en}</Text>
          </Pressable>
        ))}
      </View>
      {msg ? <Text style={m.warn}>{msg}</Text> : null}
      {state ? (
        <Text style={m.level}>
          {tr ? 'Seviyen (sadece sen görürsün): ' : 'Your level (only you see it): '}
          {(['rps', 'xox', 'num'] as GameKind[]).map((k) => levelText(k, Number(state.levels[k]) || 0, tr)).join(' · ')}
        </Text>
      ) : null}
      <Text style={m.score}>
        {scoreLine ? (tr ? `${name} ile skor: ${scoreLine}` : `Score with ${name}: ${scoreLine}`) : tr ? 'Kazanan +5 puan alır 🏆' : 'Winner gets +5 points 🏆'}
        {state ? (tr ? ` · bugün ${state.invitesLeft} davet hakkın var` : ` · ${state.invitesLeft} invites left today`) : ''}
      </Text>
    </View>
  );
}

const m = StyleSheet.create({
  wrap: { marginBottom: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kick: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.7, color: '#B5651D' },
  close: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  game: { flex: 1, backgroundColor: '#F1F2F7', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 4, alignItems: 'center', minHeight: 78, justifyContent: 'center' },
  emoji: { fontSize: 22 },
  gname: { fontFamily: F.bold, fontSize: 12.5, color: NAVY, marginTop: 4, textAlign: 'center' },
  score: { fontFamily: F.bold, fontSize: 11.5, color: '#5B5FC7', marginTop: 8, textAlign: 'center' },
  level: { fontFamily: F.medium, fontSize: 11.5, lineHeight: 16, color: '#5D6478', marginTop: 8, textAlign: 'center' },
  warn: { fontFamily: F.bold, fontSize: 12.5, color: '#B5651D', marginTop: 8 },
});

// ---------------------------------------------------------------- tek oyun kartı
export function GameCard({
  game,
  friendId,
  name,
  lang,
  onChanged,
  random,
  onClose,
}: {
  game: Game;
  friendId: string;
  name: string;
  lang: Lang;
  onChanged: () => void;
  random?: boolean; // 1.6.5r: rastgele oyun: rövanş kartın dışında (arkadaşlık akışı)
  onClose?: () => void; // 1.6.9f: biten oyunu sohbetten kaldır
}) {
  const tr = (lang as string) === 'tr';
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [num, setNum] = useState('');
  const meta = GAME_META[game.kind];
  const s = game.state ?? {};

  async function run(p: Promise<{ ok: true } | { ok: false; error: GameError }>, ev: string) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(true);
    setMsg(null);
    const r = await p;
    setBusy(false);
    track('game_action', { kind: game.kind, action: ev, ok: r.ok });
    if (!r.ok) setMsg(errText(r.error, tr));
    else setNum('');
    onChanged();
  }

  // 1.6.6e: rastgele oyunda 10 dk süre + "Oyundan çık" (her aktif oyunda)
  const timed = !!random && game.status === 'active' && !(game as any).bot;
  // 1.6.9d: davet edilen kartı sohbette görünce davet edene "gördü" gider
  useEffect(() => {
    if (game.status === 'invited' && !game.mineInvite) markGameSeen(game.id).catch(() => {});
  }, [game.id, game.status, game.mineInvite]);
  const [nowTs, setNowTs] = useState(Date.now());
  useEffect(() => {
    if (!timed) return;
    const t = setInterval(() => setNowTs(Date.now()), 15000);
    return () => clearInterval(t);
  }, [timed]);
  const deadline = Date.parse(game.updatedAt) + 10 * 60000;
  const minsLeft = Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - nowTs) / 60000)) : null;
  const [confirmQuit, setConfirmQuit] = useState(false);
  // 1.6.8g: rakip henüz hiç hamle yapmadıysa (gelmediyse) çıkmak kaybettirmez, oyun sayılmaz
  const st: any = game.state ?? {};
  const noShow =
    timed &&
    !game.myTurn &&
    ((game.kind === 'xox' && String(st.board ?? '').replace(/_/g, '').length <= 1) ||
      (game.kind === 'rps' && Number(st.round ?? 1) <= 1 && !Number(st.sa ?? 0) && !Number(st.sb ?? 0)));
  const endNote =
    game.status === 'done' && game.state?.end
      ? game.state.end === 'timeout'
        ? game.winner === 'me'
          ? tr ? '⏳ Rakibin 10 dakika içinde oynamadı.' : "⏳ Your opponent didn't move for 10 minutes."
          : tr ? '⏳ 10 dakika hamle yapmadığın için oyun bitti.' : "⏳ You didn't move for 10 minutes."
        : game.state.end === 'noshow'
          ? tr ? '👻 Rakip gelmedi, oyun sayılmadı.' : "👻 Opponent didn't show up. The game doesn't count."
        : game.state.end === 'forfeit'
          ? game.winner === 'me'
            ? tr ? `🏳️ ${name} oyundan çıktı.` : `🏳️ ${name} left the game.`
            : tr ? '🏳️ Oyundan çıktın.' : '🏳️ You left the game.'
          : null
      : null;
  const footer =
    game.status === 'active' ? (
      <View style={c.foot}>
        {timed && minsLeft !== null ? (
          <Text style={c.timer}>
            {game.myTurn
              ? tr ? `⏳ ${minsLeft} dk içinde oyna, yoksa oyun biter` : `⏳ Move within ${minsLeft} min or you lose`
              : noShow
                ? tr ? `🔔 Rakibine haber verdik · ${minsLeft} dk içinde gelmezse kazanırsın` : `🔔 We notified them · if they don't come in ${minsLeft} min, you win`
                : tr ? `⏳ Rakibin ${minsLeft} dk içinde oynamazsa kazanırsın` : `⏳ If they don't move in ${minsLeft} min, you win`}
          </Text>
        ) : (
          <View />
        )}
        {confirmQuit ? (
          <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Text style={c.quitAsk}>{noShow ? (tr ? 'Rakip gelmedi, oyun sayılmaz.' : "They didn't come; it won't count.") : tr ? 'Çıkarsan kaybedersin.' : 'You will lose.'}</Text>
            <Pressable onPress={() => run(forfeitGame(game.id), 'forfeit')} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={c.undo}>{tr ? 'Çık' : 'Leave'}</Text>
            </Pressable>
            <Pressable onPress={() => setConfirmQuit(false)} hitSlop={8} accessibilityRole="button">
              <Text style={c.quitNo}>{tr ? 'Vazgeç' : 'Stay'}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setConfirmQuit(true)} hitSlop={8} accessibilityRole="button">
            <Text style={c.quitLink}>{tr ? 'Oyundan çık' : 'Leave game'}</Text>
          </Pressable>
        )}
      </View>
    ) : endNote ? (
      <Text style={c.endNote}>{endNote}</Text>
    ) : null;

  const head = (
    <View style={[c.headRow, c.band, { backgroundColor: GAME_COLORS[game.kind] }]}>
      <Text style={[c.kick, { color: '#ffffff' }]}>
        {meta.emoji} {(tr ? meta.tr : meta.en).toLocaleUpperCase(tr ? 'tr-TR' : 'en-US')}
      </Text>
      {game.status === 'active' ? (
        <Text style={[c.turn, { color: '#ffffff' }, !game.myTurn && { opacity: 0.85 }]}>
          {game.myTurn ? (tr ? 'Sıra sende 👆' : 'Your turn 👆') : tr ? `${name} oynuyor…` : `${name}'s turn…`}
        </Text>
      ) : null}
    </View>
  );

  // ---- davet
  if (game.status === 'invited') {
    return (
      <View style={c.card}>
        {head}
        {game.mineInvite ? (
          <>
            <Text style={c.text}>
              {game.seen
                ? tr
                  ? `👀 ${name} davetini gördü, geliyor… Başka ekrana geçebilirsin, kabul edince haber vereceğiz.`
                  : `👀 ${name} saw your invite… You can leave, we'll tell you when they accept.`
                : tr
                  ? `Davet gönderildi 🔔 ${name} kabul edince başlar. Beklemen gerekmez, kabul edince haber vereceğiz.`
                  : `Invite sent 🔔 Starts when ${name} accepts. No need to wait, we'll let you know.`}
            </Text>
            {/* 1.6.5r: davet geri al (günlük haktan düşmez, karşı tarafa bildirim gitmez) */}
            <Pressable
              onPress={() =>
                run(
                  cancelGame(game.id).then((ok) => (ok ? { ok: true as const } : { ok: false as const, error: 'gone' as GameError })),
                  'cancel'
                )
              }
              disabled={busy}
              hitSlop={8}
              style={{ alignSelf: 'flex-end', marginTop: 6 }}
              accessibilityRole="button"
            >
              <Text style={c.undo}>{tr ? 'Geri al' : 'Undo'}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={c.title}>{tr ? `${name} seni ${meta.tr} oynamaya çağırdı!` : `${name} invited you to ${meta.en}!`}</Text>
            <View style={c.btns}>
              <Pressable onPress={() => run(respondGame(game.id, true), 'accept')} disabled={busy} style={[c.btn, { flex: 1 }]} accessibilityRole="button">
                {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={c.btnText}>{tr ? '🎮 Kabul et' : '🎮 Accept'}</Text>}
              </Pressable>
              <Pressable onPress={() => run(respondGame(game.id, false), 'decline')} disabled={busy} style={[c.btnGhost, { flex: 1 }]} accessibilityRole="button">
                <Text style={c.btnGhostText}>{tr ? 'Şimdi değil' : 'Not now'}</Text>
              </Pressable>
            </View>
          </>
        )}
        {msg ? <Text style={c.warn}>{msg}</Text> : null}
      </View>
    );
  }

  // ---- bitti
  const doneBox =
    game.status === 'done' ? (
      <View style={c.done}>
        <Text style={[c.doneText, game.winner === 'them' && { color: '#B5651D' }, !game.winner && { color: NAVY }]}>
          {game.winner === 'me'
            ? tr
              ? '🏆 Kazandın!'
              : '🏆 You won!'
            : game.winner === 'them'
              ? tr
                ? `${name} kazandı. Rövanş? 😏`
                : `${name} won. Rematch? 😏`
              : tr
                ? '🤝 Berabere'
                : '🤝 Draw'}
        </Text>
        {!random ? (
          <Pressable
            onPress={() =>
              run(
                inviteGame(friendId, game.kind, game.id).then((r) => (r.ok ? { ok: true as const } : r)),
                'rematch'
              )
            }
            disabled={busy}
            style={[c.btn, { marginTop: 8 }]}
            accessibilityRole="button"
          >
            {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={c.btnText}>{tr ? '🔁 Rövanş' : '🔁 Rematch'}</Text>}
          </Pressable>
        ) : null}
        {onClose ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              track('game_action', { act: 'close', kind: game.kind });
              onClose();
            }}
            hitSlop={8}
            style={({ pressed }) => [c.closeBtn, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Text style={c.closeText}>{tr ? 'Kapat' : 'Close'}</Text>
          </Pressable>
        ) : null}
      </View>
    ) : null;

  // ---- ✊✋✌️ (1.6.5v: kimde ne var net görünsün: durum şeridi, el sayısı, noktalı skor, renkli el sonucu, etiketli seçimler)
  if (game.kind === 'rps') {
    const last = s.last;
    const me = Number(s.me ?? 0);
    const them = Number(s.them ?? 0);
    const round = Number(s.round ?? 1);
    const myPick = s.my_pick as RpsPick | null | undefined;
    const NAMES: Record<RpsPick, { tr: string; en: string }> = { r: { tr: 'Taş', en: 'Rock' }, p: { tr: 'Kağıt', en: 'Paper' }, s: { tr: 'Makas', en: 'Scissors' } };
    const BEATS: Record<RpsPick, RpsPick> = { r: 's', p: 'r', s: 'p' };
    const why = (a: RpsPick, b: RpsPick) => {
      const w = BEATS[a] === b ? a : b;
      return {
        r: tr ? 'Taş makası kırar' : 'Rock breaks scissors',
        p: tr ? 'Kağıt taşı sarar' : 'Paper covers rock',
        s: tr ? 'Makas kağıdı keser' : 'Scissors cut paper',
      }[w];
    };
    const dots = (n: number) => [0, 1, 2].map((i) => (i < n ? '●' : '○')).join('');
    const status =
      game.status !== 'active'
        ? null
        : myPick
          ? { t: tr ? `✓ ${RPS[myPick]} ${NAMES[myPick].tr} seçtin · ${name} düşünüyor ⏳` : `✓ You picked ${RPS[myPick]} · ${name} is thinking ⏳`, bg: '#EEF2FF', fg: '#3730A3' }
          : s.them_picked
            ? { t: tr ? `🔥 ${name} seçti! Sıra sende 👇` : `🔥 ${name} picked! Your turn 👇`, bg: '#DCFCE7', fg: '#166534' }
            : { t: tr ? '👇 Seçimini yap (rakip görmez)' : '👇 Make your pick (hidden)', bg: '#FFF4E8', fg: '#9A4A12' };
    return (
      <View style={c.card}>
        {head}
        {status ? (
          <View style={[c.status, { backgroundColor: status.bg }]}>
            <Text style={[c.statusText, { color: status.fg }]}>{status.t}</Text>
          </View>
        ) : null}
        <View style={c.score}>
          <View style={{ alignItems: 'flex-start' }}>
            <Text style={c.scoreSide}>{tr ? 'Sen' : 'You'}</Text>
            <Text style={c.dots}>{dots(me)}</Text>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={c.scoreNum}>
              {me} – {them}
            </Text>
            <Text style={c.roundText}>{game.status === 'active' ? (tr ? `${round}. el · ilk 3 alan kazanır` : `Round ${round} · first to 3`) : tr ? 'ilk 3 alan kazanır' : 'first to 3'}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={c.scoreSide} numberOfLines={1}>
              {name}
            </Text>
            <Text style={c.dots}>{dots(them)}</Text>
          </View>
        </View>
        {last ? (
          <View style={[c.lastBox, last.w === 'me' ? c.lastWin : last.w === 'them' ? c.lastLose : c.lastDraw]}>
            <Text style={c.lastKick}>{tr ? `${Number(last.round ?? round - 1)}. EL` : `ROUND ${Number(last.round ?? round - 1)}`}</Text>
            <View style={c.reveal}>
              <View style={{ alignItems: 'center' }}>
                <Text style={c.big}>{RPS[last.me as RpsPick] ?? '❔'}</Text>
                <Text style={c.small}>{tr ? 'Sen' : 'You'}</Text>
              </View>
              <Text style={c.vs}>vs</Text>
              <View style={{ alignItems: 'center' }}>
                <Text style={c.big}>{RPS[last.them as RpsPick] ?? '❔'}</Text>
                <Text style={c.small} numberOfLines={1}>
                  {name}
                </Text>
              </View>
            </View>
            <Text style={[c.res, last.w === 'them' && { color: '#B5651D' }, last.w === 'd' && { color: NAVY }]}>
              {last.w === 'me'
                ? tr
                  ? 'Bu eli sen aldın 🎉'
                  : 'You took this round 🎉'
                : last.w === 'them'
                  ? tr
                    ? `Bu eli ${name} aldı`
                    : `${name} took this round`
                  : tr
                    ? 'Berabere, el tekrar 🤝'
                    : 'Draw, replay 🤝'}
            </Text>
            {last.w !== 'd' && last.me && last.them ? <Text style={c.why}>{why(last.me as RpsPick, last.them as RpsPick)}</Text> : null}
          </View>
        ) : null}
        {game.status === 'active' ? (
          <View style={c.picks}>
            {(['r', 'p', 's'] as RpsPick[]).map((k) => {
              const chosen = myPick === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => run(moveGame(game.id, { pick: k }), 'pick')}
                  disabled={busy || !!myPick}
                  style={({ pressed }) => [
                    c.pick,
                    chosen && { borderColor: '#4F46E5', backgroundColor: '#EEF2FF' },
                    !!myPick && !chosen && { opacity: 0.35 },
                    pressed && { borderColor: PEACH, backgroundColor: '#FFF4EA' },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={c.pickText}>{RPS[k]}</Text>
                  <Text style={c.pickName}>{tr ? NAMES[k].tr : NAMES[k].en}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {doneBox}
        {footer}
        {msg ? <Text style={c.warn}>{msg}</Text> : null}
      </View>
    );
  }

  // ---- ❌⭕
  if (game.kind === 'xox') {
    const board: string = typeof s.board === 'string' ? s.board : '_________';
    const line: number[] = typeof s.line === 'string' && s.line ? s.line.split(',').map((x: string) => Number(x)) : [];
    const myMark = s.my_mark === 'X' ? 'X' : 'O';
    return (
      <View style={c.card}>
        {head}
        <Text style={c.text}>{tr ? `Sen ${myMark === 'X' ? '❌' : '⭕'} · üçünü yan yana dizen kazanır` : `You are ${myMark === 'X' ? '❌' : '⭕'} · three in a row wins`}</Text>
        <View style={c.board}>
          {board.split('').map((ch, i) => {
            const can = game.status === 'active' && game.myTurn && ch === '_' && !busy;
            return (
              <Pressable
                key={i}
                onPress={() => can && run(moveGame(game.id, { cell: i }), 'cell')}
                disabled={!can}
                style={[c.cell, line.includes(i) && c.cellWin, s.lastcell === i && game.status === 'active' && c.cellLast]}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}`}
              >
                <Text style={[c.mark, ch === 'O' && { color: ORANGE }]}>{ch === 'X' ? '❌' : ch === 'O' ? '⭕' : ''}</Text>
              </Pressable>
            );
          })}
        </View>
        {doneBox}
        {footer}
        {msg ? <Text style={c.warn}>{msg}</Text> : null}
      </View>
    );
  }

  // ---- 🔢 Sayı Tut
  const guesses: { g: number; r: string }[] = Array.isArray(s.guesses) ? s.guesses : [];
  const last = s.last;
  const pending: number | null = typeof s.pending === 'number' ? s.pending : null;
  const secret: number | null = typeof s.secret === 'number' ? s.secret : null;
  const n = parseInt(num, 10);
  const valid = Number.isFinite(n) && n >= 1 && n <= 100;
  return (
    <View style={c.card}>
      {head}
      <View style={c.score}>
        <Text style={c.scoreSide}>{tr ? 'Sen' : 'You'}</Text>
        <Text style={c.scoreNum}>
          {s.me ?? 0} – {s.them ?? 0}
        </Text>
        <Text style={c.scoreSide} numberOfLines={1}>
          {name}
        </Text>
      </View>
      {last && game.status === 'active' ? (
        <Text style={c.res}>
          {last.mine
            ? tr
              ? `${last.secret} sayısını ${last.n} tahminde bildin ✓`
              : `You guessed ${last.secret} in ${last.n} ✓`
            : tr
              ? `${name} sayını ${last.n} tahminde bildi`
              : `${name} guessed your number in ${last.n}`}
          {typeof last.cme === 'number' && typeof last.cthem === 'number'
            ? tr
              ? ` · tur: sen ${last.cme}, ${name} ${last.cthem} tahmin`
              : ` · round: you ${last.cme}, ${name} ${last.cthem}`
            : ''}
        </Text>
      ) : null}
      {game.status === 'active' ? (
        <>
          <Text style={c.text}>
            {s.i_hold
              ? tr
                ? `Sen tutuyorsun · ${s.pair}. tur · 2 turu alan kazanır`
                : `You hold the number · round ${s.pair} · first to 2`
              : tr
                ? `Sen tahmin ediyorsun · ${s.pair}. tur · az tahminde bilen turu alır`
                : `You're guessing · round ${s.pair} · fewer guesses wins`}
          </Text>
          {s.i_hold && secret != null ? (
            <View style={c.secret}>
              <Text style={c.secretText}>{tr ? 'Tuttuğun sayı' : 'Your number'}</Text>
              <Text style={c.secretText}>🔒 {secret}</Text>
            </View>
          ) : null}
          {guesses.length ? (
            <View style={c.hist}>
              {guesses.map((x, i) => (
                <View key={i} style={c.histRow}>
                  <Text style={c.histText}>{s.i_hold ? `${name}: ${x.g}` : `${tr ? 'Sen' : 'You'}: ${x.g}`}</Text>
                  <Text style={[c.histText, { color: x.r === 'up' ? '#4F46E5' : x.r === 'down' ? ORANGE : GREEN }]}>
                    {x.r === 'up' ? (tr ? '⬆ Yukarı' : '⬆ Higher') : x.r === 'down' ? (tr ? '⬇ Aşağı' : '⬇ Lower') : tr ? '✓ Bildi' : '✓ Got it'}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {s.i_hold ? (
            !s.has_secret ? (
              <>
                <Text style={c.title}>{tr ? '1 ile 100 arası bir sayı tut' : 'Pick a number from 1 to 100'}</Text>
                <View style={c.inp}>
                  <TextInput value={num} onChangeText={(t) => setNum(t.replace(/[^0-9]/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="42" style={c.field} maxLength={3} />
                  <Pressable onPress={() => valid && run(moveGame(game.id, { secret: n }), 'secret')} disabled={!valid || busy} style={[c.go, (!valid || busy) && { opacity: 0.5 }]} accessibilityRole="button">
                    <Text style={c.btnText}>{tr ? '🔒 Tut' : '🔒 Lock'}</Text>
                  </Pressable>
                </View>
              </>
            ) : pending != null && secret != null ? (
              <>
                <Text style={c.title}>{tr ? `${name} ${pending} dedi. Ne dersin?` : `${name} guessed ${pending}. Your answer?`}</Text>
                <View style={c.btns}>
                  <Pressable
                    onPress={() => run(moveGame(game.id, { reply: 'up' }), 'reply')}
                    disabled={busy || secret <= pending}
                    style={[c.ud, { backgroundColor: '#EEF0FF' }, secret <= pending && { opacity: 0.3 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[c.udText, { color: '#4F46E5' }]}>{tr ? '⬆ Yukarı' : '⬆ Higher'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => run(moveGame(game.id, { reply: 'down' }), 'reply')}
                    disabled={busy || secret >= pending}
                    style={[c.ud, { backgroundColor: '#FFF1E8' }, secret >= pending && { opacity: 0.3 }]}
                    accessibilityRole="button"
                  >
                    <Text style={[c.udText, { color: ORANGE }]}>{tr ? '⬇ Aşağı' : '⬇ Lower'}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text style={c.text}>{tr ? `${name} tahmin ediyor… ⏳` : `${name} is guessing… ⏳`}</Text>
            )
          ) : !s.has_secret ? (
            <Text style={c.text}>{tr ? `${name} bir sayı tutuyor… ⏳` : `${name} is picking a number… ⏳`}</Text>
          ) : pending != null ? (
            <Text style={c.text}>{tr ? `${pending} dedin · ${name} cevaplıyor… ⏳` : `You said ${pending} · ${name} is answering… ⏳`}</Text>
          ) : (
            <View style={c.inp}>
              <TextInput value={num} onChangeText={(t) => setNum(t.replace(/[^0-9]/g, '').slice(0, 3))} keyboardType="number-pad" placeholder={tr ? 'Tahminin' : 'Your guess'} style={c.field} maxLength={3} />
              <Pressable onPress={() => valid && run(moveGame(game.id, { guess: n }), 'guess')} disabled={!valid || busy} style={[c.go, (!valid || busy) && { opacity: 0.5 }]} accessibilityRole="button">
                <Text style={c.btnText}>{tr ? 'Tahmin et' : 'Guess'}</Text>
              </Pressable>
            </View>
          )}
        </>
      ) : null}
      {doneBox}
        {footer}
      {msg ? <Text style={c.warn}>{msg}</Text> : null}
    </View>
  );
}

const c = StyleSheet.create({
  foot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, gap: 8 },
  timer: { flex: 1, fontFamily: F.medium, fontSize: 12, color: '#B5651D' },
  quitLink: { fontFamily: F.bold, fontSize: 12.5, color: '#7A7F94' },
  quitAsk: { fontFamily: F.medium, fontSize: 12.5, color: '#5D6478' },
  quitNo: { fontFamily: F.bold, fontSize: 12.5, color: NAVY },
  endNote: { fontFamily: F.medium, fontSize: 12.5, color: '#5D6478', marginTop: 8, textAlign: 'center' },
  undo: { fontFamily: 'DMSans_700Bold', fontSize: 12.5, color: '#B42318' },
  status: { borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, marginTop: 10 },
  statusText: { fontFamily: F.bold, fontSize: 13.5, lineHeight: 18 },
  dots: { fontSize: 13, letterSpacing: 2, color: '#4F46E5', marginTop: 1 },
  roundText: { fontFamily: F.medium, fontSize: 10.5, color: MUTED, marginTop: 1 },
  lastBox: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, marginTop: 10, alignItems: 'center' },
  lastWin: { backgroundColor: '#DCFCE7' },
  lastLose: { backgroundColor: '#FFEDD5' },
  lastDraw: { backgroundColor: '#F1F2F7' },
  lastKick: { fontFamily: F.bold, fontSize: 10.5, letterSpacing: 0.8, color: MUTED },
  why: { fontFamily: F.medium, fontSize: 12, color: '#5D6478', marginTop: 2 },
  pickName: { fontFamily: F.bold, fontSize: 11.5, color: NAVY, marginTop: 2 },
  card: { backgroundColor: '#ffffff', borderRadius: 22, padding: 14, paddingTop: 0, marginHorizontal: 12, marginVertical: 6, overflow: 'hidden',
    shadowColor: '#0F2A52', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  band: { marginHorizontal: -14, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 2 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  kick: { fontFamily: F.bold, fontSize: 12, letterSpacing: 0.7, color: '#B5651D', flexShrink: 1 },
  turn: { fontFamily: F.bold, fontSize: 12.5, color: MUTED },
  title: { fontFamily: F.bold, fontSize: 15, lineHeight: 21, color: NAVY, marginTop: 8 },
  text: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#5D6478', marginTop: 8 },
  btns: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btn: { backgroundColor: NAVY, borderRadius: 14, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  btnGhost: { backgroundColor: '#F1F2F7', borderRadius: 14, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnGhostText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  warn: { fontFamily: F.bold, fontSize: 12.5, color: '#B5651D', marginTop: 8 },
  score: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F2F3FA', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginTop: 10 },
  scoreSide: { fontFamily: F.bold, fontSize: 13.5, color: NAVY, maxWidth: 110 },
  scoreNum: { fontFamily: F.bold, fontSize: 20, color: NAVY },
  reveal: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', marginTop: 10 },
  big: { fontSize: 38 },
  small: { fontFamily: F.bold, fontSize: 11, color: MUTED, maxWidth: 90 },
  vs: { fontFamily: F.bold, fontSize: 14, color: MUTED },
  res: { fontFamily: F.bold, fontSize: 13.5, color: GREEN, textAlign: 'center', marginTop: 8 },
  picks: { flexDirection: 'row', gap: 8, marginTop: 10 },
  pick: { flex: 1, borderWidth: 2, borderColor: '#E2E5EE', borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  pickText: { fontSize: 28 },
  board: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10, justifyContent: 'center' },
  cell: { width: '31%', aspectRatio: 1, backgroundColor: '#F2F3FA', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cellWin: { backgroundColor: '#E8F6EE' },
  cellLast: { borderWidth: 2, borderColor: PEACH },
  mark: { fontSize: 30, color: NAVY },
  done: { backgroundColor: '#F2F8F4', borderRadius: 14, padding: 10, marginTop: 10 },
  closeBtn: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16, marginTop: 4 },
  closeText: { fontFamily: F.bold, fontSize: 13.5, color: '#6B7280' },
  doneText: { fontFamily: F.bold, fontSize: 15, color: GREEN, textAlign: 'center' },
  secret: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: NAVY, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginTop: 10 },
  secretText: { fontFamily: F.bold, fontSize: 14, color: '#ffffff' },
  hist: { marginTop: 8, gap: 5 },
  histRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#F2F3FA', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 7 },
  histText: { fontFamily: F.bold, fontSize: 13.5, color: NAVY },
  inp: { flexDirection: 'row', gap: 8, marginTop: 10 },
  field: { flex: 1, borderWidth: 2, borderColor: '#E2E5EE', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, fontSize: 20, fontFamily: F.bold, color: NAVY },
  go: { backgroundColor: NAVY, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  ud: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  udText: { fontFamily: F.bold, fontSize: 15 },
});
