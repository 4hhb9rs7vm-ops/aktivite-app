// 1.6.9l: Birlikte katıl: aktiviteapp://an/coffee → ana ekrana dön ve o anı seç.
import { useEffect } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { setPendingPick } from '@/lib/pendingPick';
import { track } from '@/lib/analytics';

export default function JoinMoment() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    const a = typeof id === 'string' ? id : '';
    track('join_link', { a });
    setPendingPick(a);
    router.replace('/');
  }, [id, router]);
  return <View style={{ flex: 1, backgroundColor: '#F7F7F9' }} />;
}
