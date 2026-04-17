import React, { useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Otp'>;

export const OtpScreen: React.FC<Props> = ({ navigation }) => {
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const refs = Array.from({ length: 6 }, () => useRef<TextInput>(null));
  const phone = useAuthStore((s) => s.phone);
  const setVerified = useAuthStore((s) => s.setVerified);

  const handleChange = (val: string, i: number) => {
    const v = val.replace(/\D/g, '').slice(0, 1);
    const next = [...otp];
    next[i] = v;
    setOtp(next);
    if (v && i < 5) refs[i + 1].current?.focus();
  };

  const handleVerify = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setVerified(true);
    navigation.navigate('Persona');
  };

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 2 of 9</Text>
      <Text style={styles.heading}>Enter the{'\n'}code.</Text>
      <Text style={styles.sub}>Sent to +91 {phone}</Text>

      <View style={styles.otpRow}>
        {otp.map((v, i) => (
          <TextInput
            key={i}
            ref={refs[i]}
            value={v}
            maxLength={1}
            keyboardType="number-pad"
            onChangeText={(t) => handleChange(t, i)}
            style={[styles.otpBox, { borderColor: v ? C.borderGold : C.border }]}
          />
        ))}
      </View>

      <TouchableOpacity onPress={handleVerify} style={styles.btn} activeOpacity={0.8}>
        <Text style={styles.btnText}>Verify</Text>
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
  },
  otpRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
    justifyContent: 'center',
  },
  otpBox: {
    width: 44,
    height: 54,
    borderRadius: 14,
    backgroundColor: C.elevated,
    borderWidth: 1,
    textAlign: 'center',
    color: C.cream,
    fontFamily: 'CormorantGaramond',
    fontSize: 22,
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
