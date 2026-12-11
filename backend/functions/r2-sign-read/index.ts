// Velvet – r2-sign-read Edge Function
// Returns a short-lived signed GET URL for a chat media object — only if
// the caller can see a live (not vanished) message that references it.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { corsHeaders, isDev, json, requireUser, signR2, userClient } from '../_shared/util.ts';

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);

  try {
    const auth = await requireUser(req);
    if (auth instanceof Response) return auth;

    const body = await req.json().catch(() => ({})) as { key?: string; expiresIn?: number };
    const key = body.key;
    if (!key || typeof key !== 'string' || !key.startsWith('chats/') || key.includes('..')) {
      return json({ error: 'invalid key' }, 400);
    }
    const expiresIn = Math.min(Math.max(Number(body.expiresIn) || 300, 30), 900);

    // RLS on messages restricts this to match participants.
    const { data: msg } = await userClient(auth.authHeader)
      .from('messages')
      .select('id')
      .eq('media_url', key)
      .is('vanished_at', null)
      .limit(1)
      .maybeSingle();
    if (!msg) return json({ error: 'not found' }, 404);

    if (isDev()) return json({ url: 'https://dev-media.local/mock' });

    return json({ url: await signR2(key, 'GET', expiresIn) });
  } catch (err) {
    console.error('r2-sign-read error:', err);
    return json({ error: 'internal server error' }, 500);
  }
});
