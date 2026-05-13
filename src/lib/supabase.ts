import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import type { Database } from '../types/database';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  // Hard-fail in dev so we surface the misconfig early. In production we still
  // create a stub client so the app doesn't crash at import — auth calls will
  // throw and Sentry will capture.
  if (__DEV__) {
    throw new Error(
      '[supabase] Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in .env',
    );
  }
}

const supabaseStorage = {
  getItem: (key: string) => AsyncStorage.getItem(key),
  setItem: (key: string, value: string) => AsyncStorage.setItem(key, value),
  removeItem: (key: string) => AsyncStorage.removeItem(key),
};

export const supabase = createClient<Database>(
  SUPABASE_URL ?? 'https://placeholder.supabase.co',
  SUPABASE_ANON_KEY ?? 'placeholder',
  {
    auth: {
      storage: supabaseStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // 'implicit' is the right choice for React Native — PKCE needs WebCrypto
      // which RN doesn't ship. For email-OTP we never see a redirect URL
      // anyway, so PKCE buys us nothing here.
      flowType: 'implicit',
    },
    realtime: {
      params: { eventsPerSecond: 5 },
    },
  },
);

/**
 * Refresh the session whenever the app comes back to the foreground.
 * Without this, a session that quietly expired in the background can
 * cause the next API call to 401 and force re-login. Call once at app
 * startup (in App.tsx after Supabase is imported).
 */
let appStateSubscribed = false;
export function bindSupabaseAppStateRefresh() {
  if (appStateSubscribed) return;
  appStateSubscribed = true;
  AppState.addEventListener('change', (state: AppStateStatus) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
