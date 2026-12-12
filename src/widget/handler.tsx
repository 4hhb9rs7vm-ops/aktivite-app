// 1.6.1: Android widget görev işleyicisi. Widget eklenince, 30 dakikada bir ve boyutu değişince çağrılır.
// Uygulama kapalı olabilir; bu yüzden yalnızca telefonda saklanan özeti okur, sunucuya gitmez.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

import { FallbackWidget, SmallWidget, WideWidget, type WidgetSnap } from './SuAnWidget';

export const WIDGET_SNAP_KEY = 'suan.widget.v1';
export const WIDGET_SMALL = 'SuAnKucuk';
export const WIDGET_WIDE = 'SuAnGenis';
export const WIDGET_ERR_KEY = 'suan.widget.err';

export async function readWidgetSnap(): Promise<WidgetSnap | null> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_SNAP_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && typeof v === 'object' && typeof v.at === 'number' ? (v as WidgetSnap) : null;
  } catch {
    return null;
  }
}

export function renderFor(name: string, snap: WidgetSnap | null) {
  const now = Date.now();
  return name === WIDGET_WIDE ? <WideWidget snap={snap} now={now} /> : <SmallWidget snap={snap} now={now} />;
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      // 1.6.3b: hata olursa en sade hâli çiz ve nedeni sakla; uygulama açılınca ölçüme gönderilir
      try {
        const snap = await readWidgetSnap();
        props.renderWidget(renderFor(props.widgetInfo.widgetName, snap));
        await AsyncStorage.setItem(WIDGET_ERR_KEY, 'ok:' + props.widgetAction).catch(() => {});
      } catch (e) {
        await AsyncStorage.setItem(WIDGET_ERR_KEY, 'err:' + String((e as Error)?.message ?? e).slice(0, 120)).catch(() => {});
        try {
          props.renderWidget(<FallbackWidget />);
        } catch {}
      }
      break;
    }
    default:
      break;
  }
}
