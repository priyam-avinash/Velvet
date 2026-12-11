import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Keyboard,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { LEGAL, TOS_VERSION } from '../../constants/legal';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Age'>;

const MIN_AGE = 18;

/** Returns an ISO yyyy-mm-dd string if the parts form a real past date. */
function toIsoDate(d: string, m: string, y: string): string | null {
  const day = Number(d);
  const month = Number(m);
  const year = Number(y);
  if (!day || !month || y.length !== 4) return null;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day ||
    year < 1900 ||
    dt.getTime() > Date.now()
  ) {
    return null;
  }
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function ageFrom(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

export const AgeScreen: React.FC<Props> = ({ navigation }) => {
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [agreed, setAgreed] = useState(false);
  const monthRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const iso = useMemo(() => toIsoDate(day, month, year), [day, month, year]);
  const age = iso ? ageFrom(iso) : null;
  const tooYoung = age !== null && age < MIN_AGE;
  const complete = day.length > 0 && month.length > 0 && year.length === 4;
  const canContinue = !!iso && !tooYoung && agreed;

  const handleContinue = () => {
    if (!canContinue || !iso) return;
    Keyboard.dismiss();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    updateProfile({
      birthDate: iso,
      tosAcceptedAt: new Date().toISOString(),
      tosVersion: TOS_VERSION,
    });
    navigation.navigate('Persona');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 3 of 10</Text>
      <Text style={styles.heading}>Adults only.</Text>
      <Text style={styles.sub}>
        Velvet is for people aged {MIN_AGE} and over. Your date of birth is never shown — only your age.
      </Text>

      <View style={styles.dobRow}>
        <TextInput
          value={day}
          onChangeText={(v) => {
            const n = v.replace(/\D/g, '').slice(0, 2);
            setDay(n);
            if (n.length === 2) monthRef.current?.focus();
          }}
          placeholder="DD"
          placeholderTextColor="rgba(242,232,216,0.22)"
          keyboardType="number-pad"
          maxLength={2}
          style={[styles.dobInput, { flex: 1 }]}
          accessibilityLabel="Day of birth"
        />
        <TextInput
          ref={monthRef}
          value={month}
          onChangeText={(v) => {
            const n = v.replace(/\D/g, '').slice(0, 2);
            setMonth(n);
            if (n.length === 2) yearRef.current?.focus();
          }}
          placeholder="MM"
          placeholderTextColor="rgba(242,232,216,0.22)"
          keyboardType="number-pad"
          maxLength={2}
          style={[styles.dobInput, { flex: 1 }]}
          accessibilityLabel="Month of birth"
        />
        <TextInput
          ref={yearRef}
          value={year}
          onChangeText={(v) => setYear(v.replace(/\D/g, '').slice(0, 4))}
          placeholder="YYYY"
          placeholderTextColor="rgba(242,232,216,0.22)"
          keyboardType="number-pad"
          maxLength={4}
          style={[styles.dobInput, { flex: 1.6 }]}
          accessibilityLabel="Year of birth"
        />
      </View>

      <Text style={[styles.hint, (tooYoung || (complete && !iso)) && { color: C.blush }]}>
        {tooYoung
          ? `Sorry — you must be ${MIN_AGE} or older to use Velvet.`
          : complete && !iso
            ? 'Please enter a valid date.'
            : age !== null
              ? `You'll appear as ${age}.`
              : ' '}
      </Text>

      <TouchableOpacity
        onPress={() => {
          Haptics.selectionAsync();
          setAgreed((a) => !a);
        }}
        style={styles.agreeRow}
        activeOpacity={0.8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
      >
        <View style={[styles.box, agreed && { backgroundColor: C.gold, borderColor: C.gold }]}>
          {agreed && <Text style={styles.tick}>✓</Text>}
        </View>
        <Text style={styles.agreeText}>
          I am {MIN_AGE}+ and agree to the{' '}
          <Text style={styles.link} onPress={() => Linking.openURL(LEGAL.terms)}>
            Terms
          </Text>
          ,{' '}
          <Text style={styles.link} onPress={() => Linking.openURL(LEGAL.guidelines)}>
            Community Guidelines
          </Text>{' '}
          and{' '}
          <Text style={styles.link} onPress={() => Linking.openURL(LEGAL.privacy)}>
            Privacy Policy
          </Text>
          . Velvet has zero tolerance for harassment, abuse, or offering money for companionship.
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleContinue}
        disabled={!canContinue}
        style={[
          styles.btn,
          canContinue
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: canContinue ? C.obsidian : C.ghost }]}>Continue</Text>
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
  sub: { fontFamily: 'DMSans', fontSize: 12, color: C.muted, marginBottom: 28, lineHeight: 20 },
  dobRow: { flexDirection: 'row', gap: 10 },
  dobInput: {
    backgroundColor: C.elevated,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingVertical: 16,
    textAlign: 'center',
    fontFamily: 'DMSans-Medium',
    fontSize: 18,
    color: C.cream,
    letterSpacing: 1,
  },
  hint: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, marginTop: 10, marginBottom: 24, minHeight: 16 },
  agreeRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginBottom: 28 },
  box: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: C.borderMid,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  tick: { color: C.obsidian, fontSize: 12, fontFamily: 'DMSans-SemiBold' },
  agreeText: { flex: 1, fontFamily: 'DMSans', fontSize: 11, color: C.muted, lineHeight: 18 },
  link: { color: C.goldLight, textDecorationLine: 'underline' },
  btn: { padding: 16, borderRadius: 18, borderWidth: 1, alignItems: 'center' },
  btnText: { fontFamily: 'DMSans-SemiBold', fontSize: 12, letterSpacing: 0.9 },
});
