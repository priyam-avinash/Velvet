// Auto-generated shape mirroring 001_initial_schema.sql
// Run `supabase gen types typescript` to regenerate from a live project.

export type UserMode = 'discreet' | 'acquaintance' | 'both';
export type MemberTier = 'pearl' | 'onyx' | 'obsidian' | 'velvet';
export type RevealState = 'none' | 'requested' | 'accepted';
export type MatchStatus = 'pending' | 'matched' | 'purged';
export type MessageType = 'text' | 'voice' | 'image' | 'video';
export type SwipeDirection = 'like' | 'pass';
export type RevealReqStatus = 'pending' | 'accepted' | 'declined' | 'not_yet';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          phone_hash: string;
          codename: string;
          age: number | null;
          city: string | null;
          neighbourhood: string | null;
          mode: UserMode;
          tier: MemberTier;
          lifestyle_tier: number | null;
          veil_enabled: boolean;
          ghost_mode: boolean;
          voice_intro_url: string | null;
          comm_style: string | null;
          is_verified: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      profile_prompts: {
        Row: {
          id: string;
          profile_id: string;
          question: string;
          answer: string;
          display_order: number;
        };
        Insert: Omit<Database['public']['Tables']['profile_prompts']['Row'], 'id'> & { id?: string };
        Update: Partial<Database['public']['Tables']['profile_prompts']['Insert']>;
      };
      profile_open_to: {
        Row: { id: string; profile_id: string; tag: string };
        Insert: Omit<Database['public']['Tables']['profile_open_to']['Row'], 'id'> & { id?: string };
        Update: Partial<Database['public']['Tables']['profile_open_to']['Insert']>;
      };
      profile_photos: {
        Row: {
          id: string;
          profile_id: string;
          storage_path: string;
          is_revealed_only: boolean;
          display_order: number;
        };
        Insert: Omit<Database['public']['Tables']['profile_photos']['Row'], 'id'> & { id?: string };
        Update: Partial<Database['public']['Tables']['profile_photos']['Insert']>;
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
        Insert: Omit<Database['public']['Tables']['matches']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['matches']['Insert']>;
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
        Insert: Omit<Database['public']['Tables']['messages']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['messages']['Insert']>;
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
        Insert: Omit<Database['public']['Tables']['reveal_requests']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['reveal_requests']['Insert']>;
      };
      swipes: {
        Row: {
          id: string;
          swiper_id: string;
          swiped_id: string;
          direction: SwipeDirection;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['swipes']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['swipes']['Insert']>;
      };
    };
  };
}

// Convenience row types
export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfilePrompt = Database['public']['Tables']['profile_prompts']['Row'];
export type ProfilePhoto = Database['public']['Tables']['profile_photos']['Row'];
export type Match = Database['public']['Tables']['matches']['Row'];
export type Message = Database['public']['Tables']['messages']['Row'];
export type RevealRequest = Database['public']['Tables']['reveal_requests']['Row'];
export type Swipe = Database['public']['Tables']['swipes']['Row'];
