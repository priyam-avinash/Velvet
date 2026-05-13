// Velvet – purge-session Edge Function
// Permanently erases a match: all messages, all media from R2,
// sets match status to purged, clears reveal state.
// This action is irreversible.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.17';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function deleteR2Objects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;

  const r2 = new AwsClient({
    accessKeyId: Deno.env.get('R2_ACCESS_KEY')!,
    secretAccessKey: Deno.env.get('R2_SECRET_KEY')!,
    service: 's3',
    region: 'auto',
  });

  const accountId = Deno.env.get('R2_ACCOUNT_ID')!;
  const bucket = Deno.env.get('R2_BUCKET_NAME')!;
  const endpoint = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;

  // R2 supports batch delete (up to 1000 keys per request)
  const chunks: string[][] = [];
  for (let i = 0; i < keys.length; i += 1000) {
    chunks.push(keys.slice(i, i + 1000));
  }

  for (const chunk of chunks) {
    const body = `<?xml version="1.0" encoding="UTF-8"?>
<Delete>
  ${chunk.map((k) => `<Object><Key>${k}</Key></Object>`).join('\n  ')}
</Delete>`;

    const res = await r2.fetch(`${endpoint}?delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/xml' },
      body,
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('R2 batch delete error:', text);
      // Continue — don't abort the whole purge if R2 is flaky
    }
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { matchId } = await req.json() as { matchId: string };
    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!matchId || !UUID_REGEX.test(matchId)) {
      return new Response(JSON.stringify({ error: 'matchId must be a valid UUID' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── 1. Verify participant ────────────────────────────────
    const { data: match, error: matchErr } = await supabase
      .from('matches')
      .select('id, profile_a_id, profile_b_id, status')
      .eq('id', matchId)
      .single();

    if (matchErr || !match) {
      return new Response(JSON.stringify({ error: 'match not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (match.profile_a_id !== user.id && match.profile_b_id !== user.id) {
      return new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (match.status === 'purged') {
      return new Response(JSON.stringify({ ok: true, alreadyPurged: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── 2. Collect media R2 keys before deletion ─────────────
    const { data: mediaMessages } = await supabase
      .from('messages')
      .select('id, media_url')
      .eq('match_id', matchId)
      .not('media_url', 'is', null);

    // Extract R2 object keys from signed URLs or raw paths
    const r2Keys: string[] = (mediaMessages ?? [])
      .map((m) => {
        try {
          const url = new URL(m.media_url!);
          // Object key is the pathname without leading slash
          return url.pathname.replace(/^\/+/, '');
        } catch {
          // Treat as a raw key if not a full URL
          return m.media_url!;
        }
      })
      .filter(Boolean);

    // ── 3. Use service-role client for bulk delete ───────────
    const adminClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_KEY')!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    // Delete all messages (cascades to reveal_requests via FK)
    const { error: msgDelErr } = await adminClient
      .from('messages')
      .delete()
      .eq('match_id', matchId);

    if (msgDelErr) {
      console.error('message delete error:', msgDelErr.message);
    }

    // Delete reveal requests
    await adminClient.from('reveal_requests').delete().eq('match_id', matchId);

    // ── 4. Mark match as purged, clear reveal state ──────────
    const { error: updateErr } = await adminClient
      .from('matches')
      .update({
        status: 'purged',
        reveal_state_a: 'none',
        reveal_state_b: 'none',
        revealed_at: null,
      })
      .eq('id', matchId);

    if (updateErr) {
      console.error('match update error:', updateErr.message);
    }

    // ── 5. Delete media from R2 ──────────────────────────────
    await deleteR2Objects(r2Keys);

    return new Response(
      JSON.stringify({ ok: true, mediaDeleted: r2Keys.length }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('purge-session error:', err);
    return new Response(JSON.stringify({ error: 'internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
