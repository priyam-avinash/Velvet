import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Voice'>;

export const VoiceScreen: React.FC<Props> = ({ navigation }) => {
  const { recording, recorded, elapsed, start, stop } = useVoiceRecorder(30);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const pulse = useSharedValue(1);
  React.useEffect(() => {
    if (recording) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.08, { duration: 600 }), withTiming(1, { duration: 600 })),
        -1
      );
    } else {
      pulse.value = withTiming(1);
    }
  }, [recording]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const handleNext = (skip = false) => {
    updateProfile({ hasVoiceIntro: !skip && recorded });
    navigation.navigate('OpenTo');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 8 of 10</Text>
      <Text style={styles.heading}>Introduce yourself{'\n'}in your own voice.</Text>
      <Text style={styles.sub}>
        30 seconds. No script. Just you. This is the most intimate thing on your profile.
      </Text>

      <View style={styles.recArea}>
        <Animated.View style={pulseStyle}>
          <TouchableOpacity
            onPressIn={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); start(); }}
            onPressOut={stop}
            style={[
              styles.recBtn,
              recording && { backgroundColor: C.blushDim, borderColor: C.blush, shadowColor: C.blush },
            ]}
            activeOpacity={0.85}
          >
            <Text style={{ fontSize: 32, color: recording ? C.blush : C.muted }}>
              {recording ? '●' : '♪'}
            </Text>
          </TouchableOpacity>
        </Animated.View>
        {recording && (
          <Text style={styles.timer}>{elapsed}s / 30s</Text>
        )}
        {recorded && !recording && (
          <View style={styles.doneRow}>
            <Text style={{ color: C.sage, fontSize: 16 }}>✓</Text>
            <Text style={styles.doneText}>Voice intro recorded</Text>
          </View>
        )}
      </View>

      <View style={styles.btnRow}>
        <TouchableOpacity onPress={() => handleNext(true)} style={styles.skipBtn} activeOpacity={0.8}>
          <Text style={styles.skipText}>Skip for now</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => recorded && handleNext(false)}
          style={[
            styles.useBtn,
            recorded
              ? { backgroundColor: C.gold, borderColor: 'transparent' }
              : { backgroundColor: C.elevated, borderColor: C.border },
          ]}
          activeOpacity={0.8}
        >
          <Text style={[styles.useBtnText, { color: recorded ? C.obsidian : C.ghost }]}>
            Use this
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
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
    marginBottom: 28,
    lineHeight: 20,
  },
  recArea: { alignItems: 'center', gap: 16, marginBottom: 28 },
  recBtn: {
    width: 96,
    height: 96,
    borderRadius: 32,
    backgroundColor: C.elevated,
    borderWidth: 2,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  timer: { fontFamily: 'DMSans', fontSize: 12, color: C.blush, letterSpacing: 0.9 },
  doneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: C.sageDim,
    borderWidth: 1,
    borderColor: 'rgba(122,196,140,0.25)',
  },
  doneText: { fontFamily: 'DMSans', fontSize: 11, color: C.sage, letterSpacing: 0.8 },
  btnRow: { flexDirection: 'row', gap: 10 },
  skipBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  skipText: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  useBtn: {
    flex: 2,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  useBtnText: { fontFamily: 'DMSans-SemiBold', fontSize: 12, letterSpacing: 0.9 },
});
