import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useAuthStore } from '../store/useAuthStore';
import { OnboardingNavigator } from './OnboardingNavigator';
import { MainTabNavigator } from './MainTabNavigator';
import { ChatScreen } from '../screens/chat/ChatScreen';
import { Profile } from '../types';

export type RootStackParamList = {
  Onboarding: undefined;
  Main: undefined;
  Chat: { profile: Profile; matchId?: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Auth gate.
 *   - No session            → Onboarding (starts at email step).
 *   - Session, !isOnboarded → Onboarding (resumes wherever they left off).
 *   - Session,  isOnboarded → Main app.
 *
 * Both flags are needed because:
 *   - Session alone can exist for a returning user mid-onboarding.
 *   - isOnboarded alone is a stale persisted flag if the user has been
 *     signed out elsewhere (token expired + refresh failed).
 */
export const RootNavigator: React.FC = () => {
  const session = useAuthStore((s) => s.session);
  const isOnboarded = useAuthStore((s) => s.isOnboarded);

  const showMain = !!session && isOnboarded;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!showMain ? (
        <Stack.Screen name="Onboarding" component={OnboardingNavigator} />
      ) : (
        <>
          <Stack.Screen name="Main" component={MainTabNavigator} />
          <Stack.Screen
            name="Chat"
            component={ChatScreen}
            options={{
              animation: 'slide_from_bottom',
              presentation: 'modal',
            }}
          />
        </>
      )}
    </Stack.Navigator>
  );
};
