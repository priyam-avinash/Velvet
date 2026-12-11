// ============================================================
// Velvet — Supabase TypeScript types
// ============================================================
// Hand-written to mirror backend/supabase/migrations/0001_init_v2.sql
//
// To regenerate from the live project (recommended once you have CI set up):
//   supabase login                              # one-time
//   supabase link --project-ref <ref>           # one-time
//   supabase gen types typescript --linked > src/types/database.ts
//
// Until then, keep this file in sync by hand whenever schema migrations land.
// ============================================================

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// ── Enums ─────────────────────────────────────────────────────
export type UserMode        = 'discreet' | 'acquaintance' | 'both';
export type MemberTier      = 'pearl' | 'onyx' | 'obsidian' | 'velvet';
export type RevealState     = 'none' | 'requested' | 'accepted';
export type MatchStatus     = 'pending' | 'matched' | 'purged';
export type MessageType     = 'text' | 'voice' | 'image' | 'video';
export type SwipeDirection  = 'like' | 'pass';
export type RevealReqStatus = 'pending' | 'accepted' | 'declined' | 'not_yet';
export type GenderKind      = 'male' | 'female' | 'nonbinary' | 'other';
export type ModerationStatus = 'pending' | 'approved' | 'rejected';
export type ReportStatus    = 'open' | 'resolved' | 'dismissed';

// ── Database shape ────────────────────────────────────────────
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email_hash: string | null;
          phone_hash: string | null;
          codename: string;
          age: number | null;
          city: string | null;
          neighbourhood: string | null;
          mode: UserMode;
          gender: GenderKind | null;
          preferred_genders: string[];
          tier: MemberTier;
          lifestyle_tier: number;
          veil_enabled: boolean;
          ghost_mode: boolean;
          voice_intro_url: string | null;
          comm_style: string | null;
          is_verified: boolean;
          tos_accepted_at: string | null;
          birth_date: string | null;
          tos_version: string | null;
          deleted_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;                                // FK auth.users.id
          email_hash?: string | null;
          phone_hash?: string | null;
          codename: string;
          age?: number | null;
          city?: string | null;
          neighbourhood?: string | null;
          mode?: UserMode;
          gender?: GenderKind | null;
          preferred_genders?: string[];
          tier?: MemberTier;
          lifestyle_tier?: number;
          veil_enabled?: boolean;
          ghost_mode?: boolean;
          voice_intro_url?: string | null;
          comm_style?: string | null;
          is_verified?: boolean;
          tos_accepted_at?: string | null;
          birth_date?: string | null;
          tos_version?: string | null;
          deleted_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [
          {
            foreignKeyName: 'profiles_id_fkey';
            columns: ['id'];
            referencedRelation: 'users';
            referencedColumns: ['id'];
          },
        ];
      };

      profile_prompts: {
        Row: {
          id: string;
          profile_id: string;
          question: string;
          answer: string;
          display_order: number;
        };
        Insert: {
          id?: string;
          profile_id: string;
          question: string;
          answer: string;
          display_order?: number;
        };
        Update: Partial<Database['public']['Tables']['profile_prompts']['Insert']>;
        Relationships: [];
      };

      profile_open_to: {
        Row: {
          id: string;
          profile_id: string;
          tag: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          tag: string;
        };
        Update: Partial<Database['public']['Tables']['profile_open_to']['Insert']>;
        Relationships: [];
      };

      profile_photos: {
        Row: {
          id: string;
          profile_id: string;
          storage_path: string;
          is_revealed_only: boolean;
          moderation_status: ModerationStatus;
          display_order: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          storage_path: string;
          is_revealed_only?: boolean;
          moderation_status?: ModerationStatus;
          display_order?: number;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profile_photos']['Insert']>;
        Relationships: [];
      };

      matches: {
        Row: {
          id: string;
          profile_a_id: string;
          profile_b_id: string;
          status: MatchStatus;
          reveal_state_a: RevealState;
          reveal_state_b: RevealState;
          revealed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_a_id: string;
          profile_b_id: string;
          status?: MatchStatus;
          reveal_state_a?: RevealState;
          reveal_state_b?: RevealState;
          revealed_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['matches']['Insert']>;
        Relationships: [];
      };

      messages: {
        Row: {
          id: string;
          match_id: string;
          sender_id: string;
          type: MessageType;
          content: string | null;
          media_url: string | null;
          vanish_after_seconds: number | null;
          viewed_at: string | null;
          vanished_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          sender_id: string;
          type?: MessageType;
          content?: string | null;
          media_url?: string | null;
          vanish_after_seconds?: number | null;
          viewed_at?: string | null;
          vanished_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['messages']['Insert']>;
        Relationships: [];
      };

      reveal_requests: {
        Row: {
          id: string;
          match_id: string;
          requester_id: string;
          message: string | null;
          status: RevealReqStatus;
          created_at: string;
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          match_id: string;
          requester_id: string;
          message?: string | null;
          status?: RevealReqStatus;
          created_at?: string;
          responded_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['reveal_requests']['Insert']>;
        Relationships: [];
      };

      swipes: {
        Row: {
          id: string;
          swiper_id: string;
          swiped_id: string;
          direction: SwipeDirection;
          created_at: string;
        };
        Insert: {
          id?: string;
          swiper_id: string;
          swiped_id: string;
          direction: SwipeDirection;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['swipes']['Insert']>;
        Relationships: [];
      };

      blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['blocks']['Insert']>;
        Relationships: [];
      };

      reports: {
        Row: {
          id: string;
          reporter_id: string;
          target_id: string;
          reason: string;
          evidence_id: string | null;
          status: ReportStatus;
          created_at: string;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          target_id: string;
          reason: string;
          evidence_id?: string | null;
          status?: ReportStatus;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reports']['Insert']>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      block_user: { Args: { _target: string }; Returns: undefined };
      report_user: {
        Args: {
          _target: string;
          _reason: string;
          _details?: string | null;
          _match?: string | null;
          _block?: boolean;
        };
        Returns: string;
      };
      my_swipe_quota: {
        Args: Record<string, never>;
        Returns: { tier: MemberTier; daily_limit: number; used_today: number; remaining: number }[];
      };
    };
    Enums: {
      user_mode: UserMode;
      member_tier: MemberTier;
      reveal_state: RevealState;
      match_status: MatchStatus;
      message_type: MessageType;
      swipe_direction: SwipeDirection;
      reveal_req_status: RevealReqStatus;
      gender_kind: GenderKind;
    };
    CompositeTypes: { [_ in never]: never };
  };
}

// ── Convenience row types ─────────────────────────────────────
export type Profile        = Database['public']['Tables']['profiles']['Row'];
export type ProfilePrompt  = Database['public']['Tables']['profile_prompts']['Row'];
export type ProfilePhoto   = Database['public']['Tables']['profile_photos']['Row'];
export type Match          = Database['public']['Tables']['matches']['Row'];
export type Message        = Database['public']['Tables']['messages']['Row'];
export type RevealRequest  = Database['public']['Tables']['reveal_requests']['Row'];
export type Swipe          = Database['public']['Tables']['swipes']['Row'];
export type Block          = Database['public']['Tables']['blocks']['Row'];
export type Report         = Database['public']['Tables']['reports']['Row'];
