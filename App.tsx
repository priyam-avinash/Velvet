import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';

import { C } from './src/constants/colors';
import { RootNavigator } from './src/navigation/RootNavigator';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000 },
  },
});

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    'CormorantGaramond': require('./assets/fonts/CormorantGaramond-Regular.ttf'),
    'CormorantGaramond-Italic': require('./assets/fonts/CormorantGaramond-Italic.ttf'),
    'CormorantGaramond-Light': require('./assets/fonts/CormorantGaramond-Light.ttf'),
    'CormorantGaramond-LightItalic': require('./assets/fonts/CormorantGaramond-LightItalic.ttf'),
    'CormorantGaramond-Medium': require('./assets/fonts/CormorantGaramond-Medium.ttf'),
    'DMSans': require('./assets/fonts/DMSans-Regular.ttf'),
    'DMSans-Light': require('./assets/fonts/DMSans-Light.ttf'),
    'DMSans-Medium': require('./assets/fonts/DMSans-Medium.ttf'),
    'DMSans-SemiBold': require('./assets/fonts/DMSans-SemiBold.ttf'),
  });

  React.useEffect(() => {
    if (fontError) console.warn('[fonts] failed:', fontError);
  }, [fontError]);

  // Fail open: if fonts error, still render the app (system font fallback)
  // so the user isn't stuck on a permanent spinner.
  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={C.gold} size="large" />
      </View>
    );
  }

  return (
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
