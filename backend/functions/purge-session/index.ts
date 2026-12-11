// Velvet – purge-session Edge Function
// Permanently erases a conversation: all messages, all chat media in R2,
// reveal requests, and marks the match purged. Irreversible.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminClient, corsHeaders, deleteR2Objects, json, requireUser, userClient, UUID_RE } from '../_shared/util.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  try {
    const auth = await requireUser(req);
    if (auth instanceof Response) return auth;
    const { user, authHeader } = auth;

    const { matchId } = await req.json().catch(() => ({})) as { matchId?: string };
    if (!matchId || !UUID_RE.test(matchId)) return json({ error: 'matchId must be a valid UUID' }, 400);

    // 1. Verify participant (RLS-scoped read)
    const { data: match } = await userClient(authHeader)
      .from('matches')
      .select('id, profile_a_id, profile_b_id, status')
      .eq('id', matchId)
      .maybeSingle();
    if (!match) return json({ error: 'match not found' }, 404);
    if (match.profile_a_id !== user.id && match.profile_b_id !== user.id) {
      return json({ error: 'forbidden' }, 403);
    }

    const admin = adminClient();

    // 2. Collect R2 keys (stored as object keys, e.g. chats/<matchId>/…)
    const { data: media } = await admin
      .from('messages')
      .select('media_url')
      .eq('match_id', matchId)
      .not('media_url', 'is', null);
    const keys = (media ?? []).map((m) => m.media_url as string);

    // 3. Delete rows, then mark the match purged
    const { error: msgErr } = await admin.from('messages').delete().eq('match_id', matchId);
    if (msgErr) throw msgErr;
    await admin.from('reveal_requests').delete().eq('match_id', matchId);
    const { error: updErr } = await admin
      .from('matches')
      .update({ status: 'purged', reveal_state_a: 'none', reveal_state_b: 'none', revealed_at: null })
      .eq('id', matchId);
    if (updErr) throw updErr;

    // 4. Media
    const failed = await deleteR2Objects(keys);

    return json({ ok: true, mediaDeleted: keys.length - failed, alreadyPurged: match.status === 'purged' });
  } catch (err) {
    console.error('purge-session error:', err);
    return json({ error: 'internal server error' }, 500);
  }
});
