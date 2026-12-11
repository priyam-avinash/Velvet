import { supabase } from '../lib/supabase';
import type { Profile, ProfilePrompt, ProfilePhoto } from '../types/database';
import type { UserMode, MemberTier } from '../types/database';

export interface FullProfile extends Profile {
  prompts: ProfilePrompt[];
  photos: ProfilePhoto[];
  openTo: string[];
}

export interface UpdateProfilePayload {
  codename?: string;
  age?: number;
  city?: string;
  neighbourhood?: string;
  mode?: UserMode;
  lifestyle_tier?: number;
  veil_enabled?: boolean;
  ghost_mode?: boolean;
  voice_intro_url?: string;
  comm_style?: string;
}

export async function getProfile(profileId: string): Promise<FullProfile> {
  const [profileRes, promptsRes, photosRes, tagsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', profileId).single(),
    supabase.from('profile_prompts').select('*').eq('profile_id', profileId).order('display_order'),
    supabase.from('profile_photos').select('*').eq('profile_id', profileId).order('display_order'),
    supabase.from('profile_open_to').select('tag').eq('profile_id', profileId),
  ]);

  if (profileRes.error) throw new Error(profileRes.error.message);

  return {
    ...profileRes.data,
    prompts: promptsRes.data ?? [],
    photos: photosRes.data ?? [],
    openTo: (tagsRes.data ?? []).map((t) => t.tag),
  };
}

export async function getMyProfile(): Promise<FullProfile> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');
  return getProfile(user.id);
}

/**
 * Onboarding completion: upsert the profiles row for the authenticated user.
 * Called once at the end of the onboarding wizard. Idempotent — safe to
 * re-run if the final screen retries.
 */
export interface CreateProfilePayload {
  codename: string;
  mode: UserMode;
  gender?: 'male' | 'female' | 'nonbinary' | 'other' | null;
  preferred_genders?: string[];
  lifestyle_tier?: number;
  comm_style?: string;
  has_voice_intro?: boolean;
  age?: number;
  city?: string;
  birth_date: string;
  tos_accepted_at: string;
  tos_version: string;
}

export async function createOrUpdateProfileFromOnboarding(
  payload: CreateProfilePayload,
): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // The schema's `trg_auth_user_created` trigger inserts a stub profiles
  // row at signup. We UPDATE it here. If for any reason that trigger
  // didn't fire we fall back to upsert.
  const updatePayload = {
    codename: payload.codename,
    mode: payload.mode,
    gender: payload.gender ?? null,
    preferred_genders: payload.preferred_genders ?? [],
    lifestyle_tier: payload.lifestyle_tier ?? 1,
    comm_style: payload.comm_style ?? null,
    voice_intro_url: payload.has_voice_intro ? '' : null,
    city: payload.city ?? null,
    birth_date: payload.birth_date,
    tos_accepted_at: payload.tos_accepted_at,
    tos_version: payload.tos_version,
    veil_enabled: true,
    ghost_mode: false,
  };

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      { id: user.id, ...updatePayload },
      { onConflict: 'id' },
    )
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Stash preferred_genders as profile_open_to-style rows (or a new table).
  // For now we keep it on the profile via a side-table call only if non-empty.
  // We'll formalise the schema in Phase 2.
  return data;
}

export async function updateProfile(payload: UpdateProfilePayload): Promise<Profile> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', user.id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function setOpenToTags(tags: string[]): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  await supabase.from('profile_open_to').delete().eq('profile_id', user.id);

  if (tags.length > 0) {
    const { error } = await supabase.from('profile_open_to').insert(
      tags.map((tag) => ({ profile_id: user.id, tag })),
    );
    if (error) throw new Error(error.message);
  }
}

export async function setPrompts(
  prompts: { question: string; answer: string }[],
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  await supabase.from('profile_prompts').delete().eq('profile_id', user.id);

  if (prompts.length > 0) {
    const { error } = await supabase.from('profile_prompts').insert(
      prompts.map((p, i) => ({ profile_id: user.id, ...p, display_order: i })),
    );
    if (error) throw new Error(error.message);
  }
}

export interface DiscoveryProfile extends Profile {
  prompts: Pick<ProfilePrompt, 'question' | 'answer'>[];
  openTo: string[];
}

export interface DiscoveryFilters {
  /** If true, only show profiles flagged is_verified=true. Default: false */
  verifiedOnly?: boolean;
  /** mode filter: 'discreet' | 'acquaintance' | 'both' | undefined (no filter) */
  mode?: 'discreet' | 'acquaintance' | 'both';
}

export async function getDiscoveryFeed(
  limit = 20,
  filters: DiscoveryFilters = {},
): Promise<DiscoveryProfile[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Profiles the user has already swiped
  const { data: swiped } = await supabase
    .from('swipes')
    .select('swiped_id')
    .eq('swiper_id', user.id);

  const swipedIdsRaw = ((swiped ?? []) as Array<{ swiped_id: string }>).map(
    (s) => s.swiped_id,
  );
  // Always exclude self
  const exclude = [user.id, ...swipedIdsRaw];

  let query = supabase
    .from('profiles')
    .select(
      '*, profile_prompts(question, answer, display_order), profile_open_to(tag)',
    )
    .eq('ghost_mode', false)
    .is('deleted_at', null)
    .neq('id', user.id);

  // Postgrest's `.in()` filter on an empty array would mean "match nothing".
  // For the *exclusion* case we use `.not('id','in', tuple)` only when we
  // have ids; an empty exclusion list means "exclude only self" which the
  // .neq above already handles.
  if (exclude.length > 1) {
    // PostgREST expects bare UUIDs with no quoting: (uuid1,uuid2)
    query = query.not('id', 'in', `(${exclude.join(',')})`);
  }

  // Verified filter is opt-in for v1. Once we have manual verification,
  // we'll flip this default to true on the public/free tier.
  if (filters.verifiedOnly) {
    query = query.eq('is_verified', true);
  }

  if (filters.mode && filters.mode !== 'both') {
    query = query.in('mode', [filters.mode, 'both']);
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return ((data ?? []) as any[]).map((row) => ({
    ...row,
    prompts: (row.profile_prompts ?? []).sort(
      (a: any, b: any) => a.display_order - b.display_order,
    ),
    openTo: (row.profile_open_to ?? []).map((t: any) => t.tag),
  }));
}
