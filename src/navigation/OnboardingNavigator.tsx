import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { OnboardingLayout } from '../components/molecules/OnboardingLayout';
import { PhoneScreen } from '../screens/onboarding/PhoneScreen';
import { OtpScreen } from '../screens/onboarding/OtpScreen';
import { AgeScreen } from '../screens/onboarding/AgeScreen';
import { PersonaScreen } from '../screens/onboarding/PersonaScreen';
import { CodenameScreen } from '../screens/onboarding/CodenameScreen';
import { GenderScreen } from '../screens/onboarding/GenderScreen';
import { PreferredGenderScreen } from '../screens/onboarding/PreferredGenderScreen';
import { VoiceScreen } from '../screens/onboarding/VoiceScreen';
import { OpenToScreen } from '../screens/onboarding/OpenToScreen';
import { LifestyleScreen } from '../screens/onboarding/LifestyleScreen';

export type OnboardingParamList = {
  Phone: undefined;
  Otp: undefined;
  Age: undefined;
  Persona: undefined;
  Codename: undefined;
  Gender: undefined;
  PreferredGender: undefined;
  Voice: undefined;
  OpenTo: undefined;
  Lifestyle: undefined;
};

const STEP_MAP: Record<keyof OnboardingParamList, number> = {
  Phone: 0,
  Otp: 1,
  Age: 2,
  Persona: 3,
  Codename: 4,
  Gender: 5,
  PreferredGender: 6,
  Voice: 7,
  OpenTo: 8,
  Lifestyle: 9,
};
const TOTAL = 10;

const Stack = createNativeStackNavigator<OnboardingParamList>();

export const OnboardingNavigator: React.FC = () => (
  <Stack.Navigator
    initialRouteName="Phone"
    screenOptions={({ route }) => ({
      headerShown: false,
      animation: 'slide_from_right',
      contentStyle: { flex: 1 },
      // Wrap each screen in the shared layout
      // We do this via a custom component passed as children below
    })}
  >
    <Stack.Screen name="Phone">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Phone / TOTAL}>
          <PhoneScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Otp">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Otp / TOTAL}>
          <OtpScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Age">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Age / TOTAL}>
          <AgeScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Persona">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Persona / TOTAL}>
          <PersonaScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Codename">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Codename / TOTAL}>
          <CodenameScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Gender">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Gender / TOTAL}>
          <GenderScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="PreferredGender">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.PreferredGender / TOTAL}>
          <PreferredGenderScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Voice">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Voice / TOTAL}>
          <VoiceScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="OpenTo">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.OpenTo / TOTAL}>
          <OpenToScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>

    <Stack.Screen name="Lifestyle">
      {(props) => (
        <OnboardingLayout progress={STEP_MAP.Lifestyle / TOTAL}>
          <LifestyleScreen {...props} />
        </OnboardingLayout>
      )}
    </Stack.Screen>
  </Stack.Navigator>
);
