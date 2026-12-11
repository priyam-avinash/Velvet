import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Gender } from '../../types';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Gender'>;

const OPTIONS: { id: Gender; icon: string; label: string }[] = [
  { id: 'male',   icon: '♂',  label: 'Male' },
  { id: 'female', icon: '♀',  label: 'Female' },
  { id: 'lgbtq',  icon: '◈',  label: 'LGBTQ+' },
];

export const GenderScreen: React.FC<Props> = ({ navigation }) => {
  const [gender, setGender] = useState<Gender | null>(null);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const handleContinue = () => {
    if (!gender) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateProfile({ gender });
    navigation.navigate('PreferredGender');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 6 of 10</Text>
      <Text style={styles.heading}>How do you{'\n'}identify?</Text>
      <Text style={styles.sub}>This helps us personalise your experience.</Text>

      <View style={styles.options}>
        {OPTIONS.map((o) => {
          const selected = gender === o.id;
          return (
            <TouchableOpacity
              key={o.id}
              onPress={() => {
                Haptics.selectionAsync();
                setGender(o.id);
              }}
              style={[
                styles.option,
                selected
                  ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                  : { backgroundColor: C.elevated, borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
              <Text style={[styles.optionIcon, { color: selected ? C.goldLight : C.muted }]}>
                {o.icon}
              </Text>
              <Text style={[styles.optionLabel, { color: selected ? C.cream : C.muted }]}>
                {o.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        onPress={handleContinue}
        style={[
          styles.btn,
          gender
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: gender ? C.obsidian : C.ghost }]}>
          Continue
        </Text>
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
    marginBottom: 28,
    lineHeight: 20,
  },
  options: { gap: 12, marginBottom: 28 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 20,
    paddingHorizontal: 22,
    borderRadius: 20,
    borderWidth: 1,
  },
  optionIcon: { fontSize: 22, width: 28, textAlign: 'center' },
  optionLabel: {
    fontFamily: 'CormorantGaramond',
    fontSize: 20,
  },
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
