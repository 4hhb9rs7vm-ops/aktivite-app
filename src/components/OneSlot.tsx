// 1.6.3v: Ana ekranda ızgaranın üstünde en fazla tek kart.
// Çocuklar öncelik sırasıyla verilir; içi dolu (yüksekliği > 0) olan ilk kart gösterilir, diğerleri gizli kalır.
// Gizli kartlar ölçülebilsin diye çizilir ama yüksekliği 0 bir kabın içinde durur (dokunulamaz, görünmez).
// Gösterilen kart kapanırsa (yüksekliği 0'a düşerse) sıradaki dolu kart kendiliğinden öne çıkar.
import { Children, isValidElement, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

export function OneSlot({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter((c) => isValidElement(c));
  const keys = items.map((c, i) => (isValidElement(c) && c.key != null ? String(c.key) : String(i)));
  const [heights, setHeights] = useState<Record<string, number>>({});
  const chosen = keys.find((k) => (heights[k] ?? 0) > 1) ?? null;

  return (
    <>
      {items.map((c, i) => {
        const k = keys[i];
        const on = k === chosen;
        return (
          <View key={k} style={on ? null : styles.hidden} pointerEvents={on ? 'auto' : 'none'} importantForAccessibility={on ? 'auto' : 'no-hide-descendants'} accessibilityElementsHidden={!on}>
            <View
              onLayout={(e) => {
                const h = Math.round(e.nativeEvent.layout.height);
                setHeights((p) => (p[k] === h ? p : { ...p, [k]: h }));
              }}
            >
              {c}
            </View>
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  hidden: { height: 0, overflow: 'hidden', opacity: 0 },
});
