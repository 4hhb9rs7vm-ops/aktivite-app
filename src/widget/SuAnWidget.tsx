// 1.6.1: Android ana ekran widget'ları (react-native-android-widget).
// İki boyut: SuAnKucuk (2×2) şu anki an + arkadaş sayısı; SuAnGenis (4×2) an + son 4 ana tek dokunuş.
// Widget'lar uygulama kapalıyken de çizilebilsin diye yalnızca telefonda saklanan özetten (lib/widget.ts) beslenir.
import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

export type WidgetSnap = {
  lang: 'tr' | 'en';
  cur: { id: string; emoji: string; name: string; endAt: number } | null;
  recent: { id: string; emoji: string; label: string }[];
  friendsNow: number | null;
  at: number;
};

const NAVY = '#0F2A52';
const PEACH = '#F4B88A';
const PEACH_BG = '#FFE3CF';
const MUTED = '#6B7280';
const CHIP = '#F3F5F9';
const FRIENDS_FRESH_MS = 45 * 60 * 1000;

function hhmm(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function activeCur(snap: WidgetSnap | null, now: number) {
  return snap?.cur && snap.cur.endAt > now ? snap.cur : null;
}

function friendsLine(snap: WidgetSnap | null, now: number): string | null {
  if (!snap || snap.friendsNow === null || now - snap.at > FRIENDS_FRESH_MS || snap.friendsNow <= 0) return null;
  return snap.lang === 'en' ? `${snap.friendsNow} friend${snap.friendsNow === 1 ? '' : 's'} active now` : `${snap.friendsNow} arkadaşın şu an`;
}

function untilText(snap: WidgetSnap, endAt: number): string {
  return snap.lang === 'en' ? `until ${hhmm(endAt)}` : `${hhmm(endAt)}'e kadar`;
}

function Brand() {
  return <TextWidget text="ŞU AN" style={{ fontSize: 10, fontWeight: 'bold', color: '#9AA3B2', }} />;
}

export function SmallWidget({ snap, now }: { snap: WidgetSnap | null; now: number }) {
  const en = snap?.lang === 'en';
  const cur = activeCur(snap, now);
  const fr = friendsLine(snap, now);
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#FFFFFF',
        borderRadius: 22,
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <Brand />
      {cur ? (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text={cur.emoji} style={{ fontSize: 30 }} />
          <TextWidget text={cur.name} maxLines={2} truncate="END" style={{ fontSize: 15, fontWeight: 'bold', color: NAVY, marginTop: 2 }} />
          <TextWidget text={untilText(snap!, cur.endAt)} style={{ fontSize: 12, color: MUTED, marginTop: 1 }} />
        </FlexWidget>
      ) : (
        <FlexWidget style={{ flexDirection: 'column' }}>
          <TextWidget text="👀" style={{ fontSize: 30 }} />
          <TextWidget
            text={en ? 'What are you up to?' : 'Şu an ne yapıyorsun?'}
            maxLines={2}
            style={{ fontSize: 14, fontWeight: 'bold', color: NAVY, marginTop: 2 }}
          />
          <FlexWidget style={{ backgroundColor: NAVY, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 4, marginTop: 5 }}>
            <TextWidget text={en ? 'Pick a moment' : 'An seç'} style={{ fontSize: 11, fontWeight: 'bold', color: '#FFFFFF' }} />
          </FlexWidget>
        </FlexWidget>
      )}
      <TextWidget text={fr ?? ' '} maxLines={1} style={{ fontSize: 11, color: MUTED }} />
    </FlexWidget>
  );
}

export function WideWidget({ snap, now }: { snap: WidgetSnap | null; now: number }) {
  const en = snap?.lang === 'en';
  const cur = activeCur(snap, now);
  const fr = friendsLine(snap, now);
  const chips = (snap?.recent ?? []).slice(0, 4);
  const sub = cur ? [untilText(snap!, cur.endAt), fr].filter(Boolean).join(' · ') : fr ?? (en ? 'Tap a moment below' : 'Aşağıdan bir ana dokun');
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#FFFFFF',
        borderRadius: 22,
        padding: 12,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <FlexWidget clickAction="OPEN_APP" style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <TextWidget text={cur ? cur.emoji : '👀'} style={{ fontSize: 26 }} />
          <FlexWidget style={{ flexDirection: 'column', marginLeft: 10, flex: 1 }}>
            <TextWidget
              text={cur ? cur.name : en ? 'What are you up to?' : 'Şu an ne yapıyorsun?'}
              maxLines={1}
              truncate="END"
              style={{ fontSize: 15, fontWeight: 'bold', color: NAVY }}
            />
            <TextWidget text={sub} maxLines={1} truncate="END" style={{ fontSize: 12, color: MUTED, marginTop: 1 }} />
          </FlexWidget>
        </FlexWidget>
        <Brand />
      </FlexWidget>
      {chips.length ? (
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', flexGap: 7, marginTop: 8 }}>
          {chips.map((c) => {
            const on = !!cur && cur.id === c.id;
            return (
              <FlexWidget
                key={c.id}
                clickAction="OPEN_URI"
                clickActionData={{ uri: `aktiviteapp://an/${c.id}` }}
                style={{
                  flex: 1,
                  height: 'match_parent',
                  backgroundColor: on ? PEACH_BG : CHIP,
                  borderRadius: 12,
                  borderWidth: on ? 2 : 0,
                  borderColor: PEACH,
                  paddingVertical: 6,
                  paddingHorizontal: 2,
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <TextWidget text={c.emoji} style={{ fontSize: 18 }} />
                <TextWidget
                  text={c.label}
                  maxLines={2}
                  truncate="END"
                  style={{ fontSize: 10, fontWeight: 'bold', color: NAVY, textAlign: 'center', marginTop: 2 }}
                />
              </FlexWidget>
            );
          })}
        </FlexWidget>
      ) : (
        <FlexWidget clickAction="OPEN_APP" style={{ width: 'match_parent', backgroundColor: CHIP, borderRadius: 12, padding: 10, marginTop: 8 }}>
          <TextWidget
            text={en ? 'Your recent moments will appear here' : 'Son seçtiğin anlar burada görünecek'}
            style={{ fontSize: 12, color: MUTED, textAlign: 'center' }}
          />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

// 1.6.3b: çizimde hata olursa gösterilen en sade hâl (dokununca uygulama açılır)
export function FallbackWidget() {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: '#FFFFFF', borderRadius: 22, padding: 12, justifyContent: 'center', alignItems: 'center' }}
    >
      <TextWidget text="Şu An" style={{ fontSize: 16, fontWeight: 'bold', color: '#0F2A52' }} />
      <TextWidget text="Açmak için dokun" style={{ fontSize: 12, color: '#6B7280', marginTop: 2 }} />
    </FlexWidget>
  );
}
