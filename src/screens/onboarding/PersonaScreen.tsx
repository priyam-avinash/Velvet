import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Mode } from '../../types';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Persona'>;

const OPTIONS: { id: Mode; icon: string; title: string; sub: string }[] = [
  { id: 'discreet', icon: '◆', title: 'Discreet', sub: 'A private connection, outside the ordinary.' },
  { id: 'acquaintance', icon: '✦', title: 'Acquaintance', sub: 'An intentional, elevated bond with depth and care.' },
  { id: 'both', icon: '◈', title: 'Both', sub: 'Open to all meaningful connections.' },
];

export const PersonaScreen: React.FC<Props> = ({ navigation }) => {
  const [mode, setMode] = useState<Mode | null>(null);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const handleContinue = () => {
    if (!mode) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateProfile({ mode });
    navigation.navigate('Codename');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 4 of 10</Text>
      <Text style={styles.heading}>What kind of connection{'\n'}are you seeking?</Text>
      <Text style={styles.sub}>You can be both. This shapes your discovery feed.</Text>

      <View style={styles.options}>
        {OPTIONS.map((o) => (
          <TouchableOpacity
            key={o.id}
            onPress={() => {
              Haptics.selectionAsync();
              setMode(o.id);
            }}
            style={[
              styles.option,
              mode === o.id
                ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                : { backgroundColor: C.elevated, borderColor: C.border },
            ]}
            activeOpacity={0.8}
          >
            <Text style={[styles.optionIcon, { color: mode === o.id ? C.goldLight : C.muted }]}>
              {o.icon}
            </Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.optionTitle}>{o.title}</Text>
              <Text style={styles.optionSub}>{o.sub}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        onPress={handleContinue}
        style={[
          styles.btn,
          mode
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: mode ? C.obsidian : C.ghost }]}>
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
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
  },
  optionIcon: { fontSize: 20 },
  optionTitle: {
    fontFamily: 'CormorantGaramond',
    fontSize: 18,
    color: C.cream,
    marginBottom: 2,
  },
  optionSub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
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
