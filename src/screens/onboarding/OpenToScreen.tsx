import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Tag } from '../../components/atoms';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'OpenTo'>;

const ALL_TAGS = [
  'Deep conversation', 'Weekend escapes', 'Emotional connection', 'Slow burn',
  'Late nights', 'Discretion first', 'Fine dining', 'Travel together',
  'Mentorship', 'Ongoing connection', 'Experiences', 'Intellectual depth',
];

export const OpenToScreen: React.FC<Props> = ({ navigation }) => {
  const [selected, setSelected] = useState<string[]>([]);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const toggle = (t: string) => {
    Haptics.selectionAsync();
    setSelected((s) => (s.includes(t) ? s.filter((x) => x !== t) : [...s, t]));
  };

  const handleNext = () => {
    if (!selected.length) return;
    updateProfile({ openTo: selected });
    navigation.navigate('Lifestyle');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 9 of 10</Text>
      <Text style={styles.heading}>What are you{'\n'}open to?</Text>
      <Text style={styles.sub}>Choose all that feel true.</Text>

      <View style={styles.tags}>
        {ALL_TAGS.map((t) => (
          <Tag
            key={t}
            onPress={() => toggle(t)}
            color={selected.includes(t) ? C.goldLight : C.muted}
            bg={selected.includes(t) ? C.goldDim : 'transparent'}
            border={selected.includes(t) ? C.borderGold : C.border}
          >
            {t}
          </Tag>
        ))}
      </View>

      <TouchableOpacity
        onPress={handleNext}
        style={[
          styles.btn,
          selected.length
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: selected.length ? C.obsidian : C.ghost }]}>
          Continue
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 28, paddingTop: 40, paddingBottom: 24 },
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
    fontSize: 28,
    color: C.cream,
    marginBottom: 8,
    lineHeight: 36,
  },
  sub: { fontFamily: 'DMSans', fontSize: 12, color: C.muted, marginBottom: 20 },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
    flex: 1,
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
