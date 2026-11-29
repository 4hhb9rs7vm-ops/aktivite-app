// 1.6.4: Arkadaşla sohbet: yalnızca hazır mesajlar, tek dokunuşla cevap, emoji tepkisi.
// Kurallar sunucuda (günde 3 mesaj, saat/an uygunluğu, mesaj kapatma). Mesajlar 30 gün görünür.
import { ComponentType, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import type { Friend } from '@/lib/friends';
import { Avatar } from '@/components/QrSheet';
import { NotifNudge } from '@/components/NotifNudge';
import { notifyInboxChanged } from '@/lib/inbox';
import {
  deleteFriendMsg,
  fmsgAvailable,
  fmsgDef,
  FMSG_EMOJIS,
  getFriendThread,
  loadFmsgCatalog,
  reactFriendMsg,
  replyFriendMsg,
  sendFriendMsg,
  markThreadSeen,
  setFriendMsgsOpen,
  type FmsgDef,
  type FmsgItem,
  type FmsgKind,
  type FmsgSendError,
  type FmsgThread,
} from '@/lib/friendMsgs';

type ActivityInfo = { name: string; Icon: ComponentType<{ size?: number; color?: string; weight?: any }>; fg: string };

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const BG = '#F4F5F7';
const INK = '#16161A';
const MUTED = '#6B6F7B';
const DANGER = '#B3261E';
const GREEN = '#1E8E5A';

const TEXT = {
  tr: {
    noMoment: 'Şu an anı yok',
    today: 'BUGÜN',
    yesterday: 'DÜN',
    you: 'Sen',
    tabs: { together: 'Birlikte', check: 'Hal hatır', support: 'Destek', hello: 'Selam' } as Record<FmsgKind, string>,
    left: (n: number) => (n > 0 ? `Bugün bu arkadaşına ${n} mesaj daha gönderebilirsin` : 'Bugünlük mesaj hakkın doldu, yarın yine yazabilirsin'),
    noneNow: 'Şu an bu türde gönderebileceğin mesaj yok.',
    empty: (n: string) => `${n} ile henüz mesajınız yok. Aşağıdan bir mesaj seç.`,
    closedByMe: (_n: string) => 'Bu kişiden mesaj almayı kapattın. Yazmak için önce mesajları aç.',
    closedByThem: (n: string) => `${n} şu an mesaj almıyor. Sadece ne yaptığını sorabilirsin.`,
    openMsgs: 'Mesajları aç',
    askBtn: 'Ne yaptığını sor 👀',
    together: (a: string) => `${a} · ikiniz de şu an bu anı seçtiniz`,
    youToo: (a: string) => `Sen de seç: ${a}`,
    askBack: (m: string) => `↩︎ Sen de sor: ${m}`,
    sugKick: 'ŞU AN İÇİN',
    sugSend: 'Gönder',
    menuClose: (_n: string) => 'Bu kişiden mesaj alma',
    menuOpen: (_n: string) => 'Bu kişiden mesajları aç',
    menuRemove: 'Arkadaşlıktan çıkar',
    menuReport: 'Şikâyet et',
    del: 'Mesajı sil',
    cancel: 'Vazgeç',
    note: 'Arkadaşlıktan çıkarsan sohbet iki tarafta da silinir.',
    err: {
      not_friend: 'Artık arkadaş değilsiniz.',
      you_closed: 'Bu kişiden mesaj almayı kapattın. Önce mesajları aç.',
      closed: 'Bu kişi şu an mesaj almıyor.',
      not_now: 'Bu mesaj şu an gönderilemiyor.',
      limit: 'Bugünlük mesaj hakkın doldu.',
      network: 'Bağlantı yok, biraz sonra tekrar dene.',
    } as Record<FmsgSendError, string>,
  },
  en: {
    noMoment: 'No moment right now',
    today: 'TODAY',
    yesterday: 'YESTERDAY',
    you: 'You',
    tabs: { together: 'Together', check: 'Check in', support: 'Support', hello: 'Hello' } as Record<FmsgKind, string>,
    left: (n: number) => (n > 0 ? `You can send this friend ${n} more today` : "You've used today's messages, write again tomorrow"),
    noneNow: 'Nothing of this kind to send right now.',
    empty: (n: string) => `No messages with ${n} yet. Pick one below.`,
    closedByMe: (n: string) => `You turned off messages from ${n}. Turn them on to write.`,
    closedByThem: (n: string) => `${n} isn't taking messages right now. You can only ask what they're doing.`,
    openMsgs: 'Turn on messages',
    askBtn: 'Ask what they’re doing 👀',
    together: (a: string) => `${a} · you both picked this moment`,
    youToo: (a: string) => `Pick it too: ${a}`,
    askBack: (m: string) => `↩︎ Ask back: ${m}`,
    sugKick: 'FOR RIGHT NOW',
    sugSend: 'Send',
    menuClose: (n: string) => `Turn off messages from ${n}`,
    menuOpen: (n: string) => `Turn on messages from ${n}`,
    menuRemove: 'Remove friend',
    menuReport: 'Report',
    del: 'Delete message',
    cancel: 'Cancel',
    note: 'If you remove this friend, the chat is deleted on both sides.',
    err: {
      not_friend: "You're no longer friends.",
      you_closed: 'You turned off messages from this person. Turn them on first.',
      closed: "This person isn't taking messages right now.",
      not_now: "This message can't be sent right now.",
      limit: "You've used today's messages.",
      network: 'No connection, try again a bit later.',
    } as Record<FmsgSendError, string>,
  },
};

type Props = {
  visible: boolean;
  lang: Lang;
  friend: Friend | null;
  topInset: number;
  bottomInset: number;
  myActivityId: string | null;
  activityInfo: (id: string) => ActivityInfo | null;
  onClose: () => void;
  onPickActivity: (id: string) => void;
  onAsk: (f: Friend) => void;
  onRemove: (f: Friend) => void;
  onReport: (f: Friend) => void;
  suggestKey?: string | null; // 1.6.4n: "Arkadaşın şu an …" bildiriminden gelen hazır mesaj
};

function istanbulDay(iso: string): string {
  return new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(0, 10);
}
function clockOf(iso: string): string {
  return new Date(Date.parse(iso) + 3 * 3600 * 1000).toISOString().slice(11, 16);
}

export function FriendChat(p: Props) {
  const { visible, lang, friend } = p;
  const tx = (lang as string) === 'tr' ? TEXT.tr : TEXT.en;
  const tr = (lang as string) === 'tr';
  const [cat, setCat] = useState<FmsgDef[]>([]);
  const [th, setTh] = useState<FmsgThread | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [tab, setTab] = useState<FmsgKind>('together');
  const [sugUsed, setSugUsed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0); // 1.6.4b: mesaj gönderince bildirim sorusu
  const [menu, setMenu] = useState(false);
  const [sheetFor, setSheetFor] = useState<FmsgItem | null>(null);
  const scroll = useRef<ScrollView>(null);
  const alive = useRef(true);

  const reload = useCallback(async () => {
    if (!friend) return;
    const t = await getFriendThread(friend.id);
    if (!alive.current) return;
    if (t) setTh(t);
  }, [friend]);

  useEffect(() => {
    alive.current = true;
    if (!visible || !friend) return;
    setTh(null);
    setErr(null);
    setMenu(false);
    setSugUsed(false);
    setSheetFor(null);
    setLoading(true);
    Promise.all([loadFmsgCatalog(), getFriendThread(friend.id)]).then(([c, t]) => {
      if (!alive.current) return;
      setCat(c);
      setTh(t);
      setLoading(false);
    });
    // 1.6.4c: sohbet açıldı, okunmadı sayısı sıfırlansın
    const fid = friend.id;
    markThreadSeen(fid).then(() => notifyInboxChanged());
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') reload().then(() => markThreadSeen(fid));
    });
    return () => {
      alive.current = false;
      sub.remove();
      markThreadSeen(fid).then(() => notifyInboxChanged()); // açıkken gelenler de okunmuş sayılsın
    };
  }, [visible, friend, reload]);

  if (!friend) return null;
  const f = friend;
  const name = th?.name || f.name;
  const actId = th ? th.activity : f.activityId;
  const info = actId ? p.activityInfo(actId) : null;
  const label = (o: { tr: string; en: string }) => (tr ? o.tr : o.en);
  const left = th ? Math.max(0, th.limit - th.sentToday) : 0;
  const avail = fmsgAvailable(cat, actId);
  // 1.6.4n: bildirimden gelen hazır mesaj (gönderilebiliyorsa)
  const sugDef =
    p.suggestKey && th && left > 0 && !th.closedByMe && !th.closedByThem
      ? avail.find((d) => d.key === p.suggestKey) ?? (p.suggestKey === 'c_how' ? null : avail.find((d) => d.key === 'c_how') ?? null)
      : null;
  const kinds = (['together', 'check', 'support', 'hello'] as FmsgKind[]).filter((k) => cat.some((d) => d.kind === k));

  async function send(d: FmsgDef) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setErr(null);
    setBusy(`s${d.key}`);
    const r = await sendFriendMsg(f.id, d.key);
    setBusy(null);
    if (!alive.current) return;
    if (!r.ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setErr(tx.err[r.error]);
      reload();
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setNudge((n) => (n ? n : 1));
    await reload();
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
  }

  async function reply(m: FmsgItem, key: string) {
    if (busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBusy(`r${m.id}`);
    const r = await replyFriendMsg(m.id, key);
    setBusy(null);
    if (!alive.current) return;
    if (!r.ok) {
      setErr(tx.err.network);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (r.pick) {
      // "Birlikte yapalım"a evet: senin anın seçilir
      p.onClose();
      setTimeout(() => p.onPickActivity(r.pick!), 350);
      return;
    }
    await reload();
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80); // "Sen de sor" görünsün
  }

  // Hangi mesajla karşılık verilir: hal hatır soruları aynısıyla, "Selam" → "Bugün nasılsın?"
  function askBackFor(d: FmsgDef): FmsgDef | null {
    if (d.kind === 'check') return d;
    if (d.kind === 'hello') return fmsgDef('c_how');
    return null;
  }

  async function react(m: FmsgItem, emoji: string) {
    setSheetFor(null);
    Haptics.selectionAsync().catch(() => {});
    const cur = m.mine ? m.reactOnReply : m.reactOnMsg;
    const ok = await reactFriendMsg(m.id, cur === emoji ? null : emoji);
    if (ok) reload();
  }

  async function del(m: FmsgItem) {
    setSheetFor(null);
    const ok = await deleteFriendMsg(m.id);
    if (ok) reload();
  }

  async function toggleOpen(open: boolean) {
    setMenu(false);
    Haptics.selectionAsync().catch(() => {});
    const ok = await setFriendMsgsOpen(f.id, open);
    if (ok) reload();
    else setErr(tx.err.network);
  }

  // Günlere göre
  const today = istanbulDay(new Date().toISOString());
  const yest = istanbulDay(new Date(Date.now() - 86400000).toISOString());
  const dayName = (d: string) => (d === today ? tx.today : d === yest ? tx.yesterday : d.split('-').reverse().join('.'));
  let lastDay = '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: p.topInset }]}>
        <View style={styles.head}>
          <Pressable onPress={p.onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Geri">
            <Ionicons name="chevron-back" size={26} color={NAVY} />
          </Pressable>
          <Avatar name={name} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {info ? (
              <View style={styles.statusRow}>
                <View style={styles.dot} />
                <info.Icon size={14} color={info.fg} weight="duotone" />
                <Text style={styles.status} numberOfLines={1}>
                  {info.name}
                </Text>
              </View>
            ) : (
              <Text style={styles.statusMuted}>{tx.noMoment}</Text>
            )}
          </View>
          <Pressable onPress={() => setMenu(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Menü">
            <Ionicons name="ellipsis-horizontal" size={22} color={NAVY} />
          </Pressable>
        </View>

        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          contentContainerStyle={styles.msgs}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          {loading ? <ActivityIndicator color={NAVY} style={{ marginTop: 40 }} /> : null}
          {!loading && th && th.msgs.length === 0 ? <Text style={styles.empty}>{tx.empty(name)}</Text> : null}
          {(th?.msgs ?? []).map((m) => {
            const d = fmsgDef(m.key);
            if (!d) return null;
            const day = istanbulDay(m.at);
            const sep = day !== lastDay ? <Text style={styles.day}>{dayName(day)}</Text> : null;
            lastDay = day;
            const rep = m.reply ? d.replies.find((x) => x.key === m.reply) : null;
            const pickInfo = d.kind === 'together' && m.reply === 'yes' && d.pick ? p.activityInfo(d.pick) : null;
            const bothNow = !!pickInfo && actId === d.pick && p.myActivityId === d.pick && day === today;
            const iCanJoin = !!pickInfo && m.mine && actId === d.pick && p.myActivityId !== d.pick && day === today;
            // 1.6.4j: hal hatır sorusuna cevap verdiysen "Sen de sor" (aynı soru ona gider; günlük 3 sınırına sayılır)
            const back = !m.mine && m.reply && day === today ? askBackFor(d) : null;
            const backShown =
              !!back &&
              left > 0 &&
              !th?.closedByMe &&
              !th?.closedByThem &&
              avail.some((x) => x.key === back.key) &&
              !(th?.msgs ?? []).some((x) => x.mine && x.key === back.key && x.id > m.id);
            return (
              <View key={m.id}>
                {sep}
                <Pressable
                  onLongPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    setSheetFor(m);
                  }}
                  delayLongPress={300}
                  style={[styles.bubble, m.mine ? styles.me : styles.them]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.bText, m.mine && { color: '#ffffff' }]}>{`${d.emoji} ${label(d)}`}</Text>
                  {rep ? (
                    <Text style={[styles.rep, m.mine && styles.repMe]}>
                      {`${m.mine ? name : tx.you}: ${label(rep)}`}
                      {m.reactOnReply ? `  ${m.reactOnReply}` : ''}
                    </Text>
                  ) : null}
                  <Text style={[styles.time, m.mine && { color: '#AFC0DA' }]}>{clockOf(m.at)}</Text>
                  {!m.mine && !m.reply ? (
                    <View style={styles.chips}>
                      {d.replies.map((o) => (
                        <Pressable
                          key={o.key}
                          onPress={() => reply(m, o.key)}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.chip, pressed && { opacity: 0.8 }]}
                          accessibilityRole="button"
                        >
                          {busy === `r${m.id}` ? <ActivityIndicator size="small" color={NAVY} /> : <Text style={styles.chipText}>{label(o)}</Text>}
                        </Pressable>
                      ))}
                    </View>
                  ) : null}
                  {m.reactOnMsg ? (
                    <View style={[styles.rx, m.mine ? { right: 10 } : { left: 10 }]}>
                      <Text style={{ fontSize: 13 }}>{m.reactOnMsg}</Text>
                    </View>
                  ) : null}
                </Pressable>
                {backShown && back ? (
                  <Pressable
                    onPress={() => send(back)}
                    disabled={busy !== null}
                    style={({ pressed }) => [styles.join, styles.back, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    {busy === `s${back.key}` ? (
                      <ActivityIndicator size="small" color={NAVY} />
                    ) : (
                      <Text style={styles.joinText}>{tx.askBack(`${back.emoji} ${label(back)}`)}</Text>
                    )}
                  </Pressable>
                ) : null}
                {bothNow && pickInfo ? <Text style={styles.together}>{tx.together(pickInfo.name)}</Text> : null}
                {iCanJoin && pickInfo ? (
                  <Pressable
                    onPress={() => {
                      p.onClose();
                      setTimeout(() => p.onPickActivity(d.pick!), 350);
                    }}
                    style={({ pressed }) => [styles.join, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.joinText}>{tx.youToo(pickInfo.name)}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </ScrollView>

        <View style={[styles.comp, { paddingBottom: 12 + p.bottomInset }]}>
          {err ? <Text style={styles.err}>{err}</Text> : null}
          {sugDef && !sugUsed ? (
            <View style={styles.sug}>
              <Text style={styles.sugKick}>{tx.sugKick}</Text>
              <Text style={styles.sugMsg}>{`${sugDef.emoji} ${label(sugDef)}`}</Text>
              <Pressable
                onPress={() => {
                  setSugUsed(true);
                  send(sugDef);
                }}
                disabled={busy !== null}
                style={({ pressed }) => [styles.sugBtn, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                <Text style={styles.sugBtnText}>{tx.sugSend}</Text>
              </Pressable>
            </View>
          ) : null}
          {nudge ? (
            <NotifNudge
              id={`chat:${f.id}`}
              source="chat"
              title={tr ? `🔔 ${name} cevap verince haber verelim mi?` : `🔔 Want us to tell you when ${name} replies?`}
              okText={tr ? `✓ Tamam, ${name} cevap verince haber vereceğiz.` : `✓ Done, we'll let you know when ${name} replies.`}
              lang={lang}
              style={{ marginBottom: 10 }}
            />
          ) : null}
          {!th ? null : th.closedByMe ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.notice}>{tx.closedByMe(name)}</Text>
              <Pressable onPress={() => toggleOpen(true)} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.btnText}>{tx.openMsgs}</Text>
              </Pressable>
            </View>
          ) : th.closedByThem ? (
            <View style={{ gap: 10 }}>
              <Text style={styles.notice}>{tx.closedByThem(name)}</Text>
              {!actId ? (
                <Pressable
                  onPress={() => {
                    p.onClose();
                    setTimeout(() => p.onAsk(f), 350);
                  }}
                  style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>{tx.askBtn}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <>
              <View style={styles.tabs}>
                {kinds.map((k) => (
                  <Pressable key={k} onPress={() => setTab(k)} hitSlop={6} accessibilityRole="button">
                    <Text style={[styles.tab, tab === k && styles.tabOn]}>{tx.tabs[k]}</Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.chips}>
                {left > 0 ? (
                  avail.filter((d) => d.kind === tab).length ? (
                    avail
                      .filter((d) => d.kind === tab)
                      .map((d) => (
                        <Pressable
                          key={d.key}
                          onPress={() => send(d)}
                          disabled={busy !== null}
                          style={({ pressed }) => [styles.sendChip, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          {busy === `s${d.key}` ? (
                            <ActivityIndicator size="small" color={NAVY} />
                          ) : (
                            <Text style={styles.chipText}>{`${d.emoji} ${label(d)}`}</Text>
                          )}
                        </Pressable>
                      ))
                  ) : (
                    <Text style={styles.noneNow}>{tx.noneNow}</Text>
                  )
                ) : null}
              </View>
              <Text style={styles.left}>{tx.left(left)}</Text>
            </>
          )}
        </View>

        {/* Mesaja uzun basınca */}
        {sheetFor ? (
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setSheetFor(null)} />
            <View style={[styles.sheet, { paddingBottom: 18 + p.bottomInset }]}>
              {!sheetFor.mine || sheetFor.reply ? (
                <View style={styles.emoRow}>
                  {FMSG_EMOJIS.map((e) => (
                    <Pressable key={e} onPress={() => react(sheetFor, e)} hitSlop={6} accessibilityRole="button">
                      <Text style={styles.emo}>{e}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {sheetFor.mine ? (
                <Pressable onPress={() => del(sheetFor)} style={styles.opt} accessibilityRole="button">
                  <Text style={[styles.optText, { color: DANGER }]}>{tx.del}</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setSheetFor(null)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{tx.cancel}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* ⋯ menüsü */}
        {menu ? (
          <View style={styles.overlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(false)} />
            <View style={[styles.sheet, { paddingBottom: 18 + p.bottomInset }]}>
              <Pressable onPress={() => toggleOpen(!!th?.closedByMe)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{th?.closedByMe ? tx.menuOpen(name) : tx.menuClose(name)}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenu(false);
                  p.onClose();
                  setTimeout(() => p.onRemove(f), 350);
                }}
                style={styles.opt}
                accessibilityRole="button"
              >
                <Text style={[styles.optText, { color: DANGER }]}>{tx.menuRemove}</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenu(false);
                  p.onClose();
                  setTimeout(() => p.onReport(f), 350);
                }}
                style={styles.opt}
                accessibilityRole="button"
              >
                <Text style={[styles.optText, { color: DANGER }]}>{tx.menuReport}</Text>
              </Pressable>
              <Pressable onPress={() => setMenu(false)} style={styles.opt} accessibilityRole="button">
                <Text style={styles.optText}>{tx.cancel}</Text>
              </Pressable>
              <Text style={styles.note}>{tx.note}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#ECEDF3',
  },
  name: { fontFamily: F.bold, fontSize: 16, color: INK },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#3BB273' },
  status: { fontFamily: F.medium, fontSize: 12.5, color: MUTED, flexShrink: 1 },
  statusMuted: { fontFamily: F.medium, fontSize: 12.5, color: MUTED },
  msgs: { padding: 12, gap: 10, paddingBottom: 18 },
  empty: { fontFamily: F.medium, fontSize: 14, color: MUTED, textAlign: 'center', marginTop: 40, paddingHorizontal: 30, lineHeight: 20 },
  day: { alignSelf: 'center', fontFamily: F.bold, fontSize: 11, letterSpacing: 0.6, color: '#8C96B8', marginVertical: 6 },
  bubble: { maxWidth: '82%', paddingVertical: 9, paddingHorizontal: 12, borderRadius: 16, marginBottom: 4 },
  me: { alignSelf: 'flex-end', backgroundColor: NAVY, borderBottomRightRadius: 5 },
  them: { alignSelf: 'flex-start', backgroundColor: '#ffffff', borderBottomLeftRadius: 5 },
  bText: { fontFamily: F.medium, fontSize: 14.5, color: INK, lineHeight: 20 },
  rep: { fontFamily: F.medium, fontSize: 12.5, color: '#4A4E5A', marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#ECEDF3' },
  repMe: { color: '#DDE3F2', borderTopColor: 'rgba(255,255,255,0.18)' },
  time: { fontFamily: F.medium, fontSize: 10.5, color: '#9AA0B4', marginTop: 3 },
  rx: {
    position: 'absolute',
    bottom: -11,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#ECEDF3',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  together: {
    alignSelf: 'center',
    backgroundColor: '#E8F6EE',
    color: GREEN,
    fontFamily: F.bold,
    fontSize: 12.5,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  join: { alignSelf: 'flex-end', backgroundColor: PEACH, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 14, marginTop: 4 },
  back: { alignSelf: 'flex-start' },
  sug: { borderWidth: 2, borderColor: PEACH, backgroundColor: '#FFF4EA', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 10 },
  sugKick: { fontFamily: F.bold, fontSize: 11, letterSpacing: 0.8, color: '#B5651D' },
  sugMsg: { fontFamily: F.bold, fontSize: 15, color: NAVY, marginTop: 4 },
  sugBtn: { backgroundColor: PEACH, borderRadius: 12, paddingVertical: 9, alignItems: 'center', marginTop: 8 },
  sugBtnText: { fontFamily: F.bold, fontSize: 14, color: NAVY },
  joinText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { backgroundColor: '#F1F2F7', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11, minHeight: 32, justifyContent: 'center' },
  chipText: { fontFamily: F.bold, fontSize: 13, color: NAVY },
  comp: { backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#ECEDF3', paddingHorizontal: 14, paddingTop: 10 },
  tabs: { flexDirection: 'row', gap: 16 },
  tab: { fontFamily: F.bold, fontSize: 13, color: '#8C96B8', paddingBottom: 3 },
  tabOn: { color: NAVY, borderBottomWidth: 2, borderBottomColor: PEACH },
  sendChip: {
    borderWidth: 1.5,
    borderColor: '#D9DCE8',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
    minHeight: 34,
    justifyContent: 'center',
  },
  noneNow: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  left: { fontFamily: F.medium, fontSize: 11.5, color: '#8C96B8', textAlign: 'center', marginTop: 8 },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#C2410C', marginBottom: 8 },
  notice: { fontFamily: F.medium, fontSize: 13.5, color: INK, lineHeight: 19 },
  btn: { backgroundColor: NAVY, borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: '#ffffff' },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(15,20,43,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 14 },
  emoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#ECEDF3' },
  emo: { fontSize: 28 },
  opt: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#F1F2F7' },
  optText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  note: { fontFamily: F.medium, fontSize: 11.5, color: '#8C96B8', textAlign: 'center', marginTop: 10 },
});
