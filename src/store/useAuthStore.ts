import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, User } from '@supabase/supabase-js';
import { OnboardingStep, UserProfile } from '../types';
import { getCodename } from '../utils/codename';

interface AuthState {
  // Real auth state (mirrored from Supabase via onAuthStateChange)
  session: Session | null;
  user: User | null;

  // Hydration / contact channel
  email: string;
  phone: string; // legacy — kept for type compatibility, not collected anymore
  isVerified: boolean;
  hasHydrated: boolean;

  // Onboarding flow
  onboardingStep: OnboardingStep;
  isOnboarded: boolean;
  userProfile: UserProfile;

  // Actions
  setSession: (s: Session | null) => void;
  setEmail: (email: string) => void;
  setPhone: (phone: string) => void;
  setVerified: (v: boolean) => void;
  setOnboardingStep: (step: OnboardingStep) => void;
  setOnboarded: (v: boolean) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  setHasHydrated: (v: boolean) => void;
  reset: () => void;
}

const makeDefaultProfile = (): UserProfile => ({
  phone: '',
  codename: getCodename(Math.floor(Math.random() * 15)),
  mode: null,
  gender: null,
  preferredGenders: [],
  openTo: [],
  lifestyle: null,
  commStyle: null,
  hasVoiceIntro: false,
  birthDate: null,
  tosAcceptedAt: null,
  tosVersion: null,
});

const buildInitial = () => ({
  session: null as Session | null,
  user: null as User | null,
  email: '',
  phone: '',
  isVerified: false,
  hasHydrated: false,
  onboardingStep: 'phone' as OnboardingStep,
  isOnboarded: false,
  userProfile: makeDefaultProfile(),
});

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      ...buildInitial(),

      setSession: (session) => set({ session, user: session?.user ?? null }),
      setEmail: (email) => set({ email }),
      setPhone: (phone) => set({ phone }),
      setVerified: (isVerified) => set({ isVerified }),
      setOnboardingStep: (onboardingStep) => set({ onboardingStep }),
      setOnboarded: (isOnboarded) => set({ isOnboarded }),
      updateProfile: (patch) =>
        set((s) => ({ userProfile: { ...s.userProfile, ...patch } })),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
      reset: () => set({ ...buildInitial(), hasHydrated: true }),
    }),
    {
      name: 'velvet.auth',
      storage: createJSONStorage(() => AsyncStorage),
      // Supabase already persists session/user via its own storage entry.
      // We persist onboarding progress + profile draft only.
      partialize: (state) => ({
        email: state.email,
        phone: state.phone,
        onboardingStep: state.onboardingStep,
        isOnboarded: state.isOnboarded,
        userProfile: state.userProfile,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
