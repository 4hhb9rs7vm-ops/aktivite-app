// 1.6.4u: "Ben" alt menüden çıktı; her sekmenin sağ üstünde yuvarlak profil simgesi
import { Pressable, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { AvatarArt } from '@/components/AvatarArt';
import { useAvatar } from '@/lib/avatar';

const NAVY = '#0F2A52';

export function ProfileButton({ onPress, light = false, lang }: { onPress: () => void; light?: boolean; lang: 'tr' | 'en' | string }) {
  const av = useAvatar('me'); // 1.6.6b: avatarın varsa sağ üstte o görünür
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      hitSlop={10}
      style={({ pressed }) => [styles.btn, av ? styles.withAv : light ? styles.light : styles.dark, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={lang === 'tr' ? 'Profilim' : 'My profile'}
    >
      {av ? <AvatarArt cfg={{ ...av, badge: '' }} size={34} /> : <Ionicons name="person" size={17} color={light ? NAVY : '#ffffff'} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  dark: { backgroundColor: NAVY },
  light: { backgroundColor: '#ffffff' },
  withAv: { backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#ffffff', width: 38, height: 38, borderRadius: 19, overflow: 'hidden' },
});
