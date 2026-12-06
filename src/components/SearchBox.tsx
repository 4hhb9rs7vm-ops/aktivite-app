// 1.6.7f: Arkadaş ve sohbet listesinde ada göre arama (yalnızca 10'dan fazla kişi varsa gösterilir).
// Süzme telefonda yapılır; sunucuya istek gitmez. Türkçe harf ve büyük/küçük harf farkı yok sayılır.
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

export const SEARCH_MIN = 10;

export function normName(s: string): string {
  return s
    .toLocaleLowerCase('tr')
    .replace(/\u0307/g, '') // Hermes yerel ayarı yok sayarsa İ → i̇ olur
    .replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' } as Record<string, string>)[c] ?? c)
    .replace(/\s+/g, '');
}

export function nameMatches(name: string | null | undefined, q: string): boolean {
  const k = normName(q);
  if (!k) return true;
  return normName(name ?? '').includes(k);
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <View style={styles.box}>
      <Ionicons name="search" size={17} color="#8A8FA3" />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#9AA0B4"
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        style={styles.input}
        maxLength={20}
      />
      {value ? (
        <Pressable onPress={() => onChange('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Temizle">
          <Ionicons name="close-circle" size={18} color="#9AA0B4" />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E3E6EF',
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 10,
  },
  input: { flex: 1, fontFamily: 'DMSans_500Medium', fontSize: 15, color: '#0F2A52', paddingVertical: 7 },
});
