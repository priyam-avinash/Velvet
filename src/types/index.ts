export type Mode = 'discreet' | 'acquaintance' | 'both';
export type Gender = 'male' | 'female' | 'lgbtq';
export type Tier = 'pearl' | 'onyx' | 'obsidian' | 'velvet';
export type RevealState = 'none' | 'pending' | 'revealed';
export type LifestyleTier = 1 | 2 | 3 | 4;
export type OnboardingStep =
  | 'phone'
  | 'otp'
  | 'age'
  | 'persona'
  | 'codename'
  | 'gender'
  | 'preferredGender'
  | 'voice'
  | 'openTo'
  | 'lifestyle'
  | 'done';

export interface Profile {
  id: number;
  dbId?: string;       // real Supabase UUID — used for all API calls
  codename?: string;   // member's chosen codename (from profiles.codename)
  matchId?: string;    // UUID of the match row between this user and the viewer
  age: number;
  city: string;
  mode: Mode;
  tier: Tier;
  accentColor: string;
  gradient: string;
  lifestyle: LifestyleTier;
  verified: boolean;
  hasVoice: boolean;
  prompts: Prompt[];
  commStyle: string;
  openTo: string[];
  isVeiled: boolean;
  revealState: RevealState;
  realName?: string;
  lastMsg?: string;
  lastTime?: string;
  unread?: number;
}

export interface Prompt {
  q: string;
  a: string;
}

export interface Match {
  id: number;
  profileId: number;
  revealState: RevealState;
  connectedAt: number;
}

export type MessageType = 'text' | 'voice' | 'image' | 'video';

export interface TimerOption {
  label: string;
  sec: number;
}

export interface Message {
  id: string | number;
  matchId: string | number;
  from: 'me' | 'them';
  type: MessageType;
  text?: string;
  duration?: string;
  timer?: TimerOption;
  ts: number;
  /** ms timestamp when the other party opened a media message (from DB viewed_at) */
  viewedAt?: number;
  /** seconds until the media vanishes after being opened (from DB vanish_after_seconds) */
  vanishAfterSec?: number;
  /** R2 object key for image / video / voice messages */
  mediaKey?: string;
}

export interface UserProfile {
  phone: string;
  codename: string;
  mode: Mode | null;
  gender: Gender | null;
  preferredGenders: Gender[];
  openTo: string[];
  lifestyle: LifestyleTier | null;
  commStyle: string | null;
  hasVoiceIntro: boolean;
  birthDate?: string | null;      // yyyy-mm-dd, 18+ checked on the Age step
  tosAcceptedAt?: string | null;
  tosVersion?: string | null;
}
