import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  PanResponder,
  ActivityIndicator,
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
import { C } from '../../constants/colors';
import { Profile } from '../../types';
import { Tag, VeiledAvatar, RealAvatar, Sq } from '../../components/atoms';
import { getCodename } from '../../utils/codename';
import { useMatchStore } from '../../store/useMatchStore';
import { MainTabParamList } from '../../navigation/MainTabNavigator';
import { getDiscoveryFeed, type DiscoveryProfile } from '../../api/profiles';
import { swipe, requestReveal } from '../../api/matches';
import { getCurrentUser } from '../../api/auth';

const { width: SCREEN_W } = Dimensions.get('window');
const THRESHOLD = 85;

const TIER_MAP: Record<string, { label: string; color: string }> = {
  velvet: { label: 'Velvet Black', color: C.gold },
  obsidian: { label: 'Obsidian', color: '#A0A0C0' },
  onyx: { label: 'Onyx', color: '#707088' },
  pearl: { label: 'Pearl', color: C.ghost },
};

const FILTERS = ['All', 'Discreet', 'Acquaintance', 'Veiled', 'Verified', 'Nearby'];

// Map DB profile → UI Profile shape so existing components work unchanged
function toUIProfile(p: DiscoveryProfile, index: number): Profile {
  return {
    id: index,                       // UI uses numeric id for codename/key only
    dbId: p.id,                      // real UUID for API calls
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

export const DiscoveryScreen: React.FC<BottomTabScreenProps<MainTabParamList, 'Discover'>> = ({
  navigation,
}) => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [dbProfiles, setDbProfiles] = useState<DiscoveryProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [idx, setIdx] = useState(0);
  const [filter, setFilter] = useState('All');
  const [ghost, setGhost] = useState(false);
  const [activePrompt, setActivePrompt] = useState(0);
  const [matchProfile, setMatchProfile] = useState<Profile | null>(null);
  const [showRevealModal, setShowRevealModal] = useState(false);
  const [revealSent, setRevealSent] = useState(false);
  const [myUserId, setMyUserId] = useState('');

  const addMatch = useMatchStore((s) => s.addMatch);
  const sendRevealRequest = useMatchStore((s) => s.sendRevealRequest);

  // ── Load feed from backend ───────────────────────────────
  useEffect(() => {
    Promise.all([getDiscoveryFeed(50), getCurrentUser()]).then(([feed, user]) => {
      const mapped = feed.map((p, i) => toUIProfile(p, i));
      setDbProfiles(feed);
      setProfiles(mapped);
      setMyUserId(user?.id ?? '');
    }).catch(console.error).finally(() => setLoading(false));
  }, []);

  const profile = profiles[idx % Math.max(profiles.length, 1)];
  const dbProfile = dbProfiles[idx % Math.max(dbProfiles.length, 1)];
  const codename = profile ? getCodename(profile.id) : '';
  const displayName = profile?.isVeiled ? codename : (profile?.realName ?? codename);
  const tier = profile ? (TIER_MAP[profile.tier] ?? TIER_MAP.pearl) : TIER_MAP.pearl;

  const translateX = useSharedValue(0);
  const startX = useRef(0);
  const isDragging = useRef(false);

  const panResponder = PanResponder.create({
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
        runOnJS(handleConnect)();
      } else if (val < -THRESHOLD) {
        runOnJS(handlePass)();
      }
      translateX.value = withSpring(0, { damping: 20, stiffness: 200 });
    },
  });

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(translateX.value, [-150, 0, 150], [-8, 0, 8], Extrapolation.CLAMP);
    return {
      transform: [{ translateX: translateX.value }, { rotate: `${rotate}deg` }],
    };
  });

  const likeOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [0, THRESHOLD], [0, 1], Extrapolation.CLAMP),
  }));
  const passOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-THRESHOLD, 0], [1, 0], Extrapolation.CLAMP),
  }));

  const handleConnect = useCallback(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (!dbProfile) return;
    addMatch(profile);
    setMatchProfile(profile);
    // Fire API in background
    swipe(dbProfile.id, 'like')
      .then((result) => {
        if (result.matched) {
          // Match confirmed by backend
        }
      })
      .catch(console.error);
  }, [dbProfile, profile]);

  const handlePass = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (dbProfile) {
      swipe(dbProfile.id, 'pass').catch(console.error);
    }
    setIdx((i) => i + 1);
    setActivePrompt(0);
  }, [dbProfile]);

  const handleRevealRequest = useCallback(() => {
    if (!dbProfile) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    sendRevealRequest(profile.id, "I'd like to know who you are.");
    // Wire to backend — match ID needed; use first matched match for this profile
    requestReveal(dbProfile.id, "I'd like to know who you are.").catch(console.error);
    setRevealSent(true);
  }, [dbProfile, profile]);

  if (loading) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={C.gold} />
      </View>
    );
  }

  if (!profile || profiles.length === 0) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
        <Text style={{ fontFamily: 'CormorantGaramond-Light', fontSize: 22, color: C.cream }}>
          No more profiles
        </Text>
        <TouchableOpacity onPress={() => { setLoading(true); setIdx(0); getDiscoveryFeed(50).then((feed) => { setDbProfiles(feed); setProfiles(feed.map(toUIProfile)); }).finally(() => setLoading(false)); }}>
          <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.gold }}>Refresh</Text>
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
          <Sq size={38} radius={13} fontSize={15}>⊞</Sq>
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
        <View style={[styles.bgCard, { transform: [{ scaleX: 0.94 }, { translateY: 12 }], opacity: 0.35, backgroundColor: C.surface }]} />
        <View style={[styles.bgCard, { transform: [{ scaleX: 0.97 }, { translateY: 6 }], opacity: 0.6, backgroundColor: C.elevated }]} />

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

          <TouchableOpacity
            onPress={() => (navigation as any).navigate('Chat', { profile, matchId: dbProfile?.id })}
            style={[styles.chatBtn, { borderColor: profile.accentColor + '44', backgroundColor: profile.accentColor + '33' }]}
            activeOpacity={0.8}
          >
            <Text style={styles.chatBtnText}>◎ Open Chat</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actions}>
        {[
          { icon: '✕', color: C.blush, size: 50, onPress: handlePass },
          { icon: '◎', color: '#B09CE8', size: 42, onPress: () => {} },
          { icon: '✦', color: C.gold, size: 62, onPress: handleConnect, glow: C.gold },
          { icon: '↩', color: C.muted, size: 42, onPress: () => {} },
          { icon: '♡', color: C.sage, size: 50, onPress: handleConnect },
        ].map((b, i) => (
          <Sq key={i} size={b.size} onPress={b.onPress} color={b.color} glow={b.glow} fontSize={Math.round(b.size * 0.36)}>
            {b.icon}
          </Sq>
        ))}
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
              onPress={() => { setMatchProfile(null); handlePass(); }}
              style={[styles.matchBtn, { backgroundColor: C.elevated, borderColor: C.border }]}
            >
              <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted }}>Keep browsing</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setMatchProfile(null);
                (navigation as any).navigate('Chat', { profile: matchProfile, matchId: dbProfile?.id });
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
    margin: 9, marginHorizontal: 16, padding: 9, paddingHorizontal: 12,
    borderRadius: 15, borderWidth: 1, zIndex: 5,
  },
  veilStatus: { fontFamily: 'DMSans', fontSize: 9, marginBottom: 1, letterSpacing: 1.2, textTransform: 'uppercase' },
  veilSub: { fontFamily: 'DMSans', fontSize: 10, color: C.muted },
  revealBtn: {
    paddingHorizontal: 11, paddingVertical: 5, borderRadius: 11,
    backgroundColor: 'rgba(160,140,200,0.15)', borderWidth: 1, borderColor: C.veilBorder,
  },
  revealBtnText: { fontFamily: 'DMSans', fontSize: 9, color: C.veilColor, letterSpacing: 0.9, textTransform: 'uppercase' },
  chatBtn: { marginHorizontal: 16, marginBottom: 14, padding: 12, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center', zIndex: 5 },
  chatBtnText: { fontFamily: 'DMSans-Medium', fontSize: 11, color: C.cream, letterSpacing: 0.8 },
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
