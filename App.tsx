import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as ScreenCapture from 'expo-screen-capture';
import { Platform } from 'react-native';

import { C } from './src/constants/colors';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { initSentry } from './src/lib/sentry';
import { supabase, bindSupabaseAppStateRefresh } from './src/lib/supabase';
import { useAuthStore } from './src/store/useAuthStore';

// Initialise Sentry once, at module load — not inside a component, so we
// catch render errors that happen before React mounts.
initSentry();
bindSupabaseAppStateRefresh();

// Blur Velvet in the iOS app switcher so chats never show in the preview.
if (Platform.OS === 'ios') {
  ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => undefined);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000 },
  },
});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond: require('./assets/fonts/CormorantGaramond-Regular.ttf'),
    'CormorantGaramond-Italic': require('./assets/fonts/CormorantGaramond-Italic.ttf'),
    'CormorantGaramond-Light': require('./assets/fonts/CormorantGaramond-Light.ttf'),
    'CormorantGaramond-LightItalic': require('./assets/fonts/CormorantGaramond-LightItalic.ttf'),
    'CormorantGaramond-Medium': require('./assets/fonts/CormorantGaramond-Medium.ttf'),
    DMSans: require('./assets/fonts/DMSans-Regular.ttf'),
    'DMSans-Light': require('./assets/fonts/DMSans-Light.ttf'),
    'DMSans-Medium': require('./assets/fonts/DMSans-Medium.ttf'),
    'DMSans-SemiBold': require('./assets/fonts/DMSans-SemiBold.ttf'),
  });

  const setSession = useAuthStore((s) => s.setSession);
  const hasHydrated = useAuthStore((s) => s.hasHydrated);

  useEffect(() => {
    if (fontError) console.warn('[fonts] failed:', fontError);
  }, [fontError]);

  // ── Auth bootstrap ─────────────────────────────────────────────
  // 1. Pull whatever session AsyncStorage already has and push it into the
  //    store so RootNavigator picks the right stack on first paint.
  // 2. Subscribe to auth changes (SIGNED_IN, SIGNED_OUT, TOKEN_REFRESHED,
  //    USER_UPDATED) and keep the store mirrored.
  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) setSession(data.session);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setSession(session);

      // On hard sign-out, also clear onboarding draft so the next user
      // starts fresh — but keep storage write minimal (no mass purge).
      if (_event === 'SIGNED_OUT') {
        useAuthStore.getState().reset();
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [setSession]);

  // Fail open: if fonts error, still render the app (system font fallback)
  // so the user isn't stuck on a permanent spinner. We also wait for store
  // rehydration so RootNavigator doesn't flash the wrong stack.
  if ((!fontsLoaded && !fontError) || !hasHydrated) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={C.gold} size="large" />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <NavigationContainer>
              <StatusBar style="light" />
              <RootNavigator />
            </NavigationContainer>
          </QueryClientProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  loading: {
    flex: 1,
    backgroundColor: C.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
