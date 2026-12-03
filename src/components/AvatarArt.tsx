// 1.6.6a: Avatar çizimi (parça listesinden SVG). Rozet emojisi sağ altta küçük bir daire içinde.
import { memo, useMemo } from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { avatarXml, type AvatarCfg } from '@/lib/avatar';

function AvatarArtImpl({ cfg, size = 44 }: { cfg: AvatarCfg; size?: number }) {
  const xml = useMemo(() => avatarXml(cfg), [cfg]);
  const showBadge = !!cfg.badge && cfg.t !== 'team' && size >= 30;
  const b = Math.round(size * 0.36);
  return (
    <View style={{ width: size, height: size }}>
      <SvgXml xml={xml} width={size} height={size} />
      {showBadge ? (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: b,
            height: b,
            borderRadius: b / 2,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: Math.round(b * 0.62), lineHeight: Math.round(b * 0.8) }}>{cfg.badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

export const AvatarArt = memo(AvatarArtImpl);
