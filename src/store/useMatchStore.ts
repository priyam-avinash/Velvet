import { create } from 'zustand';
import { Profile, RevealState } from '../types';

interface RevealRequest {
  profileId: number;
  message: string;
  sentAt: number;
}

interface MatchState {
  matches: Profile[];
  activeFilters: string[];
  revealRequests: RevealRequest[];
  addMatch: (profile: Profile) => void;
  removeMatch: (id: number) => void;
  setFilters: (filters: string[]) => void;
  sendRevealRequest: (profileId: number, message: string) => void;
  updateRevealState: (profileId: number, state: RevealState) => void;
}

export const useMatchStore = create<MatchState>((set) => ({
  matches: [],
  activeFilters: ['All'],
  revealRequests: [],

  addMatch: (profile) =>
    set((s) => ({
      matches: s.matches.find((m) => m.id === profile.id)
        ? s.matches
        : [profile, ...s.matches],
    })),

  removeMatch: (id) =>
    set((s) => ({ matches: s.matches.filter((m) => m.id !== id) })),

  setFilters: (activeFilters) => set({ activeFilters }),

  sendRevealRequest: (profileId, message) =>
    set((s) => ({
      revealRequests: [
        ...s.revealRequests,
        { profileId, message, sentAt: Date.now() },
      ],
    })),

  updateRevealState: (profileId, state) =>
    set((s) => ({
      matches: s.matches.map((m) =>
        m.id === profileId ? { ...m, revealState: state } : m
      ),
    })),
}));
