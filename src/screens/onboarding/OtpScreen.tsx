import React, { useRef, useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Keyboard,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';
import { verifyEmailOtp, resendEmailOtp } from '../../api/auth';
import { supabase } from '../../lib/supabase';

type Props = NativeStackScreenProps<OnboardingParamList, 'Otp'>;

const RESEND_COOLDOWN_S = 30;

export const OtpScreen: React.FC<Props> = ({ navigation }) => {
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_COOLDOWN_S);

  // ── Refs (Rules of Hooks-safe). One useRef per slot, no loop-of-hooks. ──
  const r0 = useRef<TextInput>(null);
  const r1 = useRef<TextInput>(null);
  const r2 = useRef<TextInput>(null);
  const r3 = useRef<TextInput>(null);
  const r4 = useRef<TextInput>(null);
  const r5 = useRef<TextInput>(null);
  const refs = [r0, r1, r2, r3, r4, r5];

  const email = useAuthStore((s) => s.email);
  const setVerified = useAuthStore((s) => s.setVerified);
  const setOnboardingStep = useAuthStore((s) => s.setOnboardingStep);

  // Resend cooldown ticker
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const submitCode = useCallback(
    async (code: string) => {
      if (code.length !== 6 || verifying) return;
      Keyboard.dismiss();
      setVerifying(true);
      try {
        const { userId, isNewUser } = await verifyEmailOtp(email, code);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setVerified(true);

        // Decide where to land. If a profiles row already exists for this
        // user we treat them as returning and skip ahead.
        const { data: existing } = await supabase
          .from('profiles')
          .select('id, mode, gender, birth_date')
          .eq('id', userId)
          .maybeSingle();

        const existingRow = existing as
          | { id: string; mode: string | null; gender: string | null; birth_date: string | null }
          | null;

        if (
          existingRow &&
          !isNewUser &&
          existingRow.mode &&
          existingRow.gender &&
          existingRow.birth_date
        ) {
          // Returning, fully-onboarded user — finish onboarding.
          useAuthStore.getState().setOnboarded(true);
          // RootNavigator will swap to Main on auth state change.
        } else {
          setOnboardingStep('age');
          navigation.navigate('Age');
        }
      } catch (e: any) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert('Verification failed', e?.message ?? 'Please try again.');
        setOtp(['', '', '', '', '', '']);
        refs[0].current?.focus();
      } finally {
        setVerifying(false);
      }
    },
    [email, verifying, setVerified, setOnboardingStep, navigation, refs],
  );

  const handleChange = useCallback(
    (val: string, i: number) => {
      const v = val.replace(/\D/g, '').slice(0, 1);
      const next = [...otp];
      next[i] = v;
      setOtp(next);

      if (v && i < 5) {
        refs[i + 1].current?.focus();
      }

      // Auto-submit when last digit fills in
      if (i === 5 && v) {
        submitCode(next.join(''));
      }
    },
    [otp, refs, submitCode],
  );

  const handleKeyPress = useCallback(
    (e: { nativeEvent: { key: string } }, i: number) => {
      if (e.nativeEvent.key === 'Backspace' && !otp[i] && i > 0) {
        refs[i - 1].current?.focus();
      }
    },
    [otp, refs],
  );

  const handleVerifyTap = useCallback(() => {
    submitCode(otp.join(''));
  }, [otp, submitCode]);

  const handleResend = useCallback(async () => {
    if (resendIn > 0) return;
    try {
      await resendEmailOtp(email);
      setResendIn(RESEND_COOLDOWN_S);
      Alert.alert('Code sent', `A new code is on its way to ${email}.`);
    } catch (e: any) {
      Alert.alert('Could not resend', e?.message ?? 'Try again shortly.');
    }
  }, [resendIn, email]);

  const allFilled = otp.every((d) => d.length === 1);

  return (
    <View style={styles.root}>
      <Text style={styles.step}>Step 2 of 10</Text>
      <Text style={styles.heading}>Enter the{'\n'}code.</Text>
      <Text style={styles.sub}>
        Sent to{' '}
        <Text style={{ color: C.cream, fontFamily: 'DMSans-Medium' }}>
          {email || 'your email'}
        </Text>
      </Text>

      <View style={styles.otpRow}>
        {otp.map((v, i) => (
          <TextInput
            key={i}
            ref={refs[i]}
            value={v}
            maxLength={1}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="sms-otp"
            onChangeText={(t) => handleChange(t, i)}
            onKeyPress={(e) => handleKeyPress(e, i)}
            editable={!verifying}
            style={[
              styles.otpBox,
              { borderColor: v ? C.borderGold : C.border },
            ]}
          />
        ))}
      </View>

      <TouchableOpacity
        onPress={handleVerifyTap}
        disabled={!allFilled || verifying}
        style={[
          styles.btn,
          {
            backgroundColor: allFilled ? C.gold : C.elevated,
            borderColor: allFilled ? 'transparent' : C.border,
            borderWidth: 1,
          },
        ]}
        activeOpacity={0.8}
      >
        {verifying ? (
          <ActivityIndicator color={C.obsidian} />
        ) : (
          <Text
            style={[
              styles.btnText,
              { color: allFilled ? C.obsidian : C.ghost },
            ]}
          >
            Verify
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={handleResend}
        disabled={resendIn > 0}
        style={styles.resendBtn}
      >
        <Text style={[styles.resendText, resendIn > 0 && { opacity: 0.4 }]}>
          {resendIn > 0
            ? `Resend code in ${resendIn}s`
            : 'Resend code'}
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
    alignItems: 'center',
  },
  btnText: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 12,
    letterSpacing: 0.9,
  },
  resendBtn: {
    marginTop: 18,
    alignItems: 'center',
    paddingVertical: 8,
  },
  resendText: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.muted,
    letterSpacing: 0.8,
  },
});
