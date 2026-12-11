// Velvet – vanish-sweep Edge Function
// Called every minute by pg_cron (see docs/RELEASE.md). Finds media
// messages whose timer has run out since they were opened, deletes the
// object from R2 and blanks the row. Realtime then removes the bubble.
//
// Auth: header `x-cron-secret` must equal the CRON_SECRET function secret.
// Deploy with --no-verify-jwt.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { adminClient, corsHeaders, deleteR2Objects, json } from '../_shared/util.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) {
    return json({ error: 'unauthorized' }, 401);
  }

  try {
    const admin = adminClient();
    const { data: due, error } = await admin.rpc('velvet_due_vanishes', { _limit: 500 });
    if (error) throw error;

    const rows = (due ?? []) as Array<{ id: string; media_url: string | null }>;
    if (rows.length === 0) return json({ ok: true, vanished: 0 });

    await deleteR2Objects(rows.map((r) => r.media_url ?? '').filter(Boolean));

    const { error: updErr } = await admin
      .from('messages')
      .update({ vanished_at: new Date().toISOString(), media_url: null, content: null })
      .in('id', rows.map((r) => r.id));
    if (updErr) throw updErr;

    return json({ ok: true, vanished: rows.length });
  } catch (err) {
    console.error('vanish-sweep error:', err);
    return json({ error: 'internal server error' }, 500);
  }
});
