import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { C } from '../../constants/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';
import { sendEmailOtp, isValidEmail } from '../../api/auth';

type Props = NativeStackScreenProps<OnboardingParamList, 'Phone'>;

/**
 * NOTE: route is still named "Phone" for backwards compatibility with the
 * navigator. The screen now collects EMAIL — phone OTP requires a paid SMS
 * provider; email OTP via Supabase native auth is free. Rename the route
 * key to "Email" in a follow-up cleanup pass.
 */
export const PhoneScreen: React.FC<Props> = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const setStoreEmail = useAuthStore((s) => s.setEmail);
  const valid = isValidEmail(email);

  const handleNext = useCallback(async () => {
    if (!valid || loading) return;
    setLoading(true);
    try {
      const { email: clean } = await sendEmailOtp(email);
      setStoreEmail(clean);
      navigation.navigate('Otp');
    } catch (e: any) {
      Alert.alert(
        'Could not send code',
        e?.message ?? 'Please check your connection and try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [email, valid, loading, setStoreEmail, navigation]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.step}>Step 1 of 10</Text>
      <Text style={styles.heading}>An email,{'\n'}nothing more.</Text>
      <Text style={styles.sub}>
        We send a one-time code. No passwords. No social logins. No trail.
      </Text>

      <View style={styles.inputRow}>
        <Text style={styles.prefix}>◎</Text>
        <View style={styles.divider} />
        <TextInput
          value={email}
          onChangeText={(v) => setEmail(v.replace(/\s/g, ''))}
          placeholder="you@email.com"
          placeholderTextColor="rgba(242,232,216,0.22)"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          style={styles.input}
          editable={!loading}
        />
      </View>

      <Text style={styles.note}>
        ◎ Your email is hashed for matching and never shown to other members.
      </Text>

      <TouchableOpacity
        onPress={handleNext}
        disabled={!valid || loading}
        style={[
          styles.btn,
          valid && !loading
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        {loading ? (
          <ActivityIndicator color={C.obsidian} />
        ) : (
          <Text
            style={[
              styles.btnText,
              { color: valid ? C.obsidian : C.ghost },
            ]}
          >
            Send Code
          </Text>
        )}
      </TouchableOpacity>
    </KeyboardAvoidingView>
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
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.elevated,
    borderWidth: 1,
    borderColor: C.borderMid,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginBottom: 12,
    gap: 12,
  },
  prefix: { fontFamily: 'DMSans', fontSize: 14, color: C.muted },
  divider: { width: 1, height: 20, backgroundColor: C.border },
  input: {
    flex: 1,
    fontFamily: 'DMSans',
    fontSize: 16,
    color: C.cream,
    letterSpacing: 0.5,
  },
  note: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.ghost,
    letterSpacing: 0.8,
    marginBottom: 28,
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
