// 1.6.1: Bot koruması için görünmez web penceresi (bkz. lib/captcha.ts).
// Yalnızca yeni misafir hesap açılacağı zaman, 1x1 boyutunda ve şeffaf olarak açılır; jeton gelince kapanır.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TURNSTILE_URL, captchaSupported, registerCaptchaHost, resolveCaptcha } from '@/lib/captcha';

export function CaptchaHost() {
  const [active, setActive] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!captchaSupported()) return;
    registerCaptchaHost((on) => {
      setActive(on);
      if (on) setRound((r) => r + 1);
    });
    return () => registerCaptchaHost(null);
  }, []);

  if (!active || !captchaSupported()) return null;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WebView } = require('react-native-webview');

  return (
    <View style={s.box} pointerEvents="none">
      <WebView
        key={round}
        source={{ uri: TURNSTILE_URL }}
        style={s.web}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['https://*']}
        onMessage={(e: { nativeEvent: { data: string } }) => {
          try {
            const m = JSON.parse(e.nativeEvent.data);
            if (typeof m?.token === 'string' && m.token) resolveCaptcha(m.token);
            else resolveCaptcha(null, String(m?.error ?? 'error').slice(0, 40));
          } catch {
            resolveCaptcha(null, 'parse');
          }
        }}
        onError={(e: any) => resolveCaptcha(null, 'load:' + String(e?.nativeEvent?.code ?? e?.nativeEvent?.description ?? '').slice(0, 30))}
        onHttpError={(e: any) => resolveCaptcha(null, 'http:' + String(e?.nativeEvent?.statusCode ?? ''))}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { position: 'absolute', width: 2, height: 2, left: 0, top: 0, opacity: 0.01, overflow: 'hidden' },
  web: { width: 2, height: 2, backgroundColor: 'transparent' },
});
