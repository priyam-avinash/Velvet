import { create } from 'zustand';
import type { Message } from '../types/database';

export type TimerOption = { label: string; sec: number };

interface PurgeRecord {
  matchId: string;
  purgedAt: number;
}

interface ChatState {
  messages: Record<string, Message[]>;
  timerSettings: Record<string, TimerOption>;
  purgeHistory: PurgeRecord[];
  // Set or replace the full message list for a match (used on initial load / pagination)
  setMessages: (matchId: string, messages: Message[]) => void;
  // Append a single incoming message (Realtime INSERT)
  addMessage: (matchId: string, message: Message) => void;
  // Remove a message whose media has vanished (Realtime UPDATE vanished_at set)
  removeVanished: (matchId: string, messageId: string) => void;
  setTimer: (matchId: string, timer: TimerOption) => void;
  purgeChat: (matchId: string) => void;
}

const DEFAULT_TIMER: TimerOption = { label: '48h', sec: 172800 };

export const useChatStore = create<ChatState>((set) => ({
  messages: {},
  timerSettings: {},
  purgeHistory: [],

  setMessages: (matchId, messages) =>
    set((s) => ({
      messages: { ...s.messages, [matchId]: messages },
    })),

  addMessage: (matchId, message) =>
    set((s) => {
      const existing = s.messages[matchId] ?? [];
      // Deduplicate by id (optimistic insert may already have added it)
      if (existing.some((m) => m.id === message.id)) return s;
      return {
        messages: { ...s.messages, [matchId]: [...existing, message] },
      };
    }),

  removeVanished: (matchId, messageId) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [matchId]: (s.messages[matchId] ?? []).filter((m) => m.id !== messageId),
      },
    })),

  setTimer: (matchId, timer) =>
    set((s) => ({
      timerSettings: { ...s.timerSettings, [matchId]: timer },
    })),

  purgeChat: (matchId) =>
    set((s) => ({
      messages: { ...s.messages, [matchId]: [] },
      purgeHistory: [...s.purgeHistory, { matchId, purgedAt: Date.now() }],
    })),
}));
