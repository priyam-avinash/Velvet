import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { LifestyleTier } from '../../types';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';
import { createOrUpdateProfileFromOnboarding, setOpenToTags } from '../../api/profiles';
import { captureException } from '../../lib/sentry';
import { TOS_VERSION } from '../../constants/legal';

type Props = NativeStackScreenProps<OnboardingParamList, 'Lifestyle'>;

const TIERS: { id: LifestyleTier; symbol: string; label: string; sub: string }[] = [
  { id: 1, symbol: '◈', label: 'Comfortable', sub: 'Steady life, meaningful experiences' },
  { id: 2, symbol: '◈◈', label: 'Established', sub: 'Built something worth having' },
  { id: 3, symbol: '◈◈◈', label: 'Affluent', sub: 'Quality is non-negotiable' },
  { id: 4, symbol: '◈◈◈◈', label: 'Elite', sub: 'Discretion expected at every level' },
];

export const LifestyleScreen: React.FC<Props> = ({ navigation }) => {
  const [lifestyle, setLifestyle] = useState<LifestyleTier | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { updateProfile, setOnboarded, userProfile } = useAuthStore();

  const handleEnter = useCallback(async () => {
    if (!lifestyle || submitting) return;
    setSubmitting(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Update local store immediately for snappy UX
    updateProfile({ lifestyle });

    // Persist to DB. If this fails we keep them on this screen with a retry.
    try {
      if (!userProfile.birthDate || !userProfile.tosAcceptedAt) {
        // Draft from an older build that skipped the Age step.
        setSubmitting(false);
        navigation.navigate('Age');
        return;
      }
      await createOrUpdateProfileFromOnboarding({
        codename: userProfile.codename,
        mode: (userProfile.mode ?? 'discreet') as any,
        // DB enum is male | female | nonbinary | other; the UI offers LGBTQ+
        gender: userProfile.gender === 'lgbtq' ? 'other' : userProfile.gender ?? null,
        preferred_genders: userProfile.preferredGenders ?? [],
        lifestyle_tier: lifestyle,
        comm_style: userProfile.commStyle ?? undefined,
        has_voice_intro: !!userProfile.hasVoiceIntro,
        birth_date: userProfile.birthDate,
        tos_accepted_at: userProfile.tosAcceptedAt,
        tos_version: userProfile.tosVersion ?? TOS_VERSION,
      });

      if (userProfile.openTo?.length) {
        await setOpenToTags(userProfile.openTo);
      }

      setOnboarded(true);
      // RootNavigator listens to isOnboarded + session and will swap stacks.
    } catch (e: any) {
      captureException(e, { fn: 'LifestyleScreen.handleEnter' });
      Alert.alert(
        'Could not finish setup',
        e?.message ?? 'Please check your connection and try again.',
      );
      setSubmitting(false);
    }
  }, [lifestyle, submitting, updateProfile, setOnboarded, userProfile, navigation]);

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 10 of 10</Text>
      <Text style={styles.heading}>Your lifestyle{'\n'}tier.</Text>
      <Text style={styles.sub}>This is shown as a discreet symbol. Never a number.</Text>

      <View style={styles.options}>
        {TIERS.map((l) => (
          <TouchableOpacity
            key={l.id}
            onPress={() => {
              Haptics.selectionAsync();
              setLifestyle(l.id);
            }}
            style={[
              styles.option,
              lifestyle === l.id
                ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                : { backgroundColor: C.elevated, borderColor: C.border },
            ]}
            activeOpacity={0.8}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.optionLabel}>{l.label}</Text>
              <Text style={styles.optionSub}>{l.sub}</Text>
            </View>
            <Text style={[styles.symbol, { color: lifestyle === l.id ? C.goldLight : C.ghost }]}>
              {l.symbol}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        onPress={handleEnter}
        disabled={!lifestyle || submitting}
        style={[
          styles.btn,
          lifestyle && !submitting
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        {submitting ? (
          <ActivityIndicator color={C.obsidian} />
        ) : (
          <Text style={[styles.btnText, { color: lifestyle ? C.obsidian : C.ghost }]}>
            Enter Velvet ✦
          </Text>
        )}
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
  sub: { fontFamily: 'DMSans', fontSize: 12, color: C.muted, marginBottom: 24, lineHeight: 20 },
  options: { gap: 10, marginBottom: 24 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    borderWidth: 1,
  },
  optionLabel: { fontFamily: 'DMSans-Medium', fontSize: 12, color: C.cream, marginBottom: 2 },
  optionSub: { fontFamily: 'DMSans', fontSize: 10, color: C.muted },
  symbol: { fontSize: 11, letterSpacing: 2 },
  btn: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  btnText: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 12,
    letterSpacing: 0.9,
  },
});
