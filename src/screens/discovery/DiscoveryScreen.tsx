import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  PanResponder,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate,
  Extrapolation,
  runOnJS,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { C } from '../../constants/colors';
import { Profile } from '../../types';
import { Tag, VeiledAvatar, RealAvatar, Sq } from '../../components/atoms';
import { getCodename } from '../../utils/codename';
import { useMatchStore } from '../../store/useMatchStore';
import { MainTabParamList } from '../../navigation/MainTabNavigator';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { captureException } from '../../lib/sentry';
import { getDiscoveryFeed, type DiscoveryProfile } from '../../api/profiles';
import { swipe, requestReveal } from '../../api/matches';
import { getCurrentUser } from '../../api/auth';

const { width: SCREEN_W } = Dimensions.get('window');
const THRESHOLD = 85;

const TIER_MAP: Record<string, { label: string; color: string }> = {
  velvet:   { label: 'Velvet Black', color: C.gold },
  obsidian: { label: 'Obsidian',     color: '#A0A0C0' },
  onyx:     { label: 'Onyx',         color: '#707088' },
  pearl:    { label: 'Pearl',        color: C.ghost },
};

const FILTERS = ['All', 'Discreet', 'Acquaintance', 'Veiled', 'Verified', 'Nearby'];

function toUIProfile(p: DiscoveryProfile, index: number): Profile {
  return {
    id: index,
    dbId: p.id,
    age: p.age ?? 0,
    city: p.city ?? '',
    mode: p.mode as Profile['mode'],
    tier: p.tier as Profile['tier'],
    accentColor: C.blush,
    gradient: '',
    lifestyle: (p.lifestyle_tier ?? 1) as Profile['lifestyle'],
    verified: p.is_verified,
    hasVoice: !!p.voice_intro_url,
    isVeiled: p.veil_enabled,
    revealState: 'none',
    prompts: p.prompts.map((pr) => ({ q: pr.question, a: pr.answer })),
    commStyle: p.comm_style ?? '',
    openTo: p.openTo,
  };
}

const MOCK_PROFILES: Profile[] = [
  {
    id: 0, age: 31, city: 'Bandra, Mumbai', mode: 'discreet', tier: 'obsidian',
    accentColor: C.blush, gradient: '', lifestyle: 3, verified: true, hasVoice: true,
    isVeiled: true, revealState: 'none', commStyle: 'Slow burn',
    openTo: ['Deep conversation', 'Weekend escapes', 'Emotional connection'],
    prompts: [
      { q: 'I unwind by…', a: 'Long drives after midnight with no destination in mind.' },
      { q: 'What I value most…', a: "Silence that doesn't feel awkward. Rare thing." },
    ],
  },
  {
    id: 1, age: 44, city: 'Lutyens, Delhi', mode: 'acquaintance', tier: 'velvet',
    accentColor: C.gold, gradient: '', lifestyle: 4, verified: true, hasVoice: false,
    isVeiled: false, revealState: 'revealed', realName: 'Arjun M.', commStyle: 'Direct',
    openTo: ['Gifting', 'Travel', 'Mentorship'],
    prompts: [
      { q: 'My ideal evening…', a: 'Private table, single malt, no phones.' },
    ],
  },
  {
    id: 2, age: 28, city: 'Koramangala, Bangalore', mode: 'acquaintance', tier: 'onyx',
    accentColor: '#7FB5A0', gradient: '', lifestyle: 3, verified: false, hasVoice: true,
    isVeiled: true, revealState: 'none', commStyle: 'Playful',
    openTo: ['Experiences', 'Mentorship', 'Discretion first'],
    prompts: [
      { q: 'Selective about…', a: 'Energy. I can tell in the first five minutes.' },
    ],
  },
  {
    id: 3, age: 36, city: 'Juhu, Mumbai', mode: 'discreet', tier: 'velvet',
    accentColor: '#9B8FE0', gradient: '', lifestyle: 4, verified: true, hasVoice: false,
    isVeiled: true, revealState: 'none', commStyle: 'Intense',
    openTo: ['Art', 'Philosophy', 'Slow mornings'],
    prompts: [
      { q: 'My perfect day…', a: 'Starts with rain and ends with honesty.' },
    ],
  },
  {
    id: 4, age: 29, city: 'Indiranagar, Bangalore', mode: 'acquaintance', tier: 'pearl',
    accentColor: '#7FB5A0', gradient: '', lifestyle: 2, verified: false, hasVoice: true,
    isVeiled: false, revealState: 'revealed', realName: 'Priya K.', commStyle: 'Warm',
    openTo: ['Deep conversation', 'Experiences', 'Fitness'],
    prompts: [
      { q: 'I notice…', a: 'How people treat strangers. Says everything.' },
    ],
  },
];

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Discover'>,
  NativeStackScreenProps<RootStackParamList>
>;

export const DiscoveryScreen: React.FC<Props> = ({
  navigation,
}) => {
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [dbProfiles, setDbProfiles] = useState<DiscoveryProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [idx, setIdx] = useState(0);
  const [filter, setFilter] = useState('All');
  const [ghost, setGhost] = useState(false);
  const [activePrompt, setActivePrompt] = useState(0);
  const [matchProfile, setMatchProfile] = useState<Profile | null>(null);
  const [matchedId, setMatchedId] = useState<string | undefined>(undefined);
  const [showRevealModal, setShowRevealModal] = useState(false);
  const [revealSent, setRevealSent] = useState(false);
  const [myUserId, setMyUserId] = useState('');

  const addMatch = useMatchStore((s) => s.addMatch);

  // ── Load feed ───────────────────────────────────────────────
  useEffect(() => {
    getCurrentUser()
      .then((user) => {
        setMyUserId(user?.id ?? '');
        return getDiscoveryFeed(50);
      })
      .then((feed) => {
        setDbProfiles(feed);
        setAllProfiles(feed.map((p, i) => toUIProfile(p, i)));
      })
      .catch((err) => {
        captureException(err, { ctx: 'discovery feed' });
        setAllProfiles(MOCK_PROFILES);
      })
      .finally(() => setLoading(false));
  }, []);

  // ── Filter profiles based on active filter ──────────────────
  const profiles = useMemo(() => {
    if (filter === 'All') return allProfiles;
    if (filter === 'Discreet')     return allProfiles.filter((p) => p.mode === 'discreet');
    if (filter === 'Acquaintance') return allProfiles.filter((p) => p.mode === 'acquaintance');
    if (filter === 'Veiled')       return allProfiles.filter((p) => p.isVeiled);
    if (filter === 'Verified')     return allProfiles.filter((p) => p.verified);
    if (filter === 'Nearby')       return allProfiles; // location-based — show all for now
    return allProfiles;
  }, [allProfiles, filter]);

  // Reset idx when filter changes so we start from first matching profile
  useEffect(() => { setIdx(0); setActivePrompt(0); }, [filter]);

  const profile = profiles[idx] ?? null;
  // Find matching dbProfile by dbId
  const dbProfile = useMemo(
    () => dbProfiles.find((p) => p.id === profile?.dbId) ?? null,
    [dbProfiles, profile],
  );
  const codename = profile ? getCodename(profile.id) : '';
  const displayName = profile?.isVeiled ? codename : (profile?.realName ?? codename);
  const tier = profile ? (TIER_MAP[profile.tier] ?? TIER_MAP.pearl) : TIER_MAP.pearl;

  const translateX = useSharedValue(0);
  const startX = useRef(0);
  const isDragging = useRef(false);

  // ── Actions ─────────────────────────────────────────────────
  // Advance to next profile
  const advanceProfile = useCallback(() => {
    setIdx((i) => i + 1);
    setActivePrompt(0);
  }, []);

  // Go back to previous profile (undo)
  const goBack = useCallback(() => {
    setIdx((i) => Math.max(0, i - 1));
    setActivePrompt(0);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const handlePass = useCallback(() => {
    if (!profile) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (dbProfile) {
      swipe(dbProfile.id, 'pass').catch((err) => captureException(err, { ctx: 'swipe' }));
    }
    advanceProfile();
  }, [profile, dbProfile, advanceProfile]);

  const handleConnect = useCallback(() => {
    if (!profile) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // Capture current profile/dbProfile before advancing
    const currentProfile = profile;
    const currentDb = dbProfile;
    // Advance to next card immediately so returning from chat shows fresh profile
    advanceProfile();
    addMatch(currentProfile);
    setMatchProfile(currentProfile);
    setMatchedId(undefined);
    if (currentDb) {
      swipe(currentDb.id, 'like')
        .then((result) => {
          if (result.matched && result.matchId) {
            setMatchedId(result.matchId);
          }
        })
        .catch((err) => captureException(err, { ctx: 'swipe' }));
    }
  }, [profile, dbProfile, addMatch, advanceProfile]);

  const handleSuperLike = useCallback(() => {
    if (!profile) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    const currentProfile = profile;
    const currentDb = dbProfile;
    advanceProfile();
    addMatch(currentProfile);
    setMatchProfile(currentProfile);
    setMatchedId(undefined);
    if (currentDb) {
      swipe(currentDb.id, 'like')
        .then((result) => {
          if (result.matched && result.matchId) setMatchedId(result.matchId);
        })
        .catch((err) => captureException(err, { ctx: 'swipe' }));
    }
  }, [profile, dbProfile, addMatch, advanceProfile]);

  const handleRevealRequest = useCallback(async () => {
    if (!profile || !matchedId) {
      Alert.alert('Reveal unavailable', 'No active match found. Try again after connecting.');
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await requestReveal(matchedId, "I'd like to know who you are.");
      setRevealSent(true);
    } catch (err) {
      Alert.alert('Reveal failed', 'Could not send reveal request. Please try again.');
    }
  }, [profile, matchedId]);

  // Use refs so PanResponder always calls the latest handler
  const handlePassRef = useRef(handlePass);
  const handleConnectRef = useRef(handleConnect);
  useEffect(() => { handlePassRef.current = handlePass; }, [handlePass]);
  useEffect(() => { handleConnectRef.current = handleConnect; }, [handleConnect]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        startX.current = e.nativeEvent.pageX;
        isDragging.current = true;
      },
      onPanResponderMove: (e) => {
        translateX.value = e.nativeEvent.pageX - startX.current;
      },
      onPanResponderRelease: () => {
        isDragging.current = false;
        const val = translateX.value;
        if (val > THRESHOLD) {
          runOnJS(() => handleConnectRef.current())();
        } else if (val < -THRESHOLD) {
          runOnJS(() => handlePassRef.current())();
        }
        translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
      },
    }),
  ).current;

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-150, 0, 150], [-8, 0, 8], Extrapolation.CLAMP);
    return { transform: [{ translateX: translateX.value }, { rotate: `${rotate}deg` }] };
  });

  const likeOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, THRESHOLD], [0, 1], Extrapolation.CLAMP),
  }));
  const passOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-THRESHOLD, 0], [1, 0], Extrapolation.CLAMP),
  }));

  // ── Render ───────────────────────────────────────────────────
  if (loading) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={C.gold} />
      </View>
    );
  }

  if (!profile || profiles.length === 0 || idx >= profiles.length) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center', gap: 16 }]}>
        <Text style={{ fontFamily: 'CormorantGaramond-Light', fontSize: 22, color: C.cream }}>
          {profiles.length === 0 ? `No ${filter === 'All' ? '' : filter + ' '}profiles` : 'All caught up'}
        </Text>
        <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted, textAlign: 'center', lineHeight: 18 }}>
          {filter !== 'All' ? 'Try a different filter' : 'Check back later for new connections'}
        </Text>
        <TouchableOpacity
          onPress={() => {
            if (filter !== 'All') {
              setFilter('All');
            } else {
              setLoading(true);
              setIdx(0);
              getDiscoveryFeed(50)
                .then((feed) => { setDbProfiles(feed); setAllProfiles(feed.map(toUIProfile)); })
                .catch(() => setAllProfiles(MOCK_PROFILES))
                .finally(() => setLoading(false));
            }
          }}
          style={{ paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, backgroundColor: C.goldDim, borderWidth: 1, borderColor: C.borderGold }}
        >
          <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.goldLight }}>
            {filter !== 'All' ? 'Show all' : 'Refresh'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.logo}>VELVET</Text>
          <Text style={styles.locationText}>
            {ghost ? '👻 Ghost · Invisible' : '◎ Mumbai · 24 nearby'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={() => setGhost((g) => !g)}
            style={[
              styles.ghostBtn,
              ghost && { backgroundColor: 'rgba(160,140,220,0.14)', borderColor: 'rgba(160,140,220,0.28)' },
            ]}
          >
            <Text style={{ fontSize: 12, opacity: ghost ? 1 : 0.5 }}>👻</Text>
            <Text style={[styles.ghostLabel, ghost && { color: '#B09CE8' }]}>Ghost</Text>
          </TouchableOpacity>
          <Sq size={38} radius={13} fontSize={15} onPress={() => navigation.navigate('Profile')}>⊞</Sq>
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filtersRow}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[
              styles.filterPill,
              filter === f
                ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                : { backgroundColor: 'transparent', borderColor: C.border },
            ]}
          >
            <Text style={[styles.filterText, { color: filter === f ? C.goldLight : C.muted }]}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Card Stack */}
      <View style={styles.stackContainer}>
        {/* Background ghost cards */}
        {profiles[idx + 1] && (
          <View style={[styles.bgCard, { transform: [{ scaleX: 0.94 }, { translateY: 12 }], opacity: 0.35, backgroundColor: C.surface }]} />
        )}
        {profiles[idx + 1] && (
          <View style={[styles.bgCard, { transform: [{ scaleX: 0.97 }, { translateY: 6 }], opacity: 0.6, backgroundColor: C.elevated }]} />
        )}

        <Animated.View style={[styles.card, cardStyle]} {...panResponder.panHandlers}>
          <Animated.View style={[styles.swipeLabel, styles.swipeLabelLeft, likeOpacity]}>
            <Text style={[styles.swipeLabelText, { color: C.sage, borderColor: C.sage }]}>CONNECT</Text>
          </Animated.View>
          <Animated.View style={[styles.swipeLabel, styles.swipeLabelRight, passOpacity]}>
            <Text style={[styles.swipeLabelText, { color: C.blush, borderColor: C.blush }]}>PASS</Text>
          </Animated.View>

          <View style={styles.cardTopRow}>
            <Tag
              color={profile.mode === 'acquaintance' ? C.goldLight : C.blush}
              bg={profile.mode === 'acquaintance' ? C.goldDim : C.blushDim}
              border={profile.mode === 'acquaintance' ? C.borderGold : C.borderBlush}
            >
              {profile.mode === 'acquaintance' ? '✦ Acquaintance' : '◆ Discreet'}
            </Tag>
            <Text style={[styles.tierLabel, { color: tier.color }]}>◈ {tier.label}</Text>
          </View>

          <View style={styles.avatarSection}>
            {profile.isVeiled
              ? <VeiledAvatar size={110} accent={profile.accentColor} />
              : <RealAvatar size={110} accent={profile.accentColor} />
            }
            <View style={styles.nameRow}>
              <Text style={[styles.profileName, profile.isVeiled && { fontStyle: 'italic' }]}>
                {displayName}
              </Text>
              <Text style={styles.profileAge}>{profile.age}</Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.cityText}>
                ◎ {profile.isVeiled ? profile.city.split(',')[1]?.trim() ?? 'Mumbai' : profile.city}
              </Text>
              <Text style={{ color: profile.accentColor, fontSize: 11, letterSpacing: 2 }}>
                {'◈'.repeat(profile.lifestyle)}
              </Text>
              {profile.hasVoice && <Text style={styles.voiceTag}>♪ Voice</Text>}
            </View>
          </View>

          <View style={styles.openToRow}>
            {profile.openTo.slice(0, 3).map((t) => <Tag key={t}>{t}</Tag>)}
            <Tag color={C.muted} bg="transparent">{profile.commStyle}</Tag>
          </View>

          {profile.prompts.length > 0 && (
            <View style={styles.promptSection}>
              <View style={styles.promptDots}>
                {profile.prompts.map((_, i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={() => setActivePrompt(i)}
                    style={[styles.promptDot, { backgroundColor: i === activePrompt ? profile.accentColor : 'rgba(255,255,255,0.10)' }]}
                  />
                ))}
              </View>
              <View style={styles.promptCard}>
                <Text style={styles.promptQ}>{profile.prompts[activePrompt]?.q}</Text>
                <Text style={styles.promptA}>{profile.prompts[activePrompt]?.a}</Text>
              </View>
            </View>
          )}

          <View style={[
            styles.veilRow,
            { backgroundColor: profile.isVeiled ? C.veil : C.goldDim, borderColor: profile.isVeiled ? C.veilBorder : C.borderGold },
          ]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.veilStatus, { color: profile.isVeiled ? C.veilColor : C.goldLight }]}>
                {profile.isVeiled ? '◎ Veiled Profile' : '✦ Identity Visible'}
              </Text>
              <Text style={styles.veilSub}>
                {profile.isVeiled ? 'Reveals on mutual agreement only' : 'Verified · Photos unlocked'}
              </Text>
            </View>
            {profile.isVeiled && (
              <TouchableOpacity
                onPress={() => { setShowRevealModal(true); setRevealSent(false); }}
                style={styles.revealBtn}
              >
                <Text style={styles.revealBtnText}>Request ›</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Chat is only accessible after a match — no button here */}
        </Animated.View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actions}>
        {/* Pass / Dislike */}
        <Sq size={50} color={C.blush} fontSize={18}
          onPress={handlePass}>✕</Sq>

        {/* Reveal request */}
        <Sq size={42} color="#B09CE8" fontSize={15}
          onPress={() => { setShowRevealModal(true); setRevealSent(false); }}>◎</Sq>

        {/* Super connect (gold star) */}
        <Sq size={62} color={C.gold} glow={C.gold} fontSize={22}
          onPress={handleSuperLike}>✦</Sq>

        {/* Undo — go back to previous profile */}
        <Sq size={42} color="#B0A090" fontSize={16}
          onPress={goBack}>↶</Sq>

        {/* Like / Connect */}
        <Sq size={50} color={C.sage} fontSize={18}
          onPress={handleConnect}>♡</Sq>
      </View>

      {/* Reveal Modal */}
      {showRevealModal && (
        <View style={styles.modal}>
          {!revealSent ? (
            <View style={styles.modalCard}>
              <View style={styles.modalIcon}><Text style={{ fontSize: 22 }}>◎</Text></View>
              <Text style={styles.modalTitle}>Request a Reveal</Text>
              <Text style={styles.modalSub}>
                Send a note to{' '}
                <Text style={{ color: C.veilColor, fontStyle: 'italic' }}>{codename}</Text>
                . Both of you reveal only when it's mutual.
              </Text>
              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={() => setShowRevealModal(false)}
                  style={[styles.modalBtn, { backgroundColor: 'transparent', borderColor: C.border }]}
                >
                  <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleRevealRequest}
                  style={[styles.modalBtn, styles.modalBtnPrimary, { backgroundColor: C.veil + '99', borderColor: C.veilBorder }]}
                >
                  <Text style={{ fontFamily: 'DMSans-Medium', fontSize: 11, color: C.cream, letterSpacing: 0.8 }}>
                    Send quietly
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.modalSuccessWrap}>
              <View style={[styles.modalIcon, { backgroundColor: C.veil, borderColor: C.veilBorder, marginBottom: 16 }]}>
                <Text style={{ fontSize: 26 }}>✦</Text>
              </View>
              <Text style={styles.modalTitle}>Sent, quietly.</Text>
              <Text style={[styles.modalSub, { maxWidth: 240 }]}>
                You'll both reveal simultaneously — only when{' '}
                <Text style={{ color: C.veilColor, fontStyle: 'italic' }}>{codename}</Text> is ready.
              </Text>
              <TouchableOpacity
                onPress={() => setShowRevealModal(false)}
                style={[styles.modalBtn, { backgroundColor: C.goldDim, borderColor: C.borderGold, marginTop: 20 }]}
              >
                <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.goldLight, letterSpacing: 0.8 }}>
                  Back to discovery
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* Match Overlay */}
      {matchProfile && (
        <View style={styles.matchOverlay}>
          <View style={[styles.matchIcon, { shadowColor: C.gold }]}>
            <Text style={{ fontSize: 32 }}>✦</Text>
          </View>
          <Text style={styles.matchTitle}>A Connection</Text>
          <Text style={styles.matchSub}>Mutual interest confirmed</Text>
          <Text style={styles.matchBody}>
            You can chat freely. Messages vanish in 48h.
            {matchProfile.isVeiled ? '\nIdentity remains veiled until mutual reveal.' : ''}
          </Text>
          <View style={styles.matchActions}>
            <TouchableOpacity
              onPress={() => { setMatchProfile(null); setMatchedId(undefined); }}
              style={[styles.matchBtn, { backgroundColor: C.elevated, borderColor: C.border }]}
            >
              <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted }}>Keep browsing</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                const p = matchProfile!;
                const mid = matchedId;
                setMatchProfile(null);
                setMatchedId(undefined);
                navigation.navigate('Chat', { profile: { ...p, dbId: p.dbId }, matchId: mid });
              }}
              style={[styles.matchBtn, { backgroundColor: C.goldDim, borderColor: C.borderGold }]}
            >
              <Text style={{ fontFamily: 'DMSans-Medium', fontSize: 11, color: C.goldLight, letterSpacing: 0.8 }}>
                Open Chat ✦
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 52, paddingHorizontal: 18, paddingBottom: 0, zIndex: 10,
  },
  logo: { fontFamily: 'CormorantGaramond-Light', fontSize: 30, color: C.goldLight, letterSpacing: 4, marginBottom: 2 },
  locationText: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 1.2, textTransform: 'uppercase' },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  ghostBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: C.elevated, borderWidth: 1, borderColor: C.border,
    borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7,
  },
  ghostLabel: { fontFamily: 'DMSans', fontSize: 8, letterSpacing: 1.2, textTransform: 'uppercase', color: C.ghost },
  filtersRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 18, paddingVertical: 12, zIndex: 10 },
  filterPill: { paddingHorizontal: 13, paddingVertical: 5, borderRadius: 99, borderWidth: 1 },
  filterText: { fontFamily: 'DMSans', fontSize: 9, letterSpacing: 0.8 },
  stackContainer: { flex: 1, marginHorizontal: 14, position: 'relative' },
  bgCard: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 26 },
  card: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: 30, backgroundColor: C.surface, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 28 },
    shadowOpacity: 0.75, shadowRadius: 40, elevation: 20,
  },
  swipeLabel: {
    position: 'absolute', top: 0, bottom: 0, zIndex: 10,
    alignItems: 'flex-start', justifyContent: 'flex-start',
    padding: 22, pointerEvents: 'none',
  },
  swipeLabelLeft: { left: 0 },
  swipeLabelRight: { right: 0, alignItems: 'flex-end' },
  swipeLabelText: {
    fontFamily: 'DMSans-Medium', fontSize: 11, letterSpacing: 1.8,
    borderWidth: 2, paddingHorizontal: 13, paddingVertical: 5, borderRadius: 10,
  },
  cardTopRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 16, paddingBottom: 0, zIndex: 5,
  },
  tierLabel: { fontFamily: 'DMSans', fontSize: 8, letterSpacing: 1.4, textTransform: 'uppercase' },
  avatarSection: { alignItems: 'center', paddingHorizontal: 18, paddingTop: 12, zIndex: 5 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 11, marginBottom: 3 },
  profileName: { fontFamily: 'CormorantGaramond', fontSize: 23, color: C.cream, letterSpacing: 0.3 },
  profileAge: { fontFamily: 'DMSans-Light', fontSize: 15, color: C.muted },
  profileMeta: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cityText: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.5 },
  voiceTag: { fontFamily: 'DMSans', fontSize: 9, color: C.muted },
  openToRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, padding: 8, paddingHorizontal: 18, justifyContent: 'center', zIndex: 5 },
  promptSection: { marginHorizontal: 16, marginTop: 9, zIndex: 5 },
  promptDots: { flexDirection: 'row', gap: 5, marginBottom: 6 },
  promptDot: { height: 2, flex: 1, borderRadius: 1 },
  promptCard: {
    padding: 10, paddingHorizontal: 12, borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.03)', borderWidth: 1, borderColor: C.border,
  },
  promptQ: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, marginBottom: 3, letterSpacing: 1.2, textTransform: 'uppercase' },
  promptA: { fontFamily: 'CormorantGaramond-LightItalic', fontSize: 13, color: C.muted, lineHeight: 20 },
  veilRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    margin: 9, marginHorizontal: 16, marginBottom: 16, padding: 9, paddingHorizontal: 12,
    borderRadius: 15, borderWidth: 1, zIndex: 5,
  },
  veilStatus: { fontFamily: 'DMSans', fontSize: 9, marginBottom: 1, letterSpacing: 1.2, textTransform: 'uppercase' },
  veilSub: { fontFamily: 'DMSans', fontSize: 10, color: C.muted },
  revealBtn: {
    paddingHorizontal: 11, paddingVertical: 5, borderRadius: 11,
    backgroundColor: 'rgba(160,140,200,0.15)', borderWidth: 1, borderColor: C.veilBorder,
  },
  revealBtnText: { fontFamily: 'DMSans', fontSize: 9, color: C.veilColor, letterSpacing: 0.9, textTransform: 'uppercase' },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10, zIndex: 10 },
  modal: { ...StyleSheet.absoluteFillObject, zIndex: 200, backgroundColor: 'rgba(5,5,7,0.90)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  modalCard: { width: '100%', backgroundColor: C.elevated, borderRadius: 28, borderWidth: 1, borderColor: C.veilBorder, padding: 24, gap: 16 },
  modalIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: C.veil, borderWidth: 1, borderColor: C.veilBorder, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  modalTitle: { fontFamily: 'CormorantGaramond', fontSize: 22, color: C.cream, textAlign: 'center' },
  modalSub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, lineHeight: 18, textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalBtn: { flex: 1, padding: 13, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  modalBtnPrimary: { flex: 2 },
  modalSuccessWrap: { alignItems: 'center' },
  matchOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 100, backgroundColor: 'rgba(5,5,7,0.92)', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28 },
  matchIcon: { width: 80, height: 80, borderRadius: 28, backgroundColor: C.goldDim, borderWidth: 2, borderColor: C.borderGold, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.4, shadowRadius: 30, elevation: 10 },
  matchTitle: { fontFamily: 'CormorantGaramond-Light', fontSize: 30, color: C.cream, letterSpacing: 0.8 },
  matchSub: { fontFamily: 'DMSans', fontSize: 9, color: C.gold, letterSpacing: 2.2, textTransform: 'uppercase' },
  matchBody: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, textAlign: 'center', lineHeight: 18, maxWidth: 220 },
  matchActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  matchBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
});
