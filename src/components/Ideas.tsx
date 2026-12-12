// 1.6.9u: Öneri modalı + Ben sekmesi kartı + ekip masası (Mesajlar > Destek talepleri, sadece ekip hesabı).
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { loadLang, type Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { openChatFromNotification } from '@/lib/friendMsgs';
import {
  getMyIdeas,
  getTeamDesk,
  IDEA_TOPICS,
  onIdeasChanged,
  onIdeaSheetRequest,
  openIdeaSheet,
  setIdeaStatus,
  setRequestDone,
  submitIdea,
  topicInfo,
  type Desk,
  type IdeaStatus,
  type IdeaTopic,
  type MyIdeas,
} from '@/lib/ideas';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

// ---------------------------------------------------------------- Ben sekmesi kartı
export function IdeaCard({ lang, style }: { lang: Lang; style?: StyleProp<ViewStyle> }) {
  const tr = (lang as string) !== 'en';
  const [mine, setMine] = useState<MyIdeas | null>(null);
  useEffect(() => {
    const load = () => getMyIdeas().then(setMine);
    load();
    return onIdeasChanged(load);
  }, []);
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        openIdeaSheet('me');
      }}
      style={({ pressed }) => [s.card, style, pressed && { opacity: 0.9 }]}
      accessibilityRole="button"
    >
      <Text style={{ fontSize: 30 }}>💡</Text>
      <View style={{ flex: 1 }}>
        <Text style={s.cTitle}>{tr ? "Şu An'ı birlikte geliştirelim" : "Let's build Şu An together"}</Text>
        <Text style={s.cSub}>{tr ? 'Aklına gelen yeni bir an, soru ya da fikir var mı? Her öneriyi okuyoruz.' : 'Got an idea for a new moment, question or feature? We read every one.'}</Text>
        {mine && mine.total > 0 ? (
          <Text style={s.cPill}>
            {tr
              ? `${mine.total} önerin var${mine.added ? ` · ${mine.added}'${mine.added === 1 ? 'i' : 'si'} eklendi 🎉` : ''}`
              : `${mine.total} idea${mine.total > 1 ? 's' : ''}${mine.added ? ` · ${mine.added} added 🎉` : ''}`}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- Öneri modalı (_layout'ta bir kez)
export function IdeaSheetHost() {
  const [lang, setLang] = useState<Lang>('tr');
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<IdeaTopic | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ topic: IdeaTopic; body: string } | null>(null);
  const tr = (lang as string) !== 'en';

  useEffect(
    () =>
      onIdeaSheetRequest((from) => {
        loadLang()
          .then((l) => setLang((l ?? 'tr') as Lang))
          .catch(() => {});
        setTopic(null);
        setBody('');
        setErr(null);
        setDone(null);
        setOpen(true);
        track('idea', { act: 'open', from });
      }),
    []
  );

  async function send() {
    if (!topic || busy) return;
    const b = body.trim();
    if (b.length < 10) {
      setErr(tr ? 'Biraz daha anlatır mısın? (en az 10 karakter)' : 'Tell us a bit more (at least 10 characters)');
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    setBusy(true);
    const r = await submitIdea(topic, b);
    setBusy(false);
    track('idea', { act: 'send', topic, ok: r === 'ok', len: b.length });
    if (r === 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDone({ topic, body: b });
    } else if (r === 'limit') setErr(tr ? 'Bugünlük 3 öneri hakkını kullandın, yarın yine bekleriz 💛' : "You've shared 3 ideas today, come back tomorrow 💛");
    else setErr(tr ? 'Gönderilemedi, tekrar dener misin?' : "Couldn't send, please try again.");
  }

  const close = () => setOpen(false);
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={s.backdrop} onPress={close}>
          <Pressable style={s.sheet} onPress={() => {}}>
            <View style={s.grab} />
            {done ? (
              <View style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 50 }}>💛</Text>
                <Text style={s.tTitle}>{tr ? 'Teşekkürler!' : 'Thank you!'}</Text>
                <Text style={s.tSub}>{tr ? 'Önerini aldık. Her öneriyi tek tek okuyoruz. Eklersek sana ilk biz haber vereceğiz.' : "We got it. We read every idea, and if we add yours you'll be the first to know."}</Text>
                <View style={s.mine}>
                  <Text style={s.mineT}>{`${topicInfo(done.topic).emoji} ${tr ? topicInfo(done.topic).tr : topicInfo(done.topic).en}`}</Text>
                  <Text style={s.mineB} numberOfLines={2}>
                    {done.body}
                  </Text>
                </View>
                <Pressable onPress={close} style={({ pressed }) => [s.btn, { alignSelf: 'stretch' }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                  <Text style={s.btnText}>{tr ? 'Tamam' : 'OK'}</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={s.headRow}>
                  <Text style={s.sTitle}>{tr ? '💡 Fikrin ne?' : "💡 What's your idea?"}</Text>
                  <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr ? 'Kapat' : 'Close'}>
                    <Ionicons name="close" size={22} color="#6B7280" />
                  </Pressable>
                </View>
                <Text style={s.sSub}>{tr ? "Şu An'ı daha iyi yapmak için aklına gelen her şeyi yazabilirsin." : 'Tell us anything that would make Şu An better.'}</Text>
                <View style={s.chips}>
                  {IDEA_TOPICS.map((t) => (
                    <Pressable key={t.id} onPress={() => setTopic(t.id)} style={[s.chip, topic === t.id && s.chipOn]} accessibilityRole="button">
                      <Text style={[s.chipText, topic === t.id && { color: '#ffffff' }]}>{`${t.emoji} ${tr ? t.tr : t.en}`}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={body}
                  onChangeText={(v) => {
                    setBody(v.slice(0, 500));
                    setErr(null);
                  }}
                  placeholder={tr ? 'Örneğin: "Hobilere resim çizmek de eklense…"' : 'e.g. "Add drawing to hobbies…"'}
                  placeholderTextColor="#B45309"
                  multiline
                  style={s.input}
                  textAlignVertical="top"
                />
                <Text style={s.count}>{body.length} / 500</Text>
                {err ? <Text style={s.err}>{err}</Text> : null}
                <Pressable onPress={send} disabled={!topic || busy} style={({ pressed }) => [s.btn, !topic && { opacity: 0.5 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                  {busy ? <ActivityIndicator color="#ffffff" /> : <Text style={s.btnText}>{topic ? (tr ? 'Gönder' : 'Send') : tr ? 'Önce konu seç' : 'Pick a topic first'}</Text>}
                </Pressable>
                <Text style={s.priv}>{tr ? 'Önerini sadece Şu An Ekibi görür.' : 'Only the Şu An team sees your idea.'}</Text>
              </>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------- Ekip masası (sadece ekip hesabı)
const REQ_TOPIC: Record<string, string> = { öneri: '💡 Öneri', notif: '🔔 Bildirim', bug: '🐞 Hata', acct: '👤 Profil', report: '🚩 Şikâyet', other: '💬 Başka' };
const STATUS: { id: IdeaStatus; tr: string }[] = [
  { id: 'added', tr: '✅ Eklendi' },
  { id: 'thinking', tr: '🤔 Düşünüyoruz' },
  { id: 'no', tr: '⏸ Şimdilik değil' },
  // 1.7.0s: kısa teşekkür bildirimiyle kapat
  { id: 'thanks', tr: '🙏 Teşekkür et' },
  { id: 'exists', tr: '👍 Zaten var' },
];

function ago(at: string): string {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60000));
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} sa önce`;
  return `${Math.round(h / 24)} gün önce`;
}

export function TeamDesk({ onCount }: { onCount?: (n: number) => void }) {
  const [d, setD] = useState<Desk | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    getTeamDesk().then((v) => {
      setD(v);
      if (v) onCount?.(v.open);
    });
  }, [onCount]);
  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [load]);
  if (!d) return <ActivityIndicator color="#0F2A52" style={{ marginTop: 30 }} />;

  const openReq = d.requests.filter((r) => !r.done);
  const doneReq = d.requests.filter((r) => r.done);
  const newIdeas = d.ideas.filter((i) => i.status === 'new');
  const oldIdeas = d.ideas.filter((i) => i.status !== 'new');

  async function markReq(id: number, done: boolean) {
    setBusy(`r${id}`);
    await setRequestDone(id, done);
    setBusy(null);
    track('desk', { act: done ? 'req_done' : 'req_reopen' });
    load();
  }
  async function markIdea(id: number, st: IdeaStatus) {
    setBusy(`i${id}`);
    await setIdeaStatus(id, st);
    setBusy(null);
    track('desk', { act: 'idea_status', st });
    load();
  }

  return (
    <View style={{ marginTop: 6 }}>
      <Text style={s.kick}>{`DESTEK TALEPLERİ · ${openReq.length} AÇIK`}</Text>
      {openReq.length === 0 ? <Text style={s.empty}>Açık talep yok 🎉</Text> : null}
      {openReq.map((r) => (
        <View key={r.id} style={s.row}>
          <Pressable onPress={() => openChatFromNotification(r.user, null)} style={{ flex: 1 }} accessibilityRole="button">
            <Text style={s.rName} numberOfLines={1}>
              {r.name}
            </Text>
            <Text style={s.rSub}>{`${REQ_TOPIC[r.topic] ?? r.topic} · ${ago(r.at)}`}</Text>
          </Pressable>
          <Pressable onPress={() => markReq(r.id, true)} disabled={busy === `r${r.id}`} style={({ pressed }) => [s.doneBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            {busy === `r${r.id}` ? <ActivityIndicator size="small" color="#065F46" /> : <Text style={s.doneText}>✓ İlgilenildi</Text>}
          </Pressable>
        </View>
      ))}

      <Text style={[s.kick, { marginTop: 18 }]}>{`ÖNERİLER · ${newIdeas.length} YENİ`}</Text>
      {newIdeas.length === 0 ? <Text style={s.empty}>Yeni öneri yok</Text> : null}
      {newIdeas.map((i) => (
        <View key={i.id} style={s.ideaBox}>
          <Pressable onPress={() => openChatFromNotification(i.user, null)} accessibilityRole="button">
            <Text style={s.rName}>{`${i.name} · ${topicInfo(i.topic).emoji} ${topicInfo(i.topic).tr}`}</Text>
            <Text style={s.ideaBody}>{i.body}</Text>
            <Text style={s.rSub}>{ago(i.at)}</Text>
          </Pressable>
          <View style={s.stRow}>
            {busy === `i${i.id}` ? (
              <ActivityIndicator size="small" color="#0F2A52" />
            ) : (
              STATUS.map((st) => (
                <Pressable key={st.id} onPress={() => markIdea(i.id, st.id)} style={({ pressed }) => [s.stBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
                  <Text style={s.stText}>{st.tr}</Text>
                </Pressable>
              ))
            )}
          </View>
        </View>
      ))}

      <Pressable onPress={() => setShowDone((v) => !v)} style={s.toggle} accessibilityRole="button">
        <Text style={s.toggleText}>{showDone ? 'Kapananları gizle ▴' : `Kapananlar (${doneReq.length + oldIdeas.length}) ▾`}</Text>
      </Pressable>
      {showDone ? (
        <>
          {doneReq.map((r) => (
            <View key={`d${r.id}`} style={[s.row, { opacity: 0.7 }]}>
              <Pressable onPress={() => openChatFromNotification(r.user, null)} style={{ flex: 1 }}>
                <Text style={s.rName}>{r.name}</Text>
                <Text style={s.rSub}>{`${REQ_TOPIC[r.topic] ?? r.topic} · ${ago(r.at)}`}</Text>
              </Pressable>
              <Pressable onPress={() => markReq(r.id, false)} style={s.reopen}>
                <Text style={s.reopenText}>Geri aç</Text>
              </Pressable>
            </View>
          ))}
          {oldIdeas.map((i) => (
            <View key={`o${i.id}`} style={[s.ideaBox, { opacity: 0.75 }]}>
              <Text style={s.rName}>{`${i.name} · ${STATUS.find((x) => x.id === i.status)?.tr ?? ''}`}</Text>
              <Text style={s.ideaBody} numberOfLines={3}>
                {i.body}
              </Text>
            </View>
          ))}
        </>
      ) : null}
      <Text style={s.foot}>"Eklendi" işaretlenince "Önerin eklendi 🎉" bildirimi gider. "Teşekkür et" ve "Zaten var" bildirimsiz, sohbete kısa bir teşekkür mesajı bırakır. "Düşünüyoruz" ve "Şimdilik değil" sessizdir.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingVertical: 15, paddingHorizontal: 16, backgroundColor: '#FEF3C7', borderWidth: 1.5, borderColor: '#FCD34D' },
  cTitle: { fontFamily: F.bold, fontSize: 16, color: '#78350F' },
  cSub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17, color: '#92400E', marginTop: 3 },
  cPill: { alignSelf: 'flex-start', backgroundColor: '#ffffff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8, overflow: 'hidden', fontFamily: F.bold, fontSize: 12, color: '#92400E' },

  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30 },
  grab: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#E5E7EB', alignSelf: 'center', marginBottom: 12 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sTitle: { fontFamily: F.bold, fontSize: 19, color: '#111827' },
  sSub: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#6B7280', marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 14 },
  chip: { borderRadius: 999, borderWidth: 1.5, borderColor: '#E5E7EB', paddingVertical: 8, paddingHorizontal: 12 },
  chipOn: { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
  chipText: { fontFamily: F.bold, fontSize: 13, color: '#374151' },
  input: { marginTop: 12, borderWidth: 1.5, borderColor: '#FCD34D', borderRadius: 16, padding: 12, minHeight: 120, maxHeight: 200, fontFamily: F.medium, fontSize: 14.5, lineHeight: 20, color: '#111827', backgroundColor: '#FFFBEB' },
  count: { fontFamily: F.medium, fontSize: 11.5, color: '#9CA3AF', textAlign: 'right', marginTop: 4 },
  err: { fontFamily: F.bold, fontSize: 12.5, color: '#B91C1C', marginTop: 4 },
  btn: { backgroundColor: '#F59E0B', borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginTop: 10 },
  btnText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  priv: { fontFamily: F.medium, fontSize: 11.5, color: '#9CA3AF', textAlign: 'center', marginTop: 8 },
  tTitle: { fontFamily: F.bold, fontSize: 20, color: '#111827', marginTop: 6 },
  tSub: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: '#4B5563', marginTop: 6, textAlign: 'center' },
  mine: { alignSelf: 'stretch', backgroundColor: '#FFFBEB', borderRadius: 14, padding: 12, marginTop: 14 },
  mineT: { fontFamily: F.bold, fontSize: 13, color: '#78350F' },
  mineB: { fontFamily: F.medium, fontSize: 12.5, color: '#92400E', marginTop: 3 },

  kick: { fontFamily: F.bold, fontSize: 12, letterSpacing: 0.8, color: '#6B7280', marginBottom: 8 },
  empty: { fontFamily: F.medium, fontSize: 13, color: '#9CA3AF', marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#ffffff', borderRadius: 16, padding: 12, marginBottom: 8 },
  rName: { fontFamily: F.bold, fontSize: 14.5, color: '#111827' },
  rSub: { fontFamily: F.medium, fontSize: 12, color: '#6B7280', marginTop: 2 },
  doneBtn: { backgroundColor: '#D1FAE5', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10 },
  doneText: { fontFamily: F.bold, fontSize: 12.5, color: '#065F46' },
  ideaBox: { backgroundColor: '#ffffff', borderRadius: 16, padding: 12, marginBottom: 8 },
  ideaBody: { fontFamily: F.medium, fontSize: 13.5, lineHeight: 19, color: '#374151', marginTop: 4 },
  stRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  stBtn: { borderRadius: 999, borderWidth: 1.5, borderColor: '#E5E7EB', paddingVertical: 6, paddingHorizontal: 10 },
  stText: { fontFamily: F.bold, fontSize: 12, color: '#374151' },
  toggle: { alignSelf: 'center', paddingVertical: 10 },
  toggleText: { fontFamily: F.bold, fontSize: 13, color: '#4338CA' },
  reopen: { paddingVertical: 6, paddingHorizontal: 10 },
  reopenText: { fontFamily: F.bold, fontSize: 12, color: '#6B7280' },
  foot: { fontFamily: F.medium, fontSize: 11.5, color: '#9CA3AF', textAlign: 'center', marginTop: 8 },
});
