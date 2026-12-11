// Velvet – delete-account Edge Function
// Permanently deletes the caller's account: profile photos and voice intro
// in Storage, chat media from their conversations in R2, then the auth user. Deleting the
// auth user cascades to profiles, swipes, matches, messages, reveals,
// blocks and the user's own reports (Postgres FKs, ON DELETE CASCADE).
// Required by App Store guideline 5.1.1(v) and Google Play's data deletion policy.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminClient, corsHeaders, deleteR2Objects, json, requireUser } from '../_shared/util.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  try {
    const auth = await requireUser(req);
    if (auth instanceof Response) return auth;
    const uid = auth.user.id;

    const body = await req.json().catch(() => ({})) as { confirm?: string };
    if (body.confirm !== 'DELETE') return json({ error: 'confirmation required' }, 400);

    const admin = adminClient();

    // 1. Storage: <uid>/photos/* and <uid>/voice/*
    for (const folder of ['photos', 'voice']) {
      const { data: files } = await admin.storage.from('profile-media').list(`${uid}/${folder}`, { limit: 1000 });
      const paths = (files ?? []).map((f) => `${uid}/${folder}/${f.name}`);
      if (paths.length) {
        const { error } = await admin.storage.from('profile-media').remove(paths);
        if (error) console.error('storage remove error:', error.message);
      }
    }

    // 2. R2: all chat media in this user's matches (the cascade below
    //    deletes those message rows, so nothing would point at them again)
    const { data: myMatches } = await admin
      .from('matches')
      .select('id')
      .or(`profile_a_id.eq.${uid},profile_b_id.eq.${uid}`);
    const matchIds = (myMatches ?? []).map((m) => m.id as string);
    if (matchIds.length) {
      const { data: media } = await admin
        .from('messages')
        .select('media_url')
        .in('match_id', matchIds)
        .not('media_url', 'is', null);
      await deleteR2Objects((media ?? []).map((m) => m.media_url as string));
    }

    // 3. Auth user (cascades through the schema)
    const { error: delErr } = await admin.auth.admin.deleteUser(uid);
    if (delErr) throw delErr;

    return json({ ok: true });
  } catch (err) {
    console.error('delete-account error:', err);
    return json({ error: 'internal server error' }, 500);
  }
});
