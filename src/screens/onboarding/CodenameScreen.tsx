import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
} from 'react-native-reanimated';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { VeiledAvatar } from '../../components/atoms';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';
import { CODENAMES } from '../../constants/codenames';

type Props = NativeStackScreenProps<OnboardingParamList, 'Codename'>;

// Modes:
//   'curated' = pick from preset list (or shuffle)
//   'custom'  = freeform input, validated client-side
type Mode = 'curated' | 'custom';

const MIN_LEN = 3;
const MAX_LEN = 24;
const ALLOWED_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ' \-]+$/;

export const CodenameScreen: React.FC<Props> = ({ navigation }) => {
  const codename = useAuthStore((s) => s.userProfile.codename);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  // Track which preset index is selected. If user had a non-preset codename
  // already (e.g. random init), default to 0 and update store.
  const initialIdx = useMemo(() => {
    const found = CODENAMES.indexOf(codename as any);
    return found >= 0 ? found : 0;
  }, [codename]);

  const [mode, setMode] = useState<Mode>('curated');
  const [idx, setIdx] = useState(initialIdx);
  const [custom, setCustom] = useState('');

  // Sync store on idx change
  useEffect(() => {
    if (mode === 'curated') {
      const next = CODENAMES[idx];
      if (next && next !== codename) updateProfile({ codename: next });
    }
  }, [idx, mode, codename, updateProfile]);

  const glow = useSharedValue(0);
  useEffect(() => {
    glow.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1500 }),
        withTiming(0, { duration: 1500 }),
      ),
      -1,
      false,
    );
  }, []);

  const glowStyle = useAnimatedStyle(() => ({
    shadowOpacity: 0.12 + glow.value * 0.18,
    shadowRadius: 10 + glow.value * 20,
  }));

  // ── Validation for custom mode ─────────────────────────────
  const customTrimmed = custom.trim();
  const customError = useMemo(() => {
    if (mode !== 'custom') return null;
    if (!customTrimmed) return null; // don't error on empty until they tap continue
    if (customTrimmed.length < MIN_LEN)
      return `At least ${MIN_LEN} characters.`;
    if (customTrimmed.length > MAX_LEN)
      return `Keep it under ${MAX_LEN} characters.`;
    if (!ALLOWED_RE.test(customTrimmed))
      return 'Letters, spaces, hyphens, and apostrophes only.';
    return null;
  }, [mode, customTrimmed]);

  const customValid =
    mode === 'custom' && customTrimmed.length >= MIN_LEN && !customError;

  const displayCodename =
    mode === 'curated' ? CODENAMES[idx] : customTrimmed || '—';

  // ── Handlers ───────────────────────────────────────────────
  const cycle = useCallback(
    (delta: 1 | -1) => {
      Haptics.selectionAsync();
      setIdx((i) => (i + delta + CODENAMES.length) % CODENAMES.length);
    },
    [],
  );

  const shuffle = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIdx((i) => {
      let next = i;
      while (next === i && CODENAMES.length > 1)
        next = Math.floor(Math.random() * CODENAMES.length);
      return next;
    });
  }, []);

  const switchMode = useCallback(
    (next: Mode) => {
      Haptics.selectionAsync();
      setMode(next);
      if (next === 'custom') setCustom('');
    },
    [],
  );

  const canContinue = mode === 'curated' || customValid;

  const handleContinue = useCallback(() => {
    if (!canContinue) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (mode === 'custom') {
      updateProfile({ codename: customTrimmed });
    } else {
      updateProfile({ codename: CODENAMES[idx] });
    }
    navigation.navigate('Gender');
  }, [
    canContinue,
    mode,
    customTrimmed,
    idx,
    updateProfile,
    navigation,
  ]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.step}>Step 5 of 10</Text>
        <Text style={styles.heading}>Your identity,{'\n'}veiled.</Text>
        <Text style={styles.sub}>
          Until you choose to reveal yourself, the world will know you only as:
        </Text>

        <Animated.View
          style={[styles.veilCard, glowStyle, { shadowColor: C.veilColor }]}
        >
          <VeiledAvatar size={70} accent={C.veilColor} />
          <Text style={styles.codename} numberOfLines={1}>
            {displayCodename}
          </Text>
          <Text style={styles.veilLabel}>Your veiled identity</Text>
        </Animated.View>

        {/* Segmented mode toggle */}
        <View style={styles.segment}>
          {(
            [
              { key: 'curated', label: 'Curated' },
              { key: 'custom', label: 'Custom' },
            ] as const
          ).map((opt) => (
            <TouchableOpacity
              key={opt.key}
              onPress={() => switchMode(opt.key)}
              style={[
                styles.segmentBtn,
                mode === opt.key && {
                  backgroundColor: C.goldDim,
                  borderColor: C.borderGold,
                },
              ]}
              activeOpacity={0.85}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: mode === opt.key ? C.goldLight : C.muted },
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {mode === 'curated' ? (
          <>
            {/* Cycle controls */}
            <View style={styles.cycleRow}>
              <TouchableOpacity
                onPress={() => cycle(-1)}
                style={styles.cycleBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.cycleArrow}>‹</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={shuffle}
                style={styles.shuffleBtn}
                activeOpacity={0.85}
              >
                <Text style={styles.shuffleText}>Shuffle ✦</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => cycle(1)}
                style={styles.cycleBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.cycleArrow}>›</Text>
              </TouchableOpacity>
            </View>

            {/* Curated chips */}
            <View style={styles.chipWrap}>
              {CODENAMES.map((name, i) => (
                <TouchableOpacity
                  key={name}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setIdx(i);
                  }}
                  style={[
                    styles.chip,
                    i === idx
                      ? { borderColor: C.borderGold, backgroundColor: C.goldDim }
                      : { borderColor: C.border, backgroundColor: 'transparent' },
                  ]}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: i === idx ? C.goldLight : C.muted },
                    ]}
                  >
                    {name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={styles.inputCard}>
              <TextInput
                value={custom}
                onChangeText={setCustom}
                placeholder="Choose a name (e.g. Halcyon)"
                placeholderTextColor="rgba(242,232,216,0.22)"
                autoCapitalize="words"
                autoCorrect={false}
                maxLength={MAX_LEN}
                style={styles.input}
              />
              <Text style={styles.charCount}>
                {customTrimmed.length}/{MAX_LEN}
              </Text>
            </View>
            {customError && (
              <Text style={styles.errorText}>{customError}</Text>
            )}
            <Text style={styles.hintText}>
              Use a single word or short phrase. Letters, spaces, hyphens, and
              apostrophes only. Keep it tasteful — moderation may rename
              offensive choices.
            </Text>
          </>
        )}

        <Text style={styles.note}>
          Generated from your profile essence. Your real name and photo are
          yours to share — on your terms.
        </Text>

        <TouchableOpacity
          onPress={handleContinue}
          disabled={!canContinue}
          style={[
            styles.btn,
            canContinue
              ? { backgroundColor: C.gold }
              : { backgroundColor: C.elevated, borderWidth: 1, borderColor: C.border },
          ]}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.btnText,
              { color: canContinue ? C.obsidian : C.ghost },
            ]}
          >
            {mode === 'custom' && !customValid
              ? 'Choose a codename'
              : 'I love it — continue'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 28, paddingBottom: 48, paddingTop: 56 },
  step: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 12,
  },
  heading: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 32,
    color: C.cream,
    marginBottom: 8,
    lineHeight: 40,
  },
  sub: {
    fontFamily: 'DMSans',
    fontSize: 12,
    color: C.muted,
    marginBottom: 24,
    lineHeight: 20,
  },
  veilCard: {
    padding: 22,
    borderRadius: 24,
    backgroundColor: C.veil,
    borderWidth: 1,
    borderColor: C.veilBorder,
    alignItems: 'center',
    marginBottom: 18,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 20,
    elevation: 8,
  },
  codename: {
    fontFamily: 'CormorantGaramond-LightItalic',
    fontSize: 28,
    color: C.veilColor,
    marginTop: 12,
    marginBottom: 4,
    letterSpacing: 0.5,
    maxWidth: 280,
    textAlign: 'center',
  },
  veilLabel: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: C.elevated,
    borderRadius: 14,
    padding: 4,
    marginBottom: 18,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    alignItems: 'center',
  },
  segmentText: {
    fontFamily: 'DMSans-Medium',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  cycleRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    marginBottom: 14,
  },
  cycleBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cycleArrow: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 28,
    color: C.muted,
    lineHeight: 30,
  },
  shuffleBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: C.veil,
    borderWidth: 1,
    borderColor: C.veilBorder,
    alignItems: 'center',
  },
  shuffleText: {
    fontFamily: 'DMSans-Medium',
    fontSize: 11,
    color: C.veilColor,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 18,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
  },
  chipText: {
    fontFamily: 'DMSans',
    fontSize: 11,
    letterSpacing: 0.4,
  },
  inputCard: {
    backgroundColor: C.elevated,
    borderWidth: 1,
    borderColor: C.borderMid,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    fontFamily: 'CormorantGaramond-LightItalic',
    fontSize: 22,
    color: C.cream,
    letterSpacing: 0.5,
    paddingVertical: 4,
  },
  charCount: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.muted,
    marginLeft: 8,
  },
  errorText: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.blush,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  hintText: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.muted,
    lineHeight: 16,
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  note: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.ghost,
    lineHeight: 18,
    marginBottom: 24,
    textAlign: 'center',
  },
  btn: {
    padding: 16,
    borderRadius: 18,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 12,
    letterSpacing: 0.9,
  },
});
