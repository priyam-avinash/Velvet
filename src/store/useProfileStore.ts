import { create } from 'zustand';
import { LifestyleTier, Tier } from '../types';

interface ProfileState {
  veilStatus: boolean;
  ghostMode: boolean;
  lifestyleTier: LifestyleTier;
  memberTier: Tier;
  photoUri: string | null;
  setVeilStatus: (on: boolean) => void;
  setGhostMode: (on: boolean) => void;
  setLifestyleTier: (tier: LifestyleTier) => void;
  setPhotoUri: (uri: string | null) => void;
}

export const useProfileStore = create<ProfileState>((set) => ({
  veilStatus: true,
  ghostMode: false,
  lifestyleTier: 1,
  memberTier: 'pearl',
  photoUri: null,

  setVeilStatus: (veilStatus) => set({ veilStatus }),
  setGhostMode: (ghostMode) => set({ ghostMode }),
  setLifestyleTier: (lifestyleTier) => set({ lifestyleTier }),
  setPhotoUri: (photoUri) => set({ photoUri }),
}));
