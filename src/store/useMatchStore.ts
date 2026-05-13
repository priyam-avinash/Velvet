import { create } from 'zustand';
import { Profile, RevealState } from '../types';

interface MatchState {
  matches: Profile[];
  activeFilters: string[];
  addMatch: (profile: Profile) => void;
  removeMatch: (id: number) => void;
  setFilters: (filters: string[]) => void;
  updateRevealState: (profileId: number, state: RevealState) => void;
}

export const useMatchStore = create<MatchState>((set) => ({
  matches: [],
  activeFilters: ['All'],

  addMatch: (profile) =>
    set((s) => ({
      matches: s.matches.find((m) => m.id === profile.id)
        ? s.matches
        : [profile, ...s.matches],
    })),

  removeMatch: (id) =>
    set((s) => ({ matches: s.matches.filter((m) => m.id !== id) })),

  setFilters: (activeFilters) => set({ activeFilters }),

  updateRevealState: (profileId, state) =>
    set((s) => ({
      matches: s.matches.map((m) =>
        m.id === profileId ? { ...m, revealState: state } : m
      ),
    })),
}));
