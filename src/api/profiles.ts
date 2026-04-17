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

export async function getDiscoveryFeed(limit = 20): Promise<DiscoveryProfile[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  // Profiles the user has already swiped
  const { data: swiped } = await supabase
    .from('swipes')
    .select('swiped_id')
    .eq('swiper_id', user.id);

  const swipedIds = (swiped ?? []).map((s) => s.swiped_id);
  swipedIds.push(user.id); // exclude self

  const { data, error } = await supabase
    .from('profiles')
    .select('*, profile_prompts(question, answer, display_order), profile_open_to(tag)')
    .eq('ghost_mode', false)
    .eq('is_verified', true)
    .not('id', 'in', `(${swipedIds.join(',')})`)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);

  return (data ?? []).map((row: any) => ({
    ...row,
    prompts: (row.profile_prompts ?? []).sort(
      (a: any, b: any) => a.display_order - b.display_order,
    ),
    openTo: (row.profile_open_to ?? []).map((t: any) => t.tag),
  }));
}
