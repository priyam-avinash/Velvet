// Velvet – r2-sign-read Edge Function
// Dev mode: return mock signed URL
// Prod mode: generate a signed R2 GET URL (short-lived, safe to share with client)

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.17';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

    const isDev = Deno.env.get('ENVIRONMENT') === 'development';

    const body = await req.json().catch(() => ({})) as { key?: string; expiresIn?: number };
    const { key, expiresIn = 300 } = body;
    if (!key || typeof key !== 'string') {
      return new Response(JSON.stringify({ error: 'key required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (isDev) {
      return new Response(
        JSON.stringify({ url: 'https://dev-media.local/mock' }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const r2 = new AwsClient({
      accessKeyId: Deno.env.get('R2_ACCESS_KEY')!,
      secretAccessKey: Deno.env.get('R2_SECRET_KEY')!,
      service: 's3',
      region: 'auto',
    });

    const accountId = Deno.env.get('R2_ACCOUNT_ID')!;
    const bucket = Deno.env.get('R2_BUCKET_NAME')!;
    const url = `https://${accountId}.r2.cloudflarestorage.com/${bucket}/${key}`;

    const signed = await r2.sign(
      new Request(url, { method: 'GET' }),
      { aws: { signQuery: true, allHeaders: true, expiresIn } },
    );

    return new Response(
      JSON.stringify({ url: signed.url }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('r2-sign-read error:', err);
    return new Response(JSON.stringify({ error: 'internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
