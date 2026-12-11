// Velvet – r2-sign-upload Edge Function
// Returns a short-lived signed PUT URL for chat media.
// The server chooses the object key (chats/<matchId>/<userId>-<uuid>.<ext>)
// so clients can never overwrite or plant files outside their own match.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { corsHeaders, isDev, json, requireUser, signR2, userClient, UUID_RE } from '../_shared/util.ts';

const ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png', 'heic', 'webp', 'mp4', 'mov', 'm4a', 'aac', 'caf']);

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  try {
    const auth = await requireUser(req);
    if (auth instanceof Response) return auth;
    const { user, authHeader } = auth;

    const body = await req.json().catch(() => ({})) as { matchId?: string; ext?: string };
    const matchId = body.matchId ?? '';
    const ext = (body.ext ?? '').toLowerCase().replace(/^\./, '');

    if (!UUID_RE.test(matchId)) return json({ error: 'matchId must be a valid UUID' }, 400);
    if (!ALLOWED_EXT.has(ext)) return json({ error: 'unsupported file type' }, 422);

    // RLS on matches only returns rows the caller participates in.
    const { data: match } = await userClient(authHeader)
      .from('matches')
      .select('id, status')
      .eq('id', matchId)
      .maybeSingle();
    if (!match || match.status !== 'matched') return json({ error: 'forbidden' }, 403);

    const key = `chats/${matchId}/${user.id}-${crypto.randomUUID()}.${ext}`;

    if (isDev()) return json({ uploadUrl: 'https://dev-upload.local/mock', key });

    const uploadUrl = await signR2(key, 'PUT', 300);
    return json({ uploadUrl, key });
  } catch (err) {
    console.error('r2-sign-upload error:', err);
    return json({ error: 'internal server error' }, 500);
  }
});
