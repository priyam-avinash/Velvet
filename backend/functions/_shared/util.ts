// Velvet – shared helpers for Edge Functions
import { createClient, type SupabaseClient, type User } from 'https://esm.sh/@supabase/supabase-js@2';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.17';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export function isDev(): boolean {
  return Deno.env.get('ENVIRONMENT') === 'development';
}

/** Client that acts as the calling user (RLS applies). */
export function userClient(authHeader: string): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Service-role client (bypasses RLS). Supabase injects
 * SUPABASE_SERVICE_ROLE_KEY into every Edge Function automatically —
 * custom secrets may not start with SUPABASE_, so never rename this.
 */
export function adminClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Resolve the calling user or return a 401 response. */
export async function requireUser(
  req: Request,
): Promise<{ user: User; authHeader: string } | Response> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'unauthorized' }, 401);
  const { data, error } = await userClient(authHeader).auth.getUser();
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);
  return { user: data.user, authHeader };
}

// ── Cloudflare R2 ────────────────────────────────────────────
function r2(): { client: AwsClient; endpoint: string } {
  const client = new AwsClient({
    accessKeyId: Deno.env.get('R2_ACCESS_KEY')!,
    secretAccessKey: Deno.env.get('R2_SECRET_KEY')!,
    service: 's3',
    region: 'auto',
  });
  const endpoint = `https://${Deno.env.get('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com/${Deno.env.get('R2_BUCKET_NAME')}`;
  return { client, endpoint };
}

function encodeKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

export async function signR2(key: string, method: 'GET' | 'PUT', expiresIn: number): Promise<string> {
  const { client, endpoint } = r2();
  const url = new URL(`${endpoint}/${encodeKey(key)}`);
  url.searchParams.set('X-Amz-Expires', String(expiresIn));
  const signed = await client.sign(new Request(url, { method }), { aws: { signQuery: true } });
  return signed.url;
}

/** Delete R2 objects (chat media only). Returns how many deletes failed. */
export async function deleteR2Objects(keys: string[]): Promise<number> {
  const clean = [...new Set(keys.filter((k) => typeof k === 'string' && k.startsWith('chats/')))];
  if (clean.length === 0) return 0;
  const { client, endpoint } = r2();
  let failures = 0;
  for (let i = 0; i < clean.length; i += 10) {
    const results = await Promise.all(
      clean.slice(i, i + 10).map((k) =>
        client.fetch(`${endpoint}/${encodeKey(k)}`, { method: 'DELETE' })
          .then((r) => r.ok || r.status === 404)
          .catch(() => false),
      ),
    );
    failures += results.filter((ok) => !ok).length;
  }
  if (failures) console.error(`R2 delete: ${failures} of ${clean.length} failed`);
  return failures;
}
