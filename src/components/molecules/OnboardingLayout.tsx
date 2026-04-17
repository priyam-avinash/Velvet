import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import { C } from '../../constants/colors';

const { width: W, height: H } = Dimensions.get('window');

interface OnboardingLayoutProps {
  children: React.ReactNode;
  progress: number; // 0–1
}

export const OnboardingLayout: React.FC<OnboardingLayoutProps> = ({ children, progress }) => {
  // Animated progress bar
  const barWidth = useSharedValue(0);
  useEffect(() => {
    barWidth.value = withTiming(progress, { duration: 500, easing: Easing.out(Easing.quad) });
  }, [progress]);
  const barStyle = useAnimatedStyle(() => ({ width: `${barWidth.value * 100}%` as any }));

  // Shimmer on the logo
  const shimmer = useSharedValue(-1);
  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, []);

  // Ambient orb 1 — gold, top-left
  const orb1Y = useSharedValue(0);
  const orb1X = useSharedValue(0);
  useEffect(() => {
    orb1Y.value = withRepeat(
      withSequence(withTiming(-16, { duration: 5600 }), withTiming(6, { duration: 7200 })),
      -1,
      true
    );
    orb1X.value = withRepeat(
      withSequence(withTiming(8, { duration: 7000 }), withTiming(-10, { duration: 5400 })),
      -1,
      true
    );
  }, []);
  const orb1Style = useAnimatedStyle(() => ({
    transform: [{ translateY: orb1Y.value }, { translateX: orb1X.value }],
  }));

  // Ambient orb 2 — veil, bottom-right
  const orb2Y = useSharedValue(0);
  const orb2X = useSharedValue(0);
  useEffect(() => {
    orb2Y.value = withRepeat(
      withSequence(withTiming(16, { duration: 9000 }), withTiming(-6, { duration: 7000 })),
      -1,
      true
    );
    orb2X.value = withRepeat(
      withSequence(withTiming(-10, { duration: 6000 }), withTiming(8, { duration: 8000 })),
      -1,
      true
    );
  }, []);
  const orb2Style = useAnimatedStyle(() => ({
    transform: [{ translateY: orb2Y.value }, { translateX: orb2X.value }],
  }));

  return (
    <View style={styles.root}>
      {/* Ambient orbs */}
      <Animated.View style={[styles.orb1, orb1Style]} pointerEvents="none" />
      <Animated.View style={[styles.orb2, orb2Style]} pointerEvents="none" />

      {/* Header: logo + progress */}
      <View style={styles.header}>
        <Text style={styles.logo}>Velvet</Text>
        <View style={styles.track}>
          <Animated.View style={[styles.bar, barStyle]} />
        </View>
      </View>

      {/* Screen content */}
      <View style={styles.body}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.obsidian,
    overflow: 'hidden',
  },
  orb1: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 180,
    top: -100,
    left: -80,
    backgroundColor: 'rgba(212,175,88,0.10)',
    // RN doesn't do radial gradients natively; closest approximation
    opacity: 0.7,
  },
  orb2: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    bottom: 60,
    right: -60,
    backgroundColor: 'rgba(176,156,200,0.08)',
    opacity: 0.7,
  },
  header: {
    paddingTop: 56,
    paddingHorizontal: 28,
    paddingBottom: 0,
    zIndex: 2,
  },
  logo: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 32,
    color: C.goldLight,
    letterSpacing: 5,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  track: {
    height: 1,
    backgroundColor: C.border,
    borderRadius: 1,
  },
  bar: {
    height: '100%',
    backgroundColor: C.gold,
    borderRadius: 1,
  },
  body: {
    flex: 1,
    zIndex: 2,
  },
});
