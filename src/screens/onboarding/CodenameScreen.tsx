import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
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

type Props = NativeStackScreenProps<OnboardingParamList, 'Codename'>;

export const CodenameScreen: React.FC<Props> = ({ navigation }) => {
  const codename = useAuthStore((s) => s.userProfile.codename);

  const glow = useSharedValue(0);
  React.useEffect(() => {
    glow.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1500 }),
        withTiming(0, { duration: 1500 })
      ),
      -1,
      false
    );
  }, []);

  const glowStyle = useAnimatedStyle(() => ({
    shadowOpacity: 0.12 + glow.value * 0.18,
    shadowRadius: 10 + glow.value * 20,
  }));

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 4 of 9</Text>
      <Text style={styles.heading}>Your identity,{'\n'}veiled.</Text>
      <Text style={styles.sub}>
        Until you choose to reveal yourself, the world will know you only as:
      </Text>

      <Animated.View
        style={[
          styles.veilCard,
          glowStyle,
          { shadowColor: C.veilColor },
        ]}
      >
        <VeiledAvatar size={80} accent={C.veilColor} />
        <Text style={styles.codename}>{codename}</Text>
        <Text style={styles.veilLabel}>Your veiled identity</Text>
      </Animated.View>

      <Text style={styles.note}>
        Generated from your profile essence. Your real name and photo are yours to share — on your terms.
      </Text>

      <TouchableOpacity
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.navigate('Gender');
        }}
        style={styles.btn}
        activeOpacity={0.8}
      >
        <Text style={styles.btnText}>I love it — continue</Text>
      </TouchableOpacity>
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
    marginBottom: 32,
    lineHeight: 20,
  },
  veilCard: {
    padding: 28,
    borderRadius: 24,
    backgroundColor: C.veil,
    borderWidth: 1,
    borderColor: C.veilBorder,
    alignItems: 'center',
    marginBottom: 28,
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 20,
    elevation: 8,
  },
  codename: {
    fontFamily: 'CormorantGaramond-LightItalic',
    fontSize: 28,
    color: C.veilColor,
    marginTop: 16,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  veilLabel: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  note: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.ghost,
    lineHeight: 18,
    marginBottom: 28,
    textAlign: 'center',
  },
  btn: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.gold,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 12,
    color: C.obsidian,
    letterSpacing: 0.9,
  },
});
