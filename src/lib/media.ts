// 1.6.8f: Arkadaşlarımın bugün izlediği / dinlediği (yalnızca "Arkadaşların görsün" açık olanlar, son 4 saat).
// Tanımadıklar bunu hiç görmez; onlar yalnızca sayıyı görür.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { ensureSession, supabase } from '@/lib/supabase';
import { dropShared, shared } from '@/lib/shared';

export type FriendWatch = { qid: string; kind: 'tv' | 'film'; title: string };
export type FriendListen = { genre: string; emoji: string; tr: string; en: string; qid: string | null; artist: string | null };
export type FriendsMedia = {
  me: { watch: string | null; genre: string | null; artist: string | null };
  byId: Record<string, { watch: FriendWatch | null; listen: FriendListen | null }>;
};

const SHARE_KEY = 'media_share_v1';

export async function getMediaShare(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SHARE_KEY)) !== '0';
  } catch {
    return true;
  }
}
export function setMediaShare(on: boolean): void {
  AsyncStorage.setItem(SHARE_KEY, on ? '1' : '0').catch(() => {});
}

export function getFriendsMedia(): Promise<FriendsMedia | null> {
  return shared(
    'fmedia',
    async () => {
      try {
        if (!(await ensureSession())) return null;
        const { data, error } = await supabase.rpc('get_friends_media');
        if (error || !data) return null;
        const d = data as any;
        const byId: FriendsMedia['byId'] = {};
        for (const x of Array.isArray(d.friends) ? d.friends : []) {
          if (x?.id) byId[String(x.id)] = { watch: x.watch ?? null, listen: x.listen ?? null };
        }
        return { me: { watch: d.me?.watch ?? null, genre: d.me?.genre ?? null, artist: d.me?.artist ?? null }, byId };
      } catch {
        return null;
      }
    },
    20000
  );
}
export function dropFriendsMedia(): void {
  dropShared('fmedia');
}

// Arkadaş satırında / sohbette gösterilecek kısa metin ve "aynı şey" vurgusu
export function mediaLine(
  m: FriendsMedia | null,
  id: string,
  tr: boolean
): { text: string; same: string | null } | null {
  const x = m?.byId[id];
  if (!x) return null;
  if (x.watch) {
    const same = m!.me.watch === x.watch.qid;
    return {
      text: `${x.watch.kind === 'tv' ? '📺' : '🎬'} ${x.watch.title}`,
      same: same ? (tr ? (x.watch.kind === 'tv' ? '🎉 Aynı diziyi izliyorsunuz' : '🎉 Aynı filmi izliyorsunuz') : '🎉 Watching the same') : null,
    };
  }
  if (x.listen) {
    const sameArtist = !!x.listen.qid && m!.me.artist === x.listen.qid;
    const sameGenre = !sameArtist && m!.me.genre === x.listen.genre;
    return {
      text: `${x.listen.emoji} ${[tr ? x.listen.tr : x.listen.en, x.listen.artist].filter(Boolean).join(' · ')}`,
      same: sameArtist
        ? tr
          ? '🎉 Aynı sanatçıyı dinliyorsunuz'
          : '🎉 Same artist'
        : sameGenre
          ? tr
            ? '🎶 Aynı türü dinliyorsunuz'
            : '🎶 Same genre'
          : null,
    };
  }
  return null;
}

// 1.7.0b: Sanatçı araması: önce uygulamadaki liste; azsa Deezer'dan canlı (sunucu "medya-ara" üzerinden).
// Deezer sonuçları sunucuda listeye eklenir; böylece sohbet kartında ve "Ne dinliyorsun"da aynı kayıt kullanılır.
export async function searchArtistsLive(q: string): Promise<{ qid: string; name: string }[]> {
  const v = q.trim();
  if (v.length < 2) return [];
  let local: { qid: string; name: string }[] = [];
  try {
    if (!(await ensureSession())) return [];
    const { data } = await supabase.rpc('search_artists', { p_q: v });
    local = Array.isArray(data) ? data.map((x: any) => ({ qid: String(x.qid), name: String(x.name) })) : [];
  } catch {}
  if (local.length >= 6) return local;
  try {
    const { data } = await supabase.functions.invoke('medya-ara', { body: { q: v } });
    const live: { qid: string; name: string }[] = Array.isArray((data as any)?.items) ? (data as any).items.map((x: any) => ({ qid: String(x.qid), name: String(x.name) })) : [];
    const seen = new Set(local.map((x) => x.name.toLocaleLowerCase('tr-TR')));
    // canlı sonuçlar popülerlik sırasıyla gelir; listede zaten olan isimler tekrar eklenmez
    const merged = [...local];
    for (const x of live) {
      const k = x.name.toLocaleLowerCase('tr-TR');
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(x);
      }
    }
    // tam eşleşen önce
    const lk = v.toLocaleLowerCase('tr-TR');
    return merged.sort((a, b) => Number(b.name.toLocaleLowerCase('tr-TR').startsWith(lk)) - Number(a.name.toLocaleLowerCase('tr-TR').startsWith(lk))).slice(0, 12);
  } catch {
    return local;
  }
}
