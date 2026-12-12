// "Ben" sekmesi: bir profil sayfası değil, kişinin kendi ayarları. Kimse başkasının "Ben" sayfasını göremez.
// 1.2: Görünen ad, meslek ve üniversite sadece telefonda tutulur; sunucuya hiçbir şey gitmez.
// 1.5.1: "Şu An'ı arkadaşlarına öner" kartı (uygulamayı paylaş).
import { useEffect, useState } from 'react';
import { BADGE_BY_ID, BADGES, getEarnedBadges, onBadgesChanged, type BadgeId } from '@/lib/badges';
import { WeekCard } from '@/components/DailyHooks';
import { AnTypeCard, ImpressionCard } from '@/components/Belonging';
import { ShareToggles } from '@/components/ShareProfile';
import { IdeaCard } from '@/components/Ideas';
import { normTr, POPULAR_CITIES } from '@/lib/share';
import {
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';

import { COUNTRY_TR, countryLabel, countryOptions, GENDER_VALUES, genderLabel, Lang } from '@/lib/i18n';
import {
  checkDisplayName,
  cleanDisplayName,
  FRIENDS_TAB_ENABLED,
  Me,
  NAME_MAX,
  nameError,
  nameInitial,
  nameLength,
  SEGMENTS,
  segmentLabel,
  segmentOf,
  withSegment,
  type Segment,
  STUDENT,
} from '@/lib/me';
import { getMyFriendProfile, nameChangesLeft, TERMS_URLS } from '@/lib/friends';
import { searchUniversities, UNIVERSITY_OTHER } from '@/lib/universities';
import { CampusLeagueCard, CampusSchoolPicker } from '@/components/CampusLeague';
import { track } from '@/lib/analytics';
import { loadAvatars, useAvatar } from '@/lib/avatar';
import { AvatarArt } from '@/components/AvatarArt';
import { AvatarBuilder } from '@/components/AvatarBuilder';
import { DataSourcesSheet } from '@/components/DataSources';
import { CityPicker, getWeatherCity, onWeatherCity, setWeatherCity, weatherCityName } from '@/components/WeatherLine';

// Uygulamayı paylaş: telefona göre doğru mağazayı açan indirme sayfası
const SHARE_URL = 'https://4hhb9rs7vm-ops.github.io/aktivite-app/indir/';

// ---- Renkler (tuvaldeki taslakla aynı) ----
const BG = '#F4F5F7';
const INK = '#16161A';
const SOFT = '#4A4E5A';
const MUTED = '#6B6F7B';
const CHEVRON = '#9A9EA8';
const LINE = '#EEEFF2';
const ACCENT = '#3F3BC9';
const ACCENT_BG = '#E6ECFF';
const NAVY = '#17284D';
const DANGER = '#C0362C';
const F = { regular: 'DMSans_400Regular', medium: 'DMSans_500Medium', bold: 'DMSans_700Bold' };

type ProfileLike = { country?: string; age?: string; city?: string; gender?: string };
type PickOption = { value: string; label: string };
type PickerId = 'occupation' | 'university' | 'country' | 'city' | 'age' | 'gender';

const T = {
  tr: {
    title: 'Ben',
    privacyTitle: 'Gizliliğin',
    privacyNote:
      'Görünen adını yalnızca arkadaşların görür. Durum, yaş, şehir, ülke, cinsiyet ve üniversite ise yalnızca onay verirsen, oranları hesaplamak için anonim olarak kullanılır. Şehrini ya da durumunu aşağıdan açarsan onu da sadece arkadaşların görür.',
    nameHint: 'Görünen adın. Sadece arkadaşların görür.',
    namePlaceholder: 'Görünen ad seç',
    nameEmptyHint: 'Arkadaşlarına görünecek adı sen seçersin.',
    editName: 'Görünen adı düzenle',
    nameTitle: 'Görünen adın',
    nameSub: 'Gerçek adın olması gerekmez. Harf, rakam, boşluk ve emoji kullanabilirsin.',
    nameInput: 'Örn. Ayşe ya da Kahve 🐱',
    save: 'Kaydet',
    cancel: 'Vazgeç',
    occupation: 'Durum',
    university: 'Üniversite',
    country: 'Ülke',
    city: 'Şehir',
    age: 'Yaş aralığı',
    gender: 'Cinsiyet',
    choose: 'Seç',
    pickOccupation: 'Durumunu seç',
    occupationNote: 'Onay verirsen yalnızca toplamlarda, anonim olarak kullanılır.',
    pickUniversity: 'Üniversiteni seç',
    searchUniversity: 'Üniversite ara (ör. ODTÜ, Boğaziçi)',
    universityNote: 'Onay verirsen kampüs karşılaştırması için anonim olarak kullanılır.',
    universityOther: 'Listede yok',
    noResult: 'Sonuç yok. Listede yoksa en alttaki "Listede yok" seçeneğini kullanabilirsin.',
    pickCountry: 'Hangi ülkede yaşıyorsun?',
    searchCountry: 'Ülke ara',
    pickCity: 'Hangi ilde yaşıyorsun?',
    searchCity: 'İl ara',
    pickAge: 'Yaş aralığını seç',
    pickGender: 'Cinsiyetini seç',
    clear: 'Seçimi kaldır',
    moodShare: 'Ruh hallerimi arkadaşlarım görsün',
    moodShareSub: 'Kapalıyken sadece aktivitelerin görünür',
    streak: (n: number) => (n === 1 ? 'Seri başladı' : `${n} günlük seri`),
    noStreak: 'Henüz serin yok',
    streakDone: 'Bugünkü anını seçtin, yarın da gel',
    streakPending: 'Bugün bir an seç, serin devam etsin',
    streakStart: 'Bir an seç, serin başlasın',
    notifications: 'Bildirimler',
    dailyMoment: 'Günün Anı',
    dailyMomentSub: 'Her gün herkese aynı anda, tek bildirim',
    reminder: '1 saat sonra hatırlat',
    reminderSub: 'Bir an seçtikten 1 saat sonra, günde en fazla 2 kez',
    quiet: '22:00 – 09:00 arası bildirim gönderilmez.',
    settings: 'Ayarlar',
    language: 'Dil',
    privacy: 'Gizlilik politikası',
    terms: 'Kullanım şartları',
    reset: 'Kayıtlı bilgilerimi sıfırla',
    resetTitle: 'Verilerini sil',
    resetText:
      'Görünen adın, meslek ve üniversite seçimin, profil bilgilerin, an geçmişin ve serin kalıcı olarak silinecek. Bu işlem geri alınamaz.',
    resetTitleFriends: 'Arkadaş listen ne olsun?',
    resetTextFriends:
      'Meslek, üniversite, yaş, şehir, an geçmişin ve serin silinecek. Arkadaşların için ayrıca seçim yap.',
    keepFriends: 'Arkadaşlarım kalsın',
    keepFriendsSub: 'Görünen adın da korunur, arkadaşların seni görmeye devam eder.',
    dropFriends: 'Arkadaşlarımı da sil',
    dropFriendsSub: 'Herkesin listesinden de çıkarsın. Geri almak için yeniden QR ya da davet linki gerekir.',
    delete: 'Sil',
    shareTitle: "Şu An'ı arkadaşlarına öner",
    shareSub: 'Ne kadar çok kişi, o kadar gerçek oran. Bir link at, gerisini onlar halletsin.',
    shareBtn: 'Uygulamayı paylaş',
    shareMessage: `Şu An'ı denedin mi? 👀 Ne yapıyorsan seç, seninle aynı şeyi yapan kaç kişi var gör. Her akşam 21:00'de Günün Sorusu sonuçları. Ücretsiz: ${SHARE_URL}`,
  },
  en: {
    title: 'Me',
    privacyTitle: 'Your privacy',
    privacyNote:
      'Only your friends see your display name. Status, age, city, country, gender and university are used anonymously to calculate the percentages, and only if you agree. If you turn on city or status sharing below, only your friends see it.',
    nameHint: 'Your display name. Only your friends see it.',
    namePlaceholder: 'Choose a display name',
    nameEmptyHint: 'You choose the name your friends will see.',
    editName: 'Edit display name',
    nameTitle: 'Your display name',
    nameSub: "It doesn't have to be your real name. Letters, numbers, spaces and emoji are fine.",
    nameInput: 'e.g. Alex or Coffee 🐱',
    save: 'Save',
    cancel: 'Cancel',
    occupation: 'Status',
    university: 'University',
    country: 'Country',
    city: 'City',
    age: 'Age range',
    gender: 'Gender',
    choose: 'Choose',
    pickOccupation: 'Choose your status',
    occupationNote: 'Used anonymously, in totals only, and only if you agree.',
    pickUniversity: 'Choose your university',
    searchUniversity: 'Search university (e.g. METU, Boğaziçi)',
    universityNote: 'Used anonymously for campus comparison, only if you agree.',
    universityOther: 'Not on the list',
    noResult: 'No results. If yours is missing, use "Not on the list" at the bottom.',
    pickCountry: 'Which country do you live in?',
    searchCountry: 'Search country',
    pickCity: 'Which city do you live in?',
    searchCity: 'Search city',
    pickAge: 'Choose your age range',
    pickGender: 'Choose your gender',
    clear: 'Clear selection',
    moodShare: 'Let my friends see my moods',
    moodShareSub: 'When off, only your activities are visible',
    streak: (n: number) => (n === 1 ? 'Streak started' : `${n}-day streak`),
    noStreak: 'No streak yet',
    streakDone: "You've picked today's moment, come back tomorrow",
    streakPending: 'Pick a moment today to keep your streak',
    streakStart: 'Pick a moment to start your streak',
    notifications: 'Notifications',
    dailyMoment: "Today's Moment",
    dailyMomentSub: 'Once a day, the same moment for everyone',
    reminder: 'Remind me in an hour',
    reminderSub: 'An hour after you pick a moment, up to twice a day',
    quiet: 'No notifications between 10 PM and 9 AM.',
    settings: 'Settings',
    language: 'Language',
    privacy: 'Privacy policy',
    terms: 'Terms of use',
    reset: 'Reset my saved info',
    resetTitle: 'Delete your data',
    resetText:
      'Your display name, occupation and university, your profile, moment history and streak will be permanently deleted. This cannot be undone.',
    resetTitleFriends: 'What about your friends?',
    resetTextFriends:
      'Your occupation, university, age, city, moment history and streak will be deleted. Choose separately for your friends.',
    keepFriends: 'Keep my friends',
    keepFriendsSub: 'Your display name is kept too, and your friends can still see you.',
    dropFriends: 'Delete my friends too',
    dropFriendsSub: "You'll be removed from everyone's list. To undo, you'd need a QR code or an invite link again.",
    delete: 'Delete',
    shareTitle: 'Recommend Şu An to friends',
    shareSub: 'The more people, the more real the percentages. Send a link and let them do the rest.',
    shareBtn: 'Share the app',
    shareMessage: `Have you tried Şu An? 👀 Pick what you're doing and see how many people are doing the same. Question of the Day results every evening at 9 PM. Free: ${SHARE_URL}`,
  },
};

function tap(select = false) {
  const p = select ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  p.catch(() => {});
}

export function MeTab({
  lang,
  me,
  onMeChange,
  profile,
  onProfileChange,
  cities,
  ageRanges,
  streak,
  canReset,
  friendsSetup,
  onReset,
  onLangChange,
  dailyMomentOn,
  onDailyMomentChange,
  reminderOn,
  onReminderChange,
  privacyUrl,
  topInset,
  bottomSpace,
  onOpenBadges,
  weekHistory,
}: {
  lang: Lang;
  me: Me;
  onMeChange: (next: Me) => void;
  profile: ProfileLike;
  onProfileChange: (next: ProfileLike) => void;
  cities: string[];
  ageRanges: string[];
  streak: { count: number; doneToday: boolean };
  canReset: boolean;
  friendsSetup: boolean;
  onReset: (deleteFriends: boolean) => void;
  onLangChange: (l: Lang) => void;
  dailyMomentOn: boolean;
  onDailyMomentChange: (on: boolean) => void;
  reminderOn: boolean;
  onReminderChange: (on: boolean) => void;
  privacyUrl: string;
  topInset: number;
  bottomSpace: number;
  onOpenBadges?: () => void; // 1.6.9h: Rozetler Ben sekmesinde
  weekHistory?: { id: string; at: number }[]; // 1.6.9l: haftalık an karnesi
}) {
  const t = T[lang];
  const [badgeN, setBadgeN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () =>
      getEarnedBadges()
        .then((e) => alive && setBadgeN(Object.keys(e).filter((k) => BADGE_BY_ID[k as BadgeId]).length))
        .catch(() => {});
    load();
    const off = onBadgesChanged(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  const [picker, setPicker] = useState<PickerId | null>(null);
  // 1.6.4y: görünen ad sunucudakiyle eşitlenir (telefondaki eski ad kalmasın; ör. ekip hesabı)
  useEffect(() => {
    let alive = true;
    getMyFriendProfile()
      .then((p) => {
        if (!alive || !p?.name) return;
        if (p.name !== me.displayName) onMeChange({ ...me, displayName: p.name });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 1.5.3: Üniversite seçimi Kampüs Ligi'nin tam ekran seçicisiyle (onay kutusu dahil)
  const [schoolOpen, setSchoolOpen] = useState(false);
  const [nameOpen, setNameOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false); // 1.6.8a
  const [cityOpen, setCityOpen] = useState(false); // 1.6.8d
  const [wCity, setWCity] = useState<string | null>(null);
  const [wCityName, setWCityName] = useState<string | null>(null);
  useEffect(() => {
    const apply = (c: string | null) => {
      setWCity(c);
      weatherCityName(c).then(setWCityName).catch(() => {});
    };
    getWeatherCity().then(apply).catch(() => {});
    return onWeatherCity(apply);
  }, []);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const myAv = useAvatar('me');
  useEffect(() => {
    loadAvatars(true); // 1.6.6b: Ben açılınca avatarı tazele
  }, []);
  const [resetOpen, setResetOpen] = useState(false);

  const isStudent = me.occupation === STUDENT;
  const showCity = profile.country === COUNTRY_TR;
  const locale = lang === 'tr' ? 'tr-TR' : 'en-US';

  function universityLabel(v: string | undefined) {
    if (!v) return '';
    return v === UNIVERSITY_OTHER ? t.universityOther : v;
  }

  // 1.5.8: meslek listesi yerine durum (öğrenci / çalışan / her ikisi / evde)
  function pickOccupation(v: string | null) {
    const next: Me = withSegment(me, (v as Segment | null) ?? null);
    // Öğrenci değilse üniversite bilgisi tutulmaz (withSegment siler)
    onMeChange(next);
    setPicker(null);
    // "Öğrenci" ya da "Her ikisi" seçilince üniversite seçimi hemen açılsın
    if (next.occupation === STUDENT && !me.university) setTimeout(() => setSchoolOpen(true), 350);
  }

  // ---- Seçici içerikleri ----
  let sheet: {
    title: string;
    note?: string;
    placeholder?: string;
    selected?: string;
    getOptions: (q: string) => PickOption[];
    onPick: (v: string) => void;
    onClear?: () => void;
    emptyText?: string;
  } | null = null;

  // 1.6.9s: Türkçe harf farkına takılmayan arama (Istanbul / istanbul / İstanbul hepsi bulur)
  const filterBy = (opts: PickOption[]) => (q: string) => {
    const query = normTr(q);
    return query ? opts.filter((o) => normTr(o.label).includes(query)) : opts;
  };

  if (picker === 'occupation') {
    sheet = {
      title: t.pickOccupation,
      note: t.occupationNote,
      selected: segmentOf(me) ?? undefined,
      getOptions: () => SEGMENTS.map((o) => ({ value: o.id, label: `${o.emoji}  ${lang === 'tr' ? o.tr : o.en}` })),
      onPick: (v) => pickOccupation(v),
      onClear: segmentOf(me) ? () => pickOccupation(null) : undefined,
    };
  } else if (picker === 'university') {
    sheet = {
      title: t.pickUniversity,
      note: t.universityNote,
      placeholder: t.searchUniversity,
      selected: me.university,
      getOptions: (q) => [
        ...searchUniversities(q).map((u) => ({ value: u, label: u })),
        { value: UNIVERSITY_OTHER, label: t.universityOther },
      ],
      onPick: (v) => {
        onMeChange({ ...me, university: v });
        setPicker(null);
      },
      onClear: me.university
        ? () => {
            const next = { ...me };
            delete next.university;
            onMeChange(next);
            setPicker(null);
          }
        : undefined,
    };
  } else if (picker === 'country') {
    sheet = {
      title: t.pickCountry,
      placeholder: t.searchCountry,
      selected: profile.country,
      getOptions: filterBy(countryOptions(lang)),
      onPick: (v) => {
        onProfileChange({ ...profile, country: v });
        setPicker(null);
      },
    };
  } else if (picker === 'city') {
    sheet = {
      title: t.pickCity,
      placeholder: t.searchCity,
      selected: profile.city,
      // 1.6.9s: en çok seçilen iller listenin başında
      getOptions: filterBy([...POPULAR_CITIES.filter((c) => cities.includes(c)), ...cities.filter((c) => !POPULAR_CITIES.includes(c))].map((c) => ({ value: c, label: c }))),
      onPick: (v) => {
        onProfileChange({ ...profile, city: v });
        setPicker(null);
      },
      onClear: profile.city
        ? () => {
            const next = { ...profile };
            delete next.city;
            onProfileChange(next);
            setPicker(null);
          }
        : undefined,
    };
  } else if (picker === 'age') {
    sheet = {
      title: t.pickAge,
      selected: profile.age,
      getOptions: () => ageRanges.map((a) => ({ value: a, label: a })),
      onPick: (v) => {
        onProfileChange({ ...profile, age: v });
        setPicker(null);
      },
      onClear: profile.age
        ? () => {
            const next = { ...profile };
            delete next.age;
            onProfileChange(next);
            setPicker(null);
          }
        : undefined,
    };
  } else if (picker === 'gender') {
    sheet = {
      title: t.pickGender,
      selected: profile.gender,
      getOptions: () => GENDER_VALUES.map((g) => ({ value: g, label: genderLabel(g, lang) })),
      onPick: (v) => {
        onProfileChange({ ...profile, gender: v });
        setPicker(null);
      },
      onClear: profile.gender
        ? () => {
            const next = { ...profile };
            delete next.gender;
            onProfileChange(next);
            setPicker(null);
          }
        : undefined,
    };
  }

  const openPicker = (p: PickerId) => {
    tap(true);
    if (p === 'university') {
      setSchoolOpen(true);
      return;
    }
    setPicker(p);
  };

  const rows: { id: PickerId; icon: keyof typeof Ionicons.glyphMap; label: string; value: string }[] = [
    { id: 'occupation', icon: 'briefcase-outline', label: t.occupation, value: segmentLabel(segmentOf(me), lang) },
    ...(isStudent
      ? [{ id: 'university' as const, icon: 'school-outline' as const, label: t.university, value: universityLabel(me.university) }]
      : []),
    { id: 'country', icon: 'earth-outline', label: t.country, value: countryLabel(profile.country, lang) },
    ...(showCity ? [{ id: 'city' as const, icon: 'location-outline' as const, label: t.city, value: profile.city ?? '' }] : []),
    { id: 'age', icon: 'person-outline', label: t.age, value: profile.age ?? '' },
    { id: 'gender', icon: 'male-female-outline', label: t.gender, value: genderLabel(profile.gender, lang) },
  ];

  const name = me.displayName ? cleanDisplayName(me.displayName) : '';

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: topInset + 16, paddingBottom: bottomSpace }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>{t.title}</Text>
        {/* 1.5.2: Kampüs Ligi kartı (sadece okulunu seçen öğrencilerde) */}
        <CampusLeagueCard me={me} lang={lang === 'en' ? 'en' : 'tr'} />
        <View style={styles.privacyCard} accessibilityRole="text">
          <View style={styles.privacyIcon}>
            <Ionicons name="shield-checkmark" size={20} color={ACCENT} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.privacyTitle}>{t.privacyTitle}</Text>
            <Text style={styles.privacyText}>{t.privacyNote}</Text>
          </View>
        </View>

        {/* Görünen ad */}
        <Pressable
          style={styles.idCard}
          onPress={() => {
            tap();
            setNameOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={t.editName}
        >
          {/* 1.6.6a: avatara dokun → Avatar oluşturucu */}
          <Pressable
            onPress={() => {
              tap();
              setAvatarOpen(true);
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={lang === 'en' ? 'Edit avatar' : 'Avatarını düzenle'}
          >
            {myAv ? (
              <AvatarArt cfg={myAv} size={52} />
            ) : (
              <View style={styles.avatar}>
                {name ? <Text style={styles.avatarText}>{nameInitial(name)}</Text> : <Ionicons name="person" size={24} color={ACCENT} />}
              </View>
            )}
            <View style={styles.avEdit}>
              <Text style={{ fontSize: 10 }}>{myAv ? '✏️' : '✨'}</Text>
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.name, !name && styles.namePlaceholder]} numberOfLines={1}>
              {name || t.namePlaceholder}
            </Text>
            <Text style={styles.nameHint}>{name ? t.nameHint : t.nameEmptyHint}</Text>
          </View>
          <View style={styles.editBtn}>
            <Ionicons name="pencil" size={17} color={INK} />
          </View>
        </Pressable>

        {/* Meslek, üniversite ve karşılaştırma bilgileri */}
        <View style={styles.listCard}>
          {rows.map((r, i) => (
            <Pressable
              key={r.id}
              style={[styles.row, i < rows.length - 1 && styles.rowLine]}
              onPress={() => openPicker(r.id)}
              accessibilityRole="button"
              accessibilityLabel={`${r.label}${r.value ? ', ' + r.value : ''}`}
            >
              <Ionicons name={r.icon} size={20} color={SOFT} />
              <Text style={styles.rowLabelFixed} numberOfLines={1}>
                {r.label}
              </Text>
              <Text style={[styles.rowValue, styles.rowValueFlex, !r.value && styles.rowChoose]} numberOfLines={1}>
                {r.value || t.choose}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={CHEVRON} />
            </Pressable>
          ))}
        </View>

        {/* 1.6.9q: şehrini / durumunu arkadaşlarına göster (varsayılan kapalı) */}
        {FRIENDS_TAB_ENABLED && friendsSetup ? <ShareToggles lang={lang} profileCityValue={profile.city ?? null} segment={segmentOf(me)} /> : null}

        {/* Ruh hali paylaşımı (arkadaşlar özelliği açıkken) */}
        {FRIENDS_TAB_ENABLED ? (
          <View style={styles.toggleCard}>
            <Ionicons name="lock-closed-outline" size={20} color={SOFT} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.rowLabel}>{t.moodShare}</Text>
              <Text style={styles.toggleSub}>{t.moodShareSub}</Text>
            </View>
            <Switch
              value={!!me.moodShare}
              onValueChange={(v) => {
                tap(true);
                onMeChange({ ...me, moodShare: v });
              }}
              trackColor={{ true: ACCENT, false: '#D5D7DE' }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#D5D7DE"
            />
          </View>
        ) : null}

        {/* Seri */}
        <View style={styles.streakCard}>
          <Ionicons name="flame" size={24} color={streak.count >= 1 ? '#FDBA74' : 'rgba(255,255,255,0.45)'} />
          <View style={{ flex: 1 }}>
            <Text style={styles.streakTitle}>{streak.count >= 1 ? t.streak(streak.count) : t.noStreak}</Text>
            <Text style={styles.streakSub}>
              {streak.count === 0 ? t.streakStart : streak.doneToday ? t.streakDone : t.streakPending}
            </Text>
          </View>
        </View>

        {/* 1.6.9l: haftalık an karnesi + son 3 anın */}
        {/* 1.6.9n: başkalarının sende gördüğü + an tipin */}
        {/* 1.6.9u: öneri kartı */}
        <IdeaCard lang={lang} />
        <ImpressionCard lang={lang} />
        <AnTypeCard lang={lang} />
        {weekHistory ? <WeekCard history={weekHistory} lang={lang} /> : null}

        {/* 1.6.9h: Rozetler (Mesajlar'ın dibinden buraya taşındı, her zaman görünür) */}
        {onOpenBadges ? (
          <Pressable
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onOpenBadges();
            }}
            style={({ pressed }) => [styles.badgeCard, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={{ fontSize: 26 }}>🏅</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.badgeTitle}>{lang === 'tr' ? `Rozetlerim · ${badgeN}/${BADGES.length}` : `My badges · ${badgeN}/${BADGES.length}`}</Text>
              <Text style={styles.badgeSub}>
                {badgeN === 0
                  ? lang === 'tr'
                    ? 'İlk rozetin seni bekliyor. Neler var, bak'
                    : 'Your first badge is waiting. Take a look'
                  : lang === 'tr'
                    ? 'Kazandıkların ve sıradaki rozet'
                    : 'What you earned and what is next'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#9D174D" />
          </Pressable>
        ) : null}

        {/* Uygulamayı paylaş */}
        <View style={styles.shareCard}>
          <Text style={styles.shareTitle}>{t.shareTitle}</Text>
          <Text style={styles.shareSub}>{t.shareSub}</Text>
          <Pressable
            style={({ pressed }) => [styles.shareBtn, pressed && { opacity: 0.85 }]}
            onPress={() => {
              tap();
              track('app_share', { from: 'me' });
              Share.share({ message: t.shareMessage }).catch(() => {});
            }}
            accessibilityRole="button"
          >
            <Ionicons name="share-outline" size={18} color={ACCENT} />
            <Text style={styles.shareBtnText}>{t.shareBtn}</Text>
          </Pressable>
        </View>

        {/* Bildirimler */}
        <Text style={styles.sectionTitle}>{t.notifications}</Text>
        <View style={styles.listCard}>
          <View style={[styles.row, styles.rowLine]}>
            <Ionicons name="time-outline" size={20} color={SOFT} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.notifLabel}>{t.dailyMoment}</Text>
              <Text style={styles.toggleSub}>{t.dailyMomentSub}</Text>
            </View>
            <Switch
              value={dailyMomentOn}
              onValueChange={(v) => {
                tap(true);
                onDailyMomentChange(v);
              }}
              trackColor={{ true: ACCENT, false: '#D5D7DE' }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#D5D7DE"
            />
          </View>
        </View>
        <Text style={styles.quietNote}>{t.quiet}</Text>

        {/* Ayarlar */}
        <Text style={styles.sectionTitle}>{t.settings}</Text>
        <View style={styles.listCard}>
          <View style={[styles.row, styles.rowLine]}>
            <Ionicons name="language-outline" size={20} color={SOFT} />
            <Text style={styles.rowLabel}>{t.language}</Text>
            <View style={styles.langSwitch}>
              {(['tr', 'en'] as Lang[]).map((l) => (
                <Pressable
                  key={l}
                  onPress={() => onLangChange(l)}
                  style={[styles.langPill, lang === l && styles.langPillOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: lang === l }}
                  hitSlop={4}
                >
                  <Text style={[styles.langText, lang === l && styles.langTextOn]}>
                    {l === 'tr' ? 'Türkçe' : 'English'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Pressable
            style={[styles.row, styles.rowLine]}
            onPress={() => Linking.openURL(TERMS_URLS[lang]).catch(() => {})}
            accessibilityRole="link"
          >
            <Ionicons name="document-text-outline" size={20} color={SOFT} />
            <Text style={styles.rowLabel}>{t.terms}</Text>
            <Ionicons name="open-outline" size={16} color={CHEVRON} />
          </Pressable>
          {/* 1.6.8d: hava: şehir değiştir / aç / kapat */}
          <Pressable
            style={[styles.row, styles.rowLine]}
            onPress={() => {
              tap();
              setCityOpen(true);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="partly-sunny-outline" size={20} color={SOFT} />
            <Text style={styles.rowLabel}>{lang === 'tr' ? 'Hava' : 'Weather'}</Text>
            <Text style={styles.rowChoose}>
              {wCity === 'off' ? (lang === 'tr' ? 'Kapalı' : 'Off') : wCityName ?? (lang === 'tr' ? 'Şehir seç' : 'Pick city')}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={CHEVRON} />
          </Pressable>
          {/* 1.6.8a: hava, dizi/film gibi açık veri kaynakları */}
          <Pressable
            style={[styles.row, styles.rowLine]}
            onPress={() => {
              tap();
              setSourcesOpen(true);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="information-circle-outline" size={20} color={SOFT} />
            <Text style={styles.rowLabel}>{lang === 'tr' ? 'Veri kaynakları' : 'Data sources'}</Text>
            <Ionicons name="chevron-forward" size={16} color={CHEVRON} />
          </Pressable>
          <Pressable
            style={[styles.row, canReset && styles.rowLine]}
            onPress={() => Linking.openURL(privacyUrl).catch(() => {})}
            accessibilityRole="link"
          >
            <Ionicons name="shield-checkmark-outline" size={20} color={SOFT} />
            <Text style={styles.rowLabel}>{t.privacy}</Text>
            <Ionicons name="open-outline" size={16} color={CHEVRON} />
          </Pressable>
          {canReset ? (
            <Pressable
              style={styles.row}
              onPress={() => {
                tap();
                setResetOpen(true);
              }}
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={20} color={DANGER} />
              <Text style={[styles.rowLabel, { color: DANGER }]}>{t.reset}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      {/* Kaydırınca içerik saatin ve pilin altına girmesin */}
      <View style={[styles.statusShade, { height: topInset }]} pointerEvents="none" />

      <PickerSheet
        visible={!!sheet}
        title={sheet?.title ?? ''}
        note={sheet?.note}
        placeholder={sheet?.placeholder}
        selected={sheet?.selected}
        getOptions={sheet?.getOptions ?? (() => [])}
        onPick={(v) => {
          tap(true);
          sheet?.onPick(v);
        }}
        onClear={
          sheet?.onClear
            ? () => {
                tap(true);
                sheet?.onClear?.();
              }
            : undefined
        }
        clearLabel={t.clear}
        emptyText={picker === 'university' ? t.noResult : undefined}
        onClose={() => setPicker(null)}
        key={picker ?? 'none'}
      />

      {schoolOpen ? <CampusSchoolPicker lang={lang} onClose={() => setSchoolOpen(false)} /> : null}

      <ResetDialog
        visible={resetOpen}
        lang={lang}
        friendsSetup={friendsSetup}
        onCancel={() => setResetOpen(false)}
        onConfirm={(deleteFriends) => {
          setResetOpen(false);
          onReset(deleteFriends);
        }}
      />

      <DataSourcesSheet visible={sourcesOpen} lang={lang} onClose={() => setSourcesOpen(false)} />
      <CityPicker
        visible={cityOpen}
        lang={lang}
        current={wCity}
        onPick={(k) => {
          setCityOpen(false);
          setWeatherCity(k);
        }}
        onOff={() => {
          setCityOpen(false);
          setWeatherCity('off');
        }}
        onClose={() => setCityOpen(false)}
      />
      <NameEditor
        visible={nameOpen}
        lang={lang}
        initial={name}
        onCancel={() => setNameOpen(false)}
        onSave={(v) => {
          tap();
          onMeChange({ ...me, displayName: v });
          setNameOpen(false);
        }}
      />
      <AvatarBuilder
        visible={avatarOpen}
        lang={lang}
        source="me"
        onClose={() => {
          setAvatarOpen(false);
          loadAvatars(true);
        }}
      />
    </View>
  );
}

// ---- Alttan açılan seçim paneli ----
function PickerSheet({
  visible,
  title,
  note,
  placeholder,
  selected,
  getOptions,
  onPick,
  onClear,
  clearLabel,
  emptyText,
  onClose,
}: {
  visible: boolean;
  title: string;
  note?: string;
  placeholder?: string;
  selected?: string;
  getOptions: (q: string) => PickOption[];
  onPick: (v: string) => void;
  onClear?: () => void;
  clearLabel: string;
  emptyText?: string;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const options = getOptions(q);
  const searchable = !!placeholder;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={styles.sheetWrap} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Kapat" />
        <View style={[styles.sheet, searchable ? { height: '78%' } : { maxHeight: '78%' }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn} accessibilityRole="button">
              <Ionicons name="close" size={20} color={INK} />
            </Pressable>
          </View>
          {note ? <Text style={styles.sheetNote}>{note}</Text> : null}
          {searchable ? (
            <View style={styles.searchBox}>
              <Ionicons name="search" size={17} color={MUTED} />
              <TextInput
                style={styles.searchInput}
                placeholder={placeholder}
                placeholderTextColor="#9A9EA8"
                value={q}
                onChangeText={setQ}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
            </View>
          ) : null}
          <FlatList
            data={options}
            keyExtractor={(o) => o.value}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            renderItem={({ item }) => {
              const on = item.value === selected;
              return (
                <Pressable style={styles.option} onPress={() => onPick(item.value)} accessibilityState={{ selected: on }}>
                  <Text style={[styles.optionText, on && styles.optionTextOn]}>{item.label}</Text>
                  {on ? <Ionicons name="checkmark" size={20} color={ACCENT} /> : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={emptyText ? <Text style={styles.emptyText}>{emptyText}</Text> : null}
            ListFooterComponent={
              onClear ? (
                <Pressable style={styles.option} onPress={onClear}>
                  <Text style={[styles.optionText, { color: DANGER }]}>{clearLabel}</Text>
                </Pressable>
              ) : null
            }
            contentContainerStyle={{ paddingBottom: 28 }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---- Sıfırlama onayı (arkadaşı olanlara ayrı seçim) ----
function ResetDialog({
  visible,
  lang,
  friendsSetup,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  lang: Lang;
  friendsSetup: boolean;
  onCancel: () => void;
  onConfirm: (deleteFriends: boolean) => void;
}) {
  const t = T[lang];
  const [drop, setDrop] = useState(false);

  const choice = (on: boolean, title: string, sub: string, onPress: () => void) => (
    <Pressable
      style={[styles.choice, on && styles.choiceOn]}
      onPress={() => {
        tap(true);
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
    >
      <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.toggleSub}>{sub}</Text>
      </View>
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
      onShow={() => setDrop(false)}
    >
      <View style={styles.dialogWrap}>
        <Pressable style={styles.backdrop} onPress={onCancel} />
        <View style={styles.dialog}>
          <View style={styles.trashIcon}>
            <Ionicons name="trash-outline" size={22} color={DANGER} />
          </View>
          <Text style={styles.sheetTitle}>{friendsSetup ? t.resetTitleFriends : t.resetTitle}</Text>
          <Text style={styles.dialogSub}>{friendsSetup ? t.resetTextFriends : t.resetText}</Text>
          {friendsSetup ? (
            <View style={{ gap: 10, marginTop: 4 }}>
              {choice(!drop, t.keepFriends, t.keepFriendsSub, () => setDrop(false))}
              {choice(drop, t.dropFriends, t.dropFriendsSub, () => setDrop(true))}
            </View>
          ) : null}
          <View style={styles.dialogButtons}>
            <Pressable style={styles.ghostBtn} onPress={onCancel}>
              <Text style={styles.ghostText}>{t.cancel}</Text>
            </Pressable>
            <Pressable style={[styles.primaryBtn, { backgroundColor: '#B3261E' }]} onPress={() => onConfirm(drop)}>
              <Text style={styles.primaryText}>{t.delete}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---- Görünen ad düzenleme ----
function NameEditor({
  visible,
  lang,
  initial,
  onCancel,
  onSave,
}: {
  visible: boolean;
  lang: Lang;
  initial: string;
  onCancel: () => void;
  onSave: (v: string) => void;
}) {
  const t = T[lang];
  const [value, setValue] = useState(initial);
  const [error, setError] = useState('');
  const [left, setLeft] = useState<number | null>(null); // 1.6.7d: kalan ad değiştirme hakkı (toplam 3)
  const changed = !!initial && cleanDisplayName(value) !== cleanDisplayName(initial);

  const len = nameLength(cleanDisplayName(value));

  function save() {
    const c = checkDisplayName(value);
    if (c !== 'ok') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(nameError(c, lang));
      return;
    }
    if (changed && left === 0) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      setError(lang === 'tr' ? 'Ad değiştirme hakkın bitti (en fazla 3 kez).' : 'You’ve used all 3 name changes.');
      return;
    }
    onSave(cleanDisplayName(value));
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
      onShow={() => {
        setValue(initial);
        setError('');
        setLeft(null);
        if (initial) nameChangesLeft().then(setLeft).catch(() => {});
      }}
    >
      <KeyboardAvoidingView style={styles.dialogWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onCancel} />
        <View style={styles.dialog}>
          <Text style={styles.sheetTitle}>{t.nameTitle}</Text>
          <Text style={styles.dialogSub}>{t.nameSub}</Text>
          <View style={[styles.nameInputBox, !!error && styles.nameInputError]}>
            <TextInput
              style={styles.nameInput}
              value={value}
              onChangeText={(v) => {
                setValue(v);
                if (error) setError('');
              }}
              placeholder={t.nameInput}
              placeholderTextColor="#9A9EA8"
              autoFocus
              autoCorrect={false}
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={save}
            />
            <Text style={[styles.counter, len > NAME_MAX && { color: DANGER }]}>
              {len}/{NAME_MAX}
            </Text>
          </View>
          {changed && left !== null && !error ? (
            <Text style={styles.leftNote}>
              {lang === 'tr'
                ? left > 0
                  ? `Adını ${left} kez daha değiştirebilirsin.`
                  : 'Ad değiştirme hakkın bitti.'
                : left > 0
                  ? `You can change your name ${left} more time${left === 1 ? '' : 's'}.`
                  : 'No name changes left.'}
            </Text>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.dialogButtons}>
            <Pressable style={styles.ghostBtn} onPress={onCancel}>
              <Text style={styles.ghostText}>{t.cancel}</Text>
            </Pressable>
            <Pressable style={styles.primaryBtn} onPress={save}>
              <Text style={styles.primaryText}>{t.save}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  content: { paddingHorizontal: 20, gap: 16 },
  title: { fontFamily: F.bold, fontSize: 28, color: INK, letterSpacing: -0.3 },
  statusShade: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: BG },
  privacyCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#EEF0FF',
    borderWidth: 1,
    borderColor: '#D9DDFB',
    borderRadius: 18,
    padding: 14,
    marginTop: -4,
  },
  privacyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyTitle: { fontFamily: F.bold, fontSize: 14, color: '#262A8A' },
  privacyText: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: '#3D4160' },

  idCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ACCENT_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: F.bold, fontSize: 23, color: ACCENT },
  avEdit: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#EEEFF2' },
  name: { fontFamily: F.bold, fontSize: 18, color: INK },
  namePlaceholder: { color: ACCENT },
  nameHint: { fontFamily: F.regular, fontSize: 13, lineHeight: 17, color: SOFT },
  editBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F0F1F4',
    alignItems: 'center',
    justifyContent: 'center',
  },

  listCard: { backgroundColor: '#FFFFFF', borderRadius: 22, paddingHorizontal: 18, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, minHeight: 52 },
  rowLine: { borderBottomWidth: 1, borderBottomColor: LINE },
  rowLabel: { flex: 1, fontFamily: F.regular, fontSize: 15, color: INK },
  rowLabelFixed: { flexShrink: 0, fontFamily: F.regular, fontSize: 15, color: INK }, // 1.5.4 (26): uzun değer etiketi bölmesin
  rowValue: { maxWidth: '55%', fontFamily: F.regular, fontSize: 14, color: SOFT, textAlign: 'right' },
  rowValueFlex: { flex: 1, maxWidth: undefined },
  rowChoose: { color: ACCENT, fontFamily: F.medium },

  toggleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleSub: { fontFamily: F.regular, fontSize: 12, color: MUTED },
  notifLabel: { fontFamily: F.regular, fontSize: 15, color: INK },
  quietNote: { fontFamily: F.regular, fontSize: 12, color: MUTED, marginTop: -8, marginLeft: 4 },

  streakCard: {
    backgroundColor: NAVY,
    borderRadius: 22,
    paddingVertical: 16,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streakTitle: { fontFamily: F.bold, fontSize: 16, color: '#FFFFFF' },
  badgeCard: { backgroundColor: '#FCE7F3', borderRadius: 22, paddingVertical: 14, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: '#FBCFE8' },
  badgeTitle: { fontFamily: F.bold, fontSize: 16, color: '#831843' },
  badgeSub: { fontFamily: F.regular, fontSize: 12, color: '#9D174D', marginTop: 1 },
  streakSub: { fontFamily: F.regular, fontSize: 12, color: '#C9D3EE', marginTop: 1 },

  sectionTitle: { fontFamily: F.bold, fontSize: 15, color: MUTED, marginTop: 4, marginBottom: -6, marginLeft: 4 },
  shareCard: { backgroundColor: ACCENT, borderRadius: 22, padding: 18, gap: 6 },
  shareTitle: { fontFamily: F.bold, fontSize: 17, color: '#FFFFFF' },
  shareSub: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: '#DCE1FF' },
  shareBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    minHeight: 46,
  },
  shareBtnText: { fontFamily: F.bold, fontSize: 15, color: ACCENT },
  langSwitch: { flexDirection: 'row', backgroundColor: '#F0F1F4', borderRadius: 999, padding: 3 },
  langPill: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999 },
  langPillOn: { backgroundColor: '#FFFFFF' },
  langText: { fontFamily: F.medium, fontSize: 13, color: MUTED },
  langTextOn: { fontFamily: F.bold, color: INK },

  // Seçim paneli
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,14,28,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: '#D9DBE1', marginBottom: 10 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitle: { flex: 1, fontFamily: F.bold, fontSize: 19, color: INK },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F0F1F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetNote: { fontFamily: F.regular, fontSize: 13, color: MUTED, marginTop: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F4F5F7',
    borderRadius: 14,
    paddingHorizontal: 12,
    marginTop: 14,
    marginBottom: 4,
  },
  searchInput: { flex: 1, fontFamily: F.regular, fontSize: 15, color: INK, paddingVertical: 11 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: LINE,
    gap: 12,
  },
  optionText: { flex: 1, fontFamily: F.regular, fontSize: 15, color: INK },
  optionTextOn: { fontFamily: F.bold, color: ACCENT },
  emptyText: { fontFamily: F.regular, fontSize: 14, color: MUTED, paddingVertical: 18, lineHeight: 20 },

  // Ad düzenleme penceresi
  dialogWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  dialog: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 22, gap: 10 },
  dialogSub: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: SOFT },
  nameInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E1E3E9',
    borderRadius: 14,
    paddingHorizontal: 14,
    marginTop: 6,
  },
  nameInputError: { borderColor: DANGER },
  nameInput: { flex: 1, fontFamily: F.medium, fontSize: 17, color: INK, paddingVertical: 12 },
  counter: { fontFamily: F.medium, fontSize: 12, color: MUTED },
  error: { fontFamily: F.medium, fontSize: 13, color: DANGER },
  leftNote: { fontFamily: F.medium, fontSize: 13, color: '#4F46E5' },
  dialogButtons: { flexDirection: 'row', gap: 10, marginTop: 8 },
  ghostBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#F0F1F4',
    alignItems: 'center',
  },
  ghostText: { fontFamily: F.bold, fontSize: 15, color: INK },
  primaryBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: ACCENT, alignItems: 'center' },
  primaryText: { fontFamily: F.bold, fontSize: 15, color: '#FFFFFF' },
  trashIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FDECEA', alignItems: 'center', justifyContent: 'center' },
  choice: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    borderWidth: 1.5,
    borderColor: '#E1E3E9',
    borderRadius: 16,
    padding: 14,
  },
  choiceOn: { borderColor: ACCENT },
  choiceTitle: { fontFamily: F.bold, fontSize: 15, color: INK },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#B9BCC6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  radioOn: { borderColor: ACCENT },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: ACCENT },
});
