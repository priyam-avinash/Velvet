import { create } from 'zustand';
import { OnboardingStep, UserProfile, Mode, LifestyleTier, Gender } from '../types';
import { getCodename } from '../utils/codename';

interface AuthState {
  phone: string;
  isVerified: boolean;
  onboardingStep: OnboardingStep;
  isOnboarded: boolean;
  userProfile: UserProfile;
  setPhone: (phone: string) => void;
  setVerified: (v: boolean) => void;
  setOnboardingStep: (step: OnboardingStep) => void;
  setOnboarded: (v: boolean) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
}

const DEFAULT_PROFILE: UserProfile = {
  phone: '',
  codename: getCodename(Math.floor(Math.random() * 15)),
  mode: null,
  gender: null,
  preferredGenders: [],
  openTo: [],
  lifestyle: null,
  commStyle: null,
  hasVoiceIntro: false,
};

export const useAuthStore = create<AuthState>((set) => ({
  phone: '',
  isVerified: false,
  onboardingStep: 'phone',
  isOnboarded: false,
  userProfile: DEFAULT_PROFILE,

  setPhone: (phone) => set({ phone }),
  setVerified: (isVerified) => set({ isVerified }),
  setOnboardingStep: (onboardingStep) => set({ onboardingStep }),
  setOnboarded: (isOnboarded) => set({ isOnboarded }),
  updateProfile: (patch) =>
    set((s) => ({ userProfile: { ...s.userProfile, ...patch } })),
}));
