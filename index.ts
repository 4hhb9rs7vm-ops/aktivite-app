// 1.6.1: Uygulamanın giriş dosyası. Android widget'larının görev işleyicisi burada kaydedilir,
// ardından her zamanki gibi expo-router başlatılır. (package.json "main": "index.ts")
// Widget modülü yalnızca Android'de yüklenir; iPhone'da hiç dokunulmaz.
import { Platform } from 'react-native';
import 'expo-router/entry';

if (Platform.OS === 'android') {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { registerWidgetTaskHandler } = require('react-native-android-widget');
    const { widgetTaskHandler } = require('./src/widget/handler');
    /* eslint-enable @typescript-eslint/no-require-imports */
    registerWidgetTaskHandler(widgetTaskHandler);
  } catch {}
}
