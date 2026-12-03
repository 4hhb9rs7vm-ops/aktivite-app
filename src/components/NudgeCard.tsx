// 1.6.5c: Arkadaşlar sekmesinin üstünde "Arkadaşlarına sor: Ne yapıyorsun?" kartı.
// An seçmeyen soramaz · tek seferde 3 kişi · günde 2 kez · bugün 2 kez sorulmuş kişiye gitmez (uyarı gösterilir).
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import type { Lang } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { getNudgeState, sendNudge, type NudgeSkip, type NudgeState } from '@/lib/nudge';
import { NotifNudge } from '@/components/NotifNudge';

const F = { medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };
const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const MUTED = '#7A7F94';
const GREEN = '#1E8E5A';

function names(list: string[], tr: boolean): string {
  if (list.length <= 1) return list[0] ?? '';
  return list.slice(0, -1).join(', ') + (tr ? ' ve ' : ' and ') + list[list.length - 1];
}

export function NudgeCard({
  lang,
  tick,
  activityName,
  onGoNow,
}: {
  lang: Lang;
  tick?: unknown; // değişince yeniden yükle (sekme yenilendi)
  activityName: (id: string) => string | null;
  onGoNow?: () => void;
}) {
  const tr = (lang as string) === 'tr';
  const [st, setSt] = useState<NudgeState | null>(null);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; warn?: string } | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    const s = await getNudgeState();
    if (alive.current && s) setSt(s);
  }, []);

  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load, tick]);

  if (!st) return null;
  const left = Math.max(0, st.maxBatches - st.used);
  const eligible = st.candidates.filter((c) => !c.blocked);
  const blocked = st.candidates.filter((c) => c.blocked);
  const answered = st.asked.filter((a) => a.answered);

  // Kimse yok ve bugün hiç sorulmadı: kart gösterme
  if (!st.candidates.length && !st.asked.length) return null;

  function openSheet() {
    if (!st) return;
    Haptics.selectionAsync().catch(() => {});
    setSel(eligible.slice(0, st.perBatch).map((c) => c.id));
    setResult(null);
    setOpen(true);
    track('nudge_open', { eligible: eligible.length, blocked: blocked.length, used: st.used });
  }

  function toggle(id: string) {
    if (!st) return;
    Haptics.selectionAsync().catch(() => {});
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= st.perBatch ? s : [...s, id]));
  }

  async function send() {
    if (!sel.length || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setBusy(true);
    const r = await sendNudge(sel);
    setBusy(false);
    if (!alive.current) return;
    track('nudge_send', { n: sel.length, ok: r.ok, sent: r.ok ? r.sent : 0 });
    if (r.ok) {
      const lim = r.skipped.filter((s: NudgeSkip) => s.reason === 'limit' && s.name).map((s) => s.name as string);
      setResult({
        text: tr ? `✅ ${r.sent} arkadaşına soruldu. Cevap verince sana haber vereceğiz.` : `✅ Asked ${r.sent} friends. We'll let you know when they answer.`,
        warn: lim.length
          ? tr
            ? `${names(lim, tr)} bugün zaten 2 kez soruldu, onlara bildirim gitmedi.`
            : `${names(lim, tr)} were already asked twice today, no notification sent.`
          : undefined,
      });
      load();
      return;
    }
    setResult({
      text:
        r.error === 'no_moment'
          ? tr
            ? 'Soru sormak için önce bir an seçmelisin.'
            : 'Pick a moment first to ask.'
          : r.error === 'used'
            ? tr
              ? 'Bugünkü 2 soru hakkını kullandın.'
              : "You've used today's 2 asks."
            : tr
              ? 'Bağlantı yok, biraz sonra tekrar dene.'
              : 'No connection, try again later.',
    });
  }

  // ---- Kart durumları ----
  let body: ReactElement;
  if (!st.activity) {
    body = (
      <View style={[styles.card, styles.cardOff]}>
        <Text style={[styles.title, { color: NAVY }]}>{tr ? '📣 Toplu sor: Ne yapıyorsun?' : '📣 Group ask: what are you up to?'}</Text>
        <Text style={[styles.sub, { color: '#5D6478' }]}>
          {tr
            ? `Bugün an seçmemiş ${st.candidates.length} arkadaşından 3'üne tek seferde sor, hepsine bildirim gitsin. Sormak için önce senin bir anın olmalı.`
            : `Ask 3 of the ${st.candidates.length} friends who haven't picked a moment today, all at once. Pick your own moment first.`}
        </Text>
        {onGoNow ? (
          <Pressable onPress={onGoNow} style={({ pressed }) => [styles.btn, styles.btnOff, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={[styles.btnText, { color: NAVY }]}>{tr ? '⚡ Önce anını seç' : '⚡ Pick your moment first'}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  } else if (left === 0 || !eligible.length) {
    body = (
      <View style={[styles.card, styles.cardDone]}>
        <Text style={[styles.title, { color: GREEN }]}>
          {st.asked.length
            ? tr
              ? `✓ Bugün sordun · ${answered.length}/${st.asked.length} cevap verdi`
              : `✓ Asked today · ${answered.length}/${st.asked.length} answered`
            : tr
              ? '👀 Sorulacak kimse kalmadı'
              : '👀 No one left to ask'}
        </Text>
        {answered.length ? (
          <Text style={[styles.sub, { color: '#3B4256' }]}>
            {answered.map((a) => `${a.name}: ${a.activity ? activityName(a.activity) ?? '✓' : tr ? 'anını seçti' : 'picked a moment'}`).join(' · ')}
          </Text>
        ) : null}
        <Text style={[styles.sub, { color: '#3B4256' }]}>
          {left === 0
            ? tr
              ? 'Yarın tekrar sorabilirsin.'
              : 'You can ask again tomorrow.'
            : tr
              ? 'Arkadaşlarının hepsi bugün an seçti ya da soruldu.'
              : 'All your friends have picked a moment or been asked today.'}
        </Text>
      </View>
    );
  } else {
    body = (
      <View style={styles.card}>
        <Text style={styles.title}>{tr ? '📣 Toplu sor: Ne yapıyorsun?' : '📣 Group ask: what are you up to?'}</Text>
        <Text style={styles.sub}>
          {tr
            ? `Bugün an seçmemiş ${eligible.length} arkadaşından ${st.perBatch}'üne tek dokunuşla sor, hepsine aynı anda bildirim gitsin. Günde ${st.maxBatches} hak (kalan: ${left}).`
            : `${eligible.length} friends haven't picked a moment today. Ask up to ${st.perBatch} at once, ${st.maxBatches} times a day (left: ${left}).`}
        </Text>
        {st.asked.length ? (
          <Text style={[styles.sub, { color: PEACH }]}>
            {tr ? `Bugün sordukların: ${answered.length}/${st.asked.length} cevap verdi` : `Asked today: ${answered.length}/${st.asked.length} answered`}
          </Text>
        ) : null}
        <Pressable onPress={openSheet} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <Text style={styles.btnText}>
            {tr ? `📣 ${Math.min(st.perBatch, eligible.length)} kişiye toplu sor` : `📣 Ask ${Math.min(st.perBatch, eligible.length)} friends at once`}
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      {body}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.dim} onPress={() => !busy && setOpen(false)} />
        <View style={styles.sheet}>
          {result ? (
            <>
              <Text style={styles.sheetTitle}>{result.text}</Text>
              {result.warn ? <Text style={styles.warn}>⚠️ {result.warn}</Text> : null}
              {/* 1.6.5g: cevapları kaçırmasın */}
              <NotifNudge
                id={`nudge-sent:${st.used}`}
                source="ask"
                lang={lang}
                title={tr ? 'Arkadaşların cevap verince haber verelim mi?' : 'Should we let you know when your friends answer?'}
                preview={tr ? '💬 Didem cevap verdi: 📚 ders çalışıyor. Bir mesaj gönder 👋' : '💬 Didem answered: studying. Send a message 👋'}
                okText={tr ? '🔔 Tamam, haber vereceğiz' : "🔔 OK, we'll let you know"}
                style={{ marginTop: 12 }}
              />
              <Pressable onPress={() => setOpen(false)} style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]} accessibilityRole="button">
                <Text style={styles.ctaText}>{tr ? 'Tamam' : 'OK'}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.sheetTitle}>
                {tr ? `Toplu sor: kime gitsin? (en fazla ${st.perBatch})` : `Group ask: who gets it? (up to ${st.perBatch})`}
              </Text>
              <Text style={styles.sheetSub}>
                {tr
                  ? `Bildirim olarak gider. ${left === 1 ? 'Bu bugünkü son hakkın.' : `Bugün ${left} hakkın var.`}`
                  : `Sent as a notification. ${left === 1 ? 'This is your last ask today.' : `${left} asks left today.`}`}
              </Text>
              {st.preview ? <Text style={styles.preview}>{st.preview}</Text> : null}
              <View style={styles.chips}>
                {eligible.map((c) => {
                  const on = sel.includes(c.id);
                  const full = !on && sel.length >= st.perBatch;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => toggle(c.id)}
                      disabled={full}
                      style={[styles.chip, on && styles.chipOn, full && { opacity: 0.4 }]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on, disabled: full }}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>
                        {on ? '✓ ' : ''}
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {blocked.length ? (
                <Text style={styles.warn}>
                  ⚠️{' '}
                  {tr
                    ? `${names(blocked.map((b) => b.name), tr)} bugün zaten 2 kez soruldu; onlara bildirim gitmeyecek.`
                    : `${names(blocked.map((b) => b.name), tr)} were already asked twice today; they won't be notified.`}
                </Text>
              ) : null}
              <Pressable
                onPress={send}
                disabled={!sel.length || busy}
                style={({ pressed }) => [styles.cta, (!sel.length || busy) && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
              >
                {busy ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.ctaText}>{tr ? `📣 ${sel.length} kişiye gönder` : `📣 Send to ${sel.length}`}</Text>
                )}
              </Pressable>
              <Pressable onPress={() => setOpen(false)} disabled={busy} style={styles.cancel} accessibilityRole="button">
                <Text style={styles.cancelText}>{tr ? 'Vazgeç' : 'Cancel'}</Text>
              </Pressable>
            </>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: NAVY, borderRadius: 20, padding: 14, marginTop: 14 },
  cardOff: { backgroundColor: '#ffffff', borderWidth: 1.5, borderColor: '#C9CEDD', borderStyle: 'dashed' },
  cardDone: { backgroundColor: '#E8F6EE' },
  title: { fontFamily: F.bold, fontSize: 16, color: '#ffffff' },
  sub: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 18, color: 'rgba(255,255,255,0.8)', marginTop: 4 },
  btn: { backgroundColor: PEACH, borderRadius: 14, paddingVertical: 11, alignItems: 'center', marginTop: 11 },
  btnOff: { backgroundColor: '#EEF0F6' },
  btnText: { fontFamily: F.bold, fontSize: 14.5, color: NAVY },
  dim: { flex: 1, backgroundColor: 'rgba(15,42,82,0.35)' },
  sheet: { backgroundColor: '#ffffff', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 34 },
  sheetTitle: { fontFamily: F.bold, fontSize: 18, lineHeight: 24, color: NAVY },
  sheetSub: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: '#5D6478', marginTop: 5 },
  preview: { fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: NAVY, backgroundColor: '#F2F3FA', borderRadius: 16, padding: 12, marginTop: 12, overflow: 'hidden' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 12 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#F1F2F7', borderWidth: 1.5, borderColor: '#F1F2F7' },
  chipOn: { backgroundColor: '#EEF0FF', borderColor: '#4F46E5' },
  chipText: { fontFamily: F.bold, fontSize: 13.5, color: '#5D6478' },
  chipTextOn: { color: '#4F46E5' },
  warn: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 18, color: '#B5651D', backgroundColor: '#FFF4EA', borderRadius: 12, padding: 10, marginTop: 12, overflow: 'hidden' },
  cta: { backgroundColor: NAVY, borderRadius: 16, paddingVertical: 13, alignItems: 'center', marginTop: 14, minHeight: 48, justifyContent: 'center' },
  ctaText: { fontFamily: F.bold, fontSize: 15, color: '#ffffff' },
  cancel: { alignItems: 'center', paddingVertical: 10, marginTop: 2 },
  cancelText: { fontFamily: F.bold, fontSize: 13.5, color: MUTED },
});
