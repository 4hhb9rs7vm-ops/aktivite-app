import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { getNotifications, scheduleDailyMoments } from '@/lib/notifications';
import { startAnalytics, track } from '@/lib/analytics';
import { openTabFromNotification, pokeOpenAsks, registerPushToken, tabForNotification } from '@/lib/ask';
import { openChatFromNotification } from '@/lib/friendMsgs';
import { DailyQuestionGate } from '@/components/DailyQuestionGate';
import { initFirstRun } from '@/lib/firstRun';
import { BadgeCelebration } from '@/components/BadgeCelebration';
import { CampusLeagueHost } from '@/components/CampusLeague';
import { BonusMomentHost } from '@/components/Prediction';
import { RandomGameHost } from '@/components/RandomGame';
import { NameAskHost } from '@/components/NameAskSheet';
import { inviteFromData, openRandomGames, showGameInvite } from '@/lib/games';
import { GameInviteHost } from '@/components/GameInviteSheet';
import { SelamAskHost, pokeSelamAsk } from '@/components/SelamAskHost';
import { SurveyHost } from '@/components/SurveyHost';
import { IdeaSheetHost } from '@/components/Ideas';
import { CaptchaHost } from '@/components/CaptchaHost';
import { requestDeskSeg } from '@/lib/ideas';
import { requestSimilarSeg } from '@/lib/similar';
import { openTogetherRoom } from '@/lib/together';
import { openZaman } from '@/lib/zaman';
import { openStore } from '@/lib/store';
import { bootUpdate, startResumeUpdates } from '@/lib/bootUpdate';
import { requestClubsSeg } from '@/lib/clubs';
import AsyncStorage from '@react-native-async-storage/async-storage';

// 1.6.5m: en son işlenen bildirimin kimliği (soğuk açılışta eski bildirim tekrar açılmasın)
const LAST_NOTIF_KEY = 'suan.lastNotifId';

// Yerel açılış ekranı (lacivert zemin + logo), ana ekran hazır olana kadar açık kalır.
// Kapatma işi src/app/index.tsx içinde, yazı tipleri ve veriler yüklenince yapılır.
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // 1.6.2: ilk açılışta, ekran açılmadan önce güncel kod var mı bakılır (bkz. lib/bootUpdate.ts)
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    bootUpdate()
      .then((reloading) => {
        if (alive && !reloading) setReady(true);
      })
      .catch(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    initFirstRun().catch(() => {}); // 1.5.4 (26): ilk gün sakin akış için kurulum günü (önce bu okunmalı)
    // Güvenlik ağı: bir şey ters giderse açılış ekranı en geç 9 saniyede kapansın
    // (1.6.2: ilk açılıştaki güncelleme kontrolü en fazla 5 saniye sürer)
    const fallback = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 9000);

    // Ölçüm: açılışı kaydet, arka plandan dönüşleri izle
    startAnalytics();
    startResumeUpdates(() => track('resume_update', {})); // 1.6.6z

    // Bildirime dokunarak gelenleri say (Günün Anı / 21:00 sonuç / Sor)
    // "Sor" bildirimleri ilgili sekmeyi açar. Aynı bildirim iki kez işlenmesin diye kimliği tutulur.
    const Notifications = getNotifications();
    const handled = new Set<string>();
    function handleResponse(res: any) {
      const id: string = res?.notification?.request?.identifier ?? '';
      if (id && handled.has(id)) return;
      if (id) {
        handled.add(id);
        AsyncStorage.setItem(LAST_NOTIF_KEY, id).catch(() => {});
      }
      const type = (res?.notification?.request?.content?.data as { type?: string } | undefined)?.type ?? 'unknown';
      track('notif_open', { type });
      if (type === 'ask') setTimeout(pokeOpenAsks, 800); // 1.6.9p: ana ekrandaki soru kartını tazele
      // 1.6.0: "Yeni sürüm" bildirimi mağaza sayfasını açar
      if (type === 'update') {
        openStore();
        return;
      }
      // 1.6.5r: rastgele oyun bildirimi ("rakip bulundu", "sıra sende", "rövanş istiyor") oyun ekranını açar
      if (type === 'rgame') {
        track('ask_tap', { type });
        openRandomGames(null);
        return;
      }
      // 1.6.4c: arkadaş mesajı bildirimi o sohbeti açar
      // 1.6.5m: sohbet Mesajlar sekmesinde açılır; açık başka sohbet varsa önce kapanır
      const friend = (res?.notification?.request?.content?.data as { friend?: string } | undefined)?.friend;
      // 1.6.9d: oyun daveti bildirimi: sohbeti beklemeden ortada "Kabul et" kartı
      const inv = inviteFromData(res?.notification?.request?.content?.data, 'tap');
      if (inv) {
        track('ask_tap', { type: 'game_invite' });
        setTimeout(() => showGameInvite(inv), 600);
        return;
      }
      const isChat = type === 'inbox' && typeof friend === 'string' && !!friend;
      if (type === 'club') requestClubsSeg(); // 1.6.7
      if (type === 'similar') requestSimilarSeg(); // 1.6.9w: Arkadaşlar > Sana benzeyenler
      if (type === 'together') {
        // 1.6.9y: "Birlikte" oturumu birazdan başlıyor: odayı aç
        const sid = Number((res?.notification?.request?.content?.data as { id?: number | string } | undefined)?.id);
        if (sid > 0) setTimeout(() => openTogetherRoom(sid), 700);
      }
      if (type === 'zaman') setTimeout(() => openZaman('push'), 500); // 1.7.0q: Şu An zamanı ekranı doğrudan açılır
      if (type === 'desk') requestDeskSeg(); // 1.6.9u: ekip hesabı: Mesajlar > Destek
      const target = isChat ? 'inbox' : tabForNotification(type);
      const suggest = (res?.notification?.request?.content?.data as { suggest?: string } | undefined)?.suggest;
      if (isChat) openChatFromNotification(friend as string, typeof suggest === 'string' ? suggest : null);
      if (target) {
        track('ask_tap', { type });
        openTabFromNotification(target);
      }
    }
    const notifSub = Notifications?.addNotificationResponseReceivedListener(handleResponse);
    // 1.6.9d: uygulama açıkken oyun daveti gelirse kart anında açılır
    const liveSub = Notifications?.addNotificationReceivedListener?.((n: any) => {
      const inv = inviteFromData(n?.request?.content?.data, 'live');
      if (inv && AppState.currentState === 'active') showGameInvite(inv);
      // 1.6.9i: yeni gelenin selamı geldi: kartı hemen göster
      if (n?.request?.content?.data?.type === 'selam_ask' || n?.request?.content?.data?.type === 'selam_back') pokeSelamAsk(); // 164m: selam_back
      if (n?.request?.content?.data?.type === 'ask') pokeOpenAsks(); // 1.6.9p
    });
    // Uygulama kapalıyken bildirime dokunulduysa (soğuk açılış): son 10 dakikadaki bildirimi uygula
    Notifications?.getLastNotificationResponseAsync()
      .then(async (res) => {
        if (!res) return;
        const at = res.notification?.date ?? 0;
        const ms = at > 1e12 ? at : at * 1000;
        if (Date.now() - ms >= 10 * 60 * 1000) return;
        // 1.6.5m: bu bildirim daha önce (önceki açılışta) işlendiyse tekrar açma
        const id: string = res?.notification?.request?.identifier ?? '';
        const last = await AsyncStorage.getItem(LAST_NOTIF_KEY).catch(() => null);
        if (id && last === id) return;
        handleResponse(res);
      })
      .catch(() => {});

    // Sor: bildirim izni varsa bildirim adresini sunucuya kaydet
    registerPushToken().catch(() => {});

    // Uygulama açılınca "Günün Anı" bildirimlerini planla
    scheduleDailyMoments().catch(() => {});

    // Uygulama arka plandan her döndüğünde planı yenile
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        scheduleDailyMoments().catch(() => {});
        registerPushToken().catch(() => {});
      }
    });

    return () => {
      clearTimeout(fallback);
      subscription.remove();
      notifSub?.remove();
      liveSub?.remove?.();
    };
  }, []);

  // açılış ekranı açık kalır. 1.6.3b: bot doğrulaması (CaptchaHost) açılışta da çalışsın diye ağacın hep aynı
  // yerinde durur; açılış bitince yeniden kurulup yarım kalan doğrulamayı bozmasın.
  if (!ready)
    return (
      <>
        <CaptchaHost />
      </>
    );

  return (
    <>
    <CaptchaHost />
    <ThemeProvider value={DefaultTheme}>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
      {/* Günün Sorusu: açılış animasyonundan sonra, günde bir kez tam ekran soru */}
      <DailyQuestionGate />
      {/* Yeni rozet kazanılınca kutlama */}
      <BadgeCelebration />
      {/* 1.5.2 Kampüs Ligi: öğrenci sorusu, okul kilidi, Pazartesi sonucu */}
      <CampusLeagueHost />
      {/* 1.5.7: ilk paylaşım ve davet puanı kutlaması */}
      <BonusMomentHost />
      {/* 1.6.5r: Anda rakip bul (rastgele oyun) */}
      <RandomGameHost />
      {/* 1.6.7d: karşılık verirken / ilk tepkide takma ad sorusu */}
      <NameAskHost />
      {/* 1.6.9d: oyun daveti "Kabul et" kartı */}
      <GameInviteHost />
      {/* 1.6.9i: yeni gelenin ilk selamına karşılık kartı */}
      <SelamAskHost />
      {/* 164n: serbest sohbet anketi (7+ gün üye, en az 1 arkadaş) */}
      <SurveyHost />
      <IdeaSheetHost />
    </ThemeProvider>
    </>
  );
}
