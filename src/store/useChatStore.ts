import { create } from 'zustand';
import { Message, TimerOption } from '../types';

interface PurgeRecord {
  matchId: number;
  purgedAt: number;
}

interface ChatState {
  messages: Record<number, Message[]>;
  timerSettings: Record<number, TimerOption>;
  purgeHistory: PurgeRecord[];
  addMessage: (matchId: number, message: Message) => void;
  setTimer: (matchId: number, timer: TimerOption) => void;
  purgeChat: (matchId: number) => void;
}

const DEFAULT_TIMER: TimerOption = { label: '48h', sec: 172800 };

export const useChatStore = create<ChatState>((set) => ({
  messages: {},
  timerSettings: {},
  purgeHistory: [],

  addMessage: (matchId, message) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [matchId]: [...(s.messages[matchId] ?? []), message],
      },
    })),

  setTimer: (matchId, timer) =>
    set((s) => ({
      timerSettings: { ...s.timerSettings, [matchId]: timer },
    })),

  purgeChat: (matchId) =>
    set((s) => ({
      messages: { ...s.messages, [matchId]: [] },
      purgeHistory: [
        ...s.purgeHistory,
        { matchId, purgedAt: Date.now() },
      ],
    })),
}));
