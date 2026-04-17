import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { C } from '../../constants/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { OnboardingParamList } from '../../navigation/OnboardingNavigator';

type Props = NativeStackScreenProps<OnboardingParamList, 'Phone'>;

export const PhoneScreen: React.FC<Props> = ({ navigation }) => {
  const [phone, setPhone] = useState('');
  const setStorePhone = useAuthStore((s) => s.setPhone);
  const valid = phone.length === 10;

  const handleNext = () => {
    if (!valid) return;
    setStorePhone(phone);
    navigation.navigate('Otp');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Text style={styles.step}>Step 1 of 9</Text>
      <Text style={styles.heading}>Your number,{'\n'}nothing else.</Text>
      <Text style={styles.sub}>
        No email. No social login. No trail. Just a number — and your word.
      </Text>

      <View style={styles.inputRow}>
        <Text style={styles.prefix}>+91</Text>
        <View style={styles.divider} />
        <TextInput
          value={phone}
          onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
          placeholder="Phone number"
          placeholderTextColor="rgba(242,232,216,0.22)"
          keyboardType="phone-pad"
          style={styles.input}
        />
      </View>

      <Text style={styles.note}>◎ Your number is never stored in plain text or linked to your identity.</Text>

      <TouchableOpacity
        onPress={handleNext}
        style={[
          styles.btn,
          valid
            ? { backgroundColor: C.gold, borderColor: 'transparent' }
            : { backgroundColor: C.elevated, borderColor: C.border },
        ]}
        activeOpacity={0.8}
      >
        <Text style={[styles.btnText, { color: valid ? C.obsidian : C.ghost }]}>
          Send Code
        </Text>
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
