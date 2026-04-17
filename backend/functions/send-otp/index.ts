// Velvet – send-otp Edge Function
// Receives a phone number, hashes it, sends OTP via MSG91.
// The plain phone number is NEVER logged or persisted.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function hashPhone(phone: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(phone.trim());
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { phone } = await req.json();

    if (!phone || typeof phone !== 'string') {
      return new Response(JSON.stringify({ error: 'phone required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Normalise to E.164 (expect +91XXXXXXXXXX from app)
    const normalised = phone.replace(/\s+/g, '').replace(/^0+/, '');
    if (!/^\+91\d{10}$/.test(normalised)) {
      return new Response(JSON.stringify({ error: 'invalid Indian phone number' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const msg91Key = Deno.env.get('MSG91_API_KEY')!;
    const templateId = Deno.env.get('MSG91_TEMPLATE_ID')!;

    // MSG91 Send OTP endpoint
    const msg91Res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authkey: msg91Key,
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: normalised.replace('+', ''),  // MSG91 expects without +
        otp_length: 6,
        otp_expiry: 10,                        // minutes
      }),
    });

    const msg91Data = await msg91Res.json();

    if (!msg91Res.ok || msg91Data.type === 'error') {
      console.error('MSG91 error:', msg91Data.message ?? 'unknown');
      return new Response(JSON.stringify({ error: 'failed to send OTP' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // phone_hash is sent back so the client can pass it to verify-otp
    // alongside the OTP code — we never return the plain number
    const phoneHash = await hashPhone(normalised);

    return new Response(
      JSON.stringify({ sessionToken: msg91Data.request_id, phoneHash }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('send-otp error:', err);
    return new Response(JSON.stringify({ error: 'internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
