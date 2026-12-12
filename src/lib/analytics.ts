// Ölçüm: uygulamadaki önemli anları Supabase'teki app_events tablosuna yazar.
// - Kişisel veri yok: anonim kullanıcı kimliği + olay adı + birkaç küçük bilgi.
// - Olaylar biriktirilip birkaç saniyede bir toplu gönderilir; hata olursa uygulamayı asla bozmaz.
// - Expo Go'daki denemeler app_version = 'dev' olarak yazılır ve raporlara karışmaz.
// Kullanım: track('question_answered', { day: '2026-11-04', option: 'c' })
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { ensureSession, supabase } from '@/lib/supabase';
import { loadLang } from '@/lib/i18n';

export type EventName =
  | 'app_open'
  | 'activity_pick'
  | 'activity_share'
  | 'question_shown'
  | 'question_answered'
  | 'question_skipped'
  | 'question_snoozed'
  | 'result_shown'
  | 'result_opened'
  | 'story_shared'
  | 'polls_tab_open'
  | 'notif_open'
  | 'selam_sent'
  | 'selam_seen'
  | 'badges_tab_open'
  | 'badge_earned'
  | 'badge_shared'
  | 'ask_sent'
  | 'ask_setting'
  | 'ask_tap'
  | 'invite_created'
  | 'invite_shared'
  | 'invite_request'
  | 'invite_decided'
  | 'invite_link_open'
  | 'app_share'
  | 'insta_tip_shown'
  | 'archive_answered'
  | 'student_prompt'
  | 'campus_picked'
  | 'campus_lock'
  | 'others_open'
  | 'prediction_made'
  | 'prediction_sheet'
  | 'prediction_week'
  | 'notif_ask_shown'
  | 'notif_ask_answer'
  | 'points_moment'
  | 'invite_ask_shown'
  | 'invite_ask_answer'
  | 'moment_group'
  | 'oknok_answer'
  | 'oknok_done'
  | 'oknok_msg'
  | 'oknok_match_shown'
  | 'oknok_match_answer'
  | 'oknok_open'
  | 'nudge_open'
  | 'nudge_send'
  | 'first_friend_shown'
  | 'first_friend_answer'
  | 'game_invite'
  | 'game_action'
  | 'chat_gate'
  | 'rgame_open'
  | 'rgame_find'
  | 'rgame_cancel'
  | 'rgame_rematch'
  | 'rgame_toast'
  | 'avatar_open'
  | 'avatar_save'
  | 'avatar_nudge'
  | 'rgame_bot'
  | 'rgame_block'
  | 'chat_missing'
  | 'chat_search'
  | 'chat_search_send'
  | 'chat_cat'
  | 'chat_cat_send'
  | 'notif_ab'
  | 'first_ab'
  | 'status_share'
  | 'passive_card'
  | 'rgame_rematch_invite'
  | 'rgame_rem_banner'
  | 'selam_ask'
  | 'selam_back'
  | 'survey'
  | 'points_invite'
  | 'moment_recent'
  | 'quick_ab'
  | 'quick_pick'
  | 'quick_all'
  | 'rgame_gg'
  | 'friend_same_card'
  | 'yesterday_card'
  | 'moment_poll'
  | 'dq_guess'
  | 'promise'
  | 'offwork_card'
  | 'join_link'
  | 'week_card'
  | 'impression'
  | 'an_type'
  | 'familiar'
  | 'ask_card'
  | 'share_city'
  | 'status_change_tap'
  | 'friends_row'
  | 'friends_row_send'
  | 'invite_cta'
  | 'gift_open'
  | 'gift_send'
  | 'gift_intro'
  | 'invite_cta_shown'
  | 'share_seg'
  | 'idea'
  | 'desk'
  | 'game_invite_sheet'
  | 'invite_step_shown'
  | 'invite_step_go'
  | 'invite_step_skip'
  | 'invite_auto'
  | 'captcha_signup' // 1.6.3: yeni misafir hesap açılırken bot doğrulama jetonu alındı mı
  | 'widget_sync' // 1.6.3: Android widget'ı güncellendi
  | 'similar_shown' // 1.6.9w: Sana benzeyenler kartı/listesi göründü
  | 'similar_answer' // 1.6.9w: Kabul et / Bir daha gösterme
  | 'similar_all' // 1.6.9w: Tümünü gör
  | 'similar_first_msg' // 1.6.9w: eşleşme sonrası ilk mesaj
  | 'chat_build_send' // 1.6.9x: cümle kurucuyla mesaj
  | 'chat_msg_suggest' // 1.6.9x: "Ne demek istiyordun?" önerisi
  | 'together_shown' // 1.6.9y: Birlikte kartı
  | 'together_join'
  | 'together_create'
  | 'together_cheer'
  | 'together_leave'
  | 'together_done'
  | 'zaman_open' // 1.7.0q: Şu An zamanı
  | 'zaman_pick'
  | 'zaman_hi'
  | 'zaman_banner'
  | 'together_phone_broken'
  | 'together_to_similar'
  | 'friend_card' // 1.6.9z: Arkadaş kartı açıldı
  | 'chat_media_send' // 1.7.0a: sohbette müzik / dizi kartı
  | 'chat_picker_close'
  | 'dq_friends_view'
  | 'dq_friend_react'
  | 'moment_match_show'
  | 'moment_match_act'
  | 'rgame_emoji'
  | 'name_ask_show'
  | 'name_ask_save'
  | 'name_ask_skip'
  | 'extra_show'
  | 'extra_pick'
  | 'recipe_open'
  | 'recipe_next'
  | 'recipe_pick'
  | 'weather_city'
  | 'watch_pick'
  | 'watch_skip'
  | 'extra_open'
  | 'listen_pick';

type Props = Record<string, string | number | boolean | null>;

type Row = {
  event: EventName;
  props: Props;
  platform: string;
  app_version: string;
  lang: string | null;
  created_at: string;
};

const APP_VERSION = __DEV__ ? 'dev' : Constants.expoConfig?.version ?? 'unknown';
const FLUSH_DELAY_MS = 4000;
const MAX_QUEUE = 200;
const SESSION_GAP_MS = 30 * 60 * 1000; // 30 dk arka planda kaldıysa yeni "açılış" sayılır

let queue: Row[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let langCache: string | null = null;

// 1.6.4s: hangi kod paketiyle açıldığını görmek için (güncelleme iniyor mu, hata verip geri mi dönüyor)
export const BUNDLE_TAG = '164o';
function bundleInfo(): Props {
  try {
    return {
      bundle: BUNDLE_TAG,
      upd: Updates.updateId ? String(Updates.updateId).slice(0, 8) : 'embedded',
      emg: Updates.isEmergencyLaunch ? 1 : 0,
    };
  } catch {
    return { bundle: BUNDLE_TAG };
  }
}

export function track(event: EventName, props: Props = {}) {
  try {
    queue.push({
      event,
      props,
      platform: Platform.OS,
      app_version: APP_VERSION,
      lang: langCache,
      created_at: new Date().toISOString(),
    });
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    if (!timer) timer = setTimeout(flush, FLUSH_DELAY_MS);
  } catch {}
}

async function flush() {
  timer = null;
  if (flushing || queue.length === 0) return;
  flushing = true;
  const batch = queue;
  queue = [];
  try {
    if (!langCache) langCache = ((await loadLang()) as string) ?? null;
    if (!(await ensureSession())) throw new Error('no session');
    const rows = batch.map((r) => ({ ...r, lang: r.lang ?? langCache }));
    const { error } = await supabase.from('app_events').insert(rows);
    if (error) {
      // 1.6.5c: sunucu bir satırı reddettiyse (ör. bilinmeyen olay) tüm paket takılı kalmasın:
      // satırları tek tek dene, reddedilenleri at.
      if (String((error as any).code ?? '') === '42501' && rows.length > 1) {
        for (const row of rows) {
          await supabase.from('app_events').insert([row]);
        }
        return;
      }
      throw error;
    }
  } catch {
    // Gönderilemedi: bir sonraki denemede tekrar (sınırlı sayıda)
    queue = [...batch, ...queue].slice(-MAX_QUEUE);
    if (!timer) timer = setTimeout(flush, FLUSH_DELAY_MS * 4);
  } finally {
    flushing = false;
  }
}

// _layout.tsx'ten bir kez çağrılır: açılışı kaydeder, arka plandan dönüşleri izler,
// uygulama arka plana giderken bekleyenleri hemen gönderir.
let started = false;
let backgroundAt: number | null = null;
export function startAnalytics() {
  if (started) return;
  started = true;
  loadLang()
    .then((l) => {
      langCache = (l as string) ?? null;
    })
    .catch(() => {});
  track('app_open', { cold: true, ...bundleInfo() });
  AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      if (backgroundAt && Date.now() - backgroundAt > SESSION_GAP_MS) track('app_open', { cold: false });
      backgroundAt = null;
    } else if (s === 'background') {
      backgroundAt = Date.now();
      if (timer) clearTimeout(timer);
      flush();
    }
  });
}
