import { supabase } from '../lib/supabase';
import type { Match, RevealRequest, SwipeDirection, RevealReqStatus } from '../types/database';

export interface MatchWithProfile extends Match {
  otherProfileId: string;
}

export async function getMatches(): Promise<MatchWithProfile[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('matches')
    .select('*')
    .or(`profile_a_id.eq.${user.id},profile_b_id.eq.${user.id}`)
    .eq('status', 'matched')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((m) => ({
    ...m,
    otherProfileId: m.profile_a_id === user.id ? m.profile_b_id : m.profile_a_id,
  }));
}

export async function swipe(
  swipedId: string,
  direction: SwipeDirection,
): Promise<{ matched: boolean; matchId?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { error } = await supabase.from('swipes').insert({
    swiper_id: user.id,
    swiped_id: swipedId,
    direction,
  });

  if (error) throw new Error(error.message);

  if (direction === 'pass') return { matched: false };

  // Check if a match was created by the trigger
  const aId = [user.id, swipedId].sort()[0];
  const bId = [user.id, swipedId].sort()[1];

  const { data: match } = await supabase
    .from('matches')
    .select('id')
    .eq('profile_a_id', aId)
    .eq('profile_b_id', bId)
    .eq('status', 'matched')
    .maybeSingle();

  return { matched: !!match, matchId: match?.id };
}

export async function requestReveal(matchId: string, message?: string): Promise<RevealRequest> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { data, error } = await supabase
    .from('reveal_requests')
    .insert({ match_id: matchId, requester_id: user.id, message: message ?? null })
    .select()
    .single();

  if (error) throw new Error(error.message);

  // Also update the match's reveal state for the requester
  const { data: match, error: matchFetchErr } = await supabase
    .from('matches')
    .select('profile_a_id')
    .eq('id', matchId)
    .single();

  if (matchFetchErr || !match) {
    console.error('requestReveal: failed to fetch match for state update:', matchFetchErr?.message);
    // Non-fatal — the reveal_request row was already inserted successfully
    return data;
  }

  const isA = match.profile_a_id === user.id;
  const { error: updateErr } = await supabase
    .from('matches')
    .update(isA ? { reveal_state_a: 'requested' } : { reveal_state_b: 'requested' })
    .eq('id', matchId);

  if (updateErr) {
    console.error('requestReveal: failed to update reveal state:', updateErr.message);
    // Non-fatal — reveal_request row exists, UI will still show pending
  }

  return data;
}

export async function respondToReveal(
  revealRequestId: string,
  matchId: string,
  accept: boolean,
): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const status: RevealReqStatus = accept ? 'accepted' : 'declined';

  await supabase
    .from('reveal_requests')
    .update({ status, responded_at: new Date().toISOString() })
    .eq('id', revealRequestId);

  if (!accept) return;

  // Mark this user's reveal state as accepted on the match
  const { data: match, error: matchFetchErr } = await supabase
    .from('matches')
    .select('profile_a_id')
    .eq('id', matchId)
    .single();

  if (matchFetchErr || !match) {
    console.error('respondToReveal: failed to fetch match for state update:', matchFetchErr?.message);
    return; // Non-fatal
  }

  const isA = match.profile_a_id === user.id;
  const { error: updateErr } = await supabase
    .from('matches')
    .update(isA ? { reveal_state_a: 'accepted' } : { reveal_state_b: 'accepted' })
    .eq('id', matchId);

  if (updateErr) {
    console.error('respondToReveal: failed to update reveal state:', updateErr.message);
  }
  // The check_mutual_reveal trigger sets revealed_at when both sides are 'accepted'
}

export async function getRevealRequests(matchId: string): Promise<RevealRequest[]> {
  const { data, error } = await supabase
    .from('reveal_requests')
    .select('*')
    .eq('match_id', matchId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}
