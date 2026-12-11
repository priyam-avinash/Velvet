import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Gender } from '../../types';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'PreferredGender'>;

const OPTIONS: { id: Gender; icon: string; label: string; sub: string }[] = [
  { id: 'male',   icon: '♂', label: 'Male',   sub: 'Show me men' },
  { id: 'female', icon: '♀', label: 'Female', sub: 'Show me women' },
  { id: 'lgbtq',  icon: '◈', label: 'LGBTQ+', sub: 'Open to all identities' },
];

export const PreferredGenderScreen: React.FC<Props> = ({ navigation }) => {
  const [selected, setSelected] = useState<Gender[]>([]);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const toggle = (id: Gender) => {
    Haptics.selectionAsync();
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id],
    );
  };

  const handleContinue = () => {
    if (selected.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateProfile({ preferredGenders: selected });
    navigation.navigate('Voice');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 7 of 10</Text>
      <Text style={styles.heading}>Who would you{'\n'}like to meet?</Text>
      <Text style={styles.sub}>Select all that apply. You can change this later.</Text>

      <View style={styles.options}>
        {OPTIONS.map((o) => {
          const isSelected = selected.includes(o.id);
          return (
            <TouchableOpacity
              key={o.id}
              onPress={() => toggle(o.id)}
              style={[
                styles.option,
                isSelected
                  ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                  : { backgroundColor: C.elevated, borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
              {/* Checkbox indicator */}
              <View
                style={[
                  styles.check,
                  isSelected
                    ? { backgroundColor: C.gold, borderColor: C.gold }
                    : { backgroundColor: 'transparent', borderColor: C.ghost },
                ]}
              >
                {isSelected && (
                  <Text style={styles.checkMark}>✓</Text>
                )}
              </View>

              <Text style={[styles.optionIcon, { color: isSelected ? C.goldLight : C.muted }]}>
                {o.icon}
              </Text>

              <View style={{ flex: 1 }}>
                <Text style={[styles.optionLabel, { color: isSelected ? C.cream : C.muted }]}>
                  {o.label}
                </Text>
                <Text style={styles.optionSub}>{o.sub}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <TouchableOpacity
        onPress={handleContinue}
        style={[
          styles.btn,
          selected.length > 0
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: selected.length > 0 ? C.obsidian : C.ghost }]}>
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
    gap: 12,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 11,
    color: C.obsidian,
    lineHeight: 14,
  },
  optionIcon: { fontSize: 20, width: 24, textAlign: 'center' },
  optionLabel: {
    fontFamily: 'CormorantGaramond',
    fontSize: 18,
    marginBottom: 2,
  },
  optionSub: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.muted,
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
