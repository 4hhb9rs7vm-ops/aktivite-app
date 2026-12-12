// 1.6.1: Android widget'ı için telefonda saklanan özet. An seçilince, uygulama açılınca ve arka plana
// geçerken yazılır; ardından ana ekrandaki widget'lar yeniden çizilir.
// Gizlilik: ruh hâli ve hassas anlar ana ekranda adıyla görünmez ("Anını seçtin"), kısayollara da girmez.
// Arkadaşlardan yalnızca "şu an kaç kişi" sayısı tutulur; ad tutulmaz.
// iPhone'da ve widget modülü olmayan eski Android sürümlerinde hiçbir şey yapmaz.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { nativeAtLeast } from '@/lib/captcha';
import { getCatalog, isSensitiveActivity } from '@/lib/catalog';
import { getFriends } from '@/lib/friends';
import type { WidgetSnap } from '@/widget/SuAnWidget';

const SNAP_KEY = 'suan.widget.v1';
const LOCK_KEY = 'current_moment_v1';
const HISTORY_KEY = 'moment_history_v1';

function info(id: string, lang: 'tr' | 'en') {
  const a = getCatalog()?.activities.find((x) => x.id === id);
  if (!a) return null;
  const lockMin = a.lockMin && a.lockMin >= 5 && a.lockMin <= 120 ? a.lockMin : 30;
  const hidden = a.mood || a.sensitive || isSensitiveActivity(id);
  return { emoji: a.emoji || '✨', name: lang === 'en' ? a.en : a.tr, lockMin, hidden };
}

function shortLabel(name: string): string {
  // "Ders çalışıyorum" → "Ders çalışıyorum" (iki satıra sığar); çok uzunsa kısalt
  return name.length > 18 ? name.slice(0, 17) + '…' : name;
}

let syncing = false;
const trackedNames = new Set<string>();
let reportedState = '';
export async function syncWidget(lang: 'tr' | 'en', opts: { friends?: boolean } = {}): Promise<void> {
  // Widget modülü 1.6.3 mağaza sürümüyle geldi; eski sürümlere OTA ile bu kod gitse de hiçbir şey yapmaz
  if (Platform.OS !== 'android' || syncing || !nativeAtLeast([1, 6, 3])) return;
  syncing = true;
  try {
    let mod: any = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('react-native-android-widget');
    } catch {
      mod = null;
    }
    if (!mod?.requestWidgetUpdate) return;

    const [lockRaw, histRaw, oldRaw] = await Promise.all([
      AsyncStorage.getItem(LOCK_KEY).catch(() => null),
      AsyncStorage.getItem(HISTORY_KEY).catch(() => null),
      AsyncStorage.getItem(SNAP_KEY).catch(() => null),
    ]);
    const old: WidgetSnap | null = oldRaw ? JSON.parse(oldRaw) : null;

    let cur: WidgetSnap['cur'] = null;
    try {
      const l = lockRaw ? JSON.parse(lockRaw) : null;
      const i = l?.id ? info(String(l.id), lang) : null;
      if (i && typeof l.startedAt === 'number') {
        const endAt = l.startedAt + i.lockMin * 60000;
        if (endAt > Date.now())
          cur = i.hidden
            ? { id: String(l.id), emoji: '✨', name: lang === 'en' ? 'Moment picked' : 'Anını seçtin', endAt }
            : { id: String(l.id), emoji: i.emoji, name: i.name, endAt };
      }
    } catch {}

    const recent: WidgetSnap['recent'] = [];
    try {
      const h: { id: string; at: number }[] = histRaw ? JSON.parse(histRaw) : [];
      const seen = new Set<string>();
      for (const e of [...h].sort((a, b) => b.at - a.at)) {
        if (recent.length >= 4) break;
        if (!e?.id || seen.has(e.id)) continue;
        seen.add(e.id);
        const i = info(e.id, lang);
        if (!i || i.hidden) continue;
        recent.push({ id: e.id, emoji: i.emoji, label: shortLabel(i.name) });
      }
    } catch {}

    let friendsNow: number | null = old?.friendsNow ?? null;
    let at = old?.at ?? Date.now();
    if (opts.friends !== false) {
      try {
        const fr = await Promise.race([getFriends(), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
        if (fr) {
          friendsNow = fr.filter((f) => !f.official && !!f.activityId).length;
          at = Date.now();
        }
      } catch {}
    }

    const snap: WidgetSnap = { lang, cur, recent, friendsNow, at };

    // 1.6.3b: widget görev işleyicisinin son sonucu (ok / hata metni) ölçüme bir kez gönderilir
    try {
      const st = await AsyncStorage.getItem('suan.widget.err');
      if (st && st !== reportedState) {
        reportedState = st;
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        require('@/lib/analytics').track('widget_sync', { name: 'handler', st: st.slice(0, 120) });
      }
    } catch {}
    await AsyncStorage.setItem(SNAP_KEY, JSON.stringify(snap)).catch(() => {});

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { renderFor, WIDGET_SMALL, WIDGET_WIDE } = require('@/widget/handler');
    for (const name of [WIDGET_SMALL, WIDGET_WIDE]) {
      try {
        await mod.requestWidgetUpdate({
          widgetName: name,
          renderWidget: () => {
            // Ölçüm: ana ekranda bu widget var (uygulama oturumu başına bir kez)
            if (!trackedNames.has(name)) {
              trackedNames.add(name);
              try {
                // eslint-disable-next-line @typescript-eslint/no-require-imports
                require('@/lib/analytics').track('widget_sync', { name });
              } catch {}
            }
            return renderFor(name, snap);
          },
          widgetNotFound: () => {},
        });
      } catch (e) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('@/lib/analytics').track('widget_sync', { name, st: 'app_err:' + String((e as Error)?.message ?? e).slice(0, 100) });
        } catch {}
      }
    }
  } catch {
  } finally {
    syncing = false;
  }
}
