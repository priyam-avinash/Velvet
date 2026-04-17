// Velvet – verify-otp Edge Function
// Verifies the OTP with MSG91, then creates or retrieves the Supabase auth user,
// upserts the profile row, and returns a Supabase JWT.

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
    const { sessionToken, otp, phone } = await req.json();

    if (!sessionToken || !otp || !phone) {
      return new Response(JSON.stringify({ error: 'sessionToken, otp, and phone required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const normalised = phone.replace(/\s+/g, '');
    if (!/^\+91\d{10}$/.test(normalised)) {
      return new Response(JSON.stringify({ error: 'invalid phone number' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── 1. Verify OTP with MSG91 ──────────────────────────────
    const msg91Key = Deno.env.get('MSG91_API_KEY')!;
    const verifyRes = await fetch(
      `https://control.msg91.com/api/v5/otp/verify?request_id=${encodeURIComponent(sessionToken)}&otp=${encodeURIComponent(otp)}`,
      {
        method: 'GET',
        headers: { authkey: msg91Key },
      },
    );

    const verifyData = await verifyRes.json();

    if (!verifyRes.ok || verifyData.type !== 'success') {
      return new Response(JSON.stringify({ error: 'invalid or expired OTP' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── 2. Admin Supabase client (service role) ───────────────
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_KEY')!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const phoneHash = await hashPhone(normalised);

    // ── 3. Find or create the auth user keyed by phone_hash ──
    // We use email-style identity: <phoneHash>@velvet.internal
    // This avoids storing any real PII in auth.users.
    const fakeEmail = `${phoneHash}@velvet.internal`;
    const tempPassword = crypto.randomUUID(); // only used on first sign-up

    let userId: string;
    let isNewUser = false;

    const { data: existingUser } = await supabase.auth.admin.listUsers();
    const found = existingUser?.users?.find((u) => u.email === fakeEmail);

    if (found) {
      userId = found.id;
    } else {
      const { data: created, error: createErr } = await supabase.auth.admin.createUser({
        email: fakeEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { phoneHash },
      });

      if (createErr || !created?.user) {
        console.error('createUser error:', createErr?.message);
        return new Response(JSON.stringify({ error: 'failed to create user' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      userId = created.user.id;
      isNewUser = true;
    }

    // ── 4. Upsert profile row ────────────────────────────────
    if (isNewUser) {
      await supabase.from('profiles').upsert(
        {
          id: userId,
          phone_hash: phoneHash,
          codename: '',    // filled during onboarding
          is_verified: true,
        },
        { onConflict: 'id' },
      );
    }

    // ── 5. Generate a short-lived session for the app ────────
    const { data: session, error: sessionErr } =
      await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email: fakeEmail,
      });

    if (sessionErr || !session) {
      console.error('session error:', sessionErr?.message);
      return new Response(JSON.stringify({ error: 'failed to create session' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Sign in with the generated token to get access + refresh tokens
    const { data: signIn, error: signInErr } = await supabase.auth.verifyOtp({
      email: fakeEmail,
      token: session.properties?.hashed_token ?? '',
      type: 'magiclink',
    });

    // Fallback: return a direct admin sign-in token
    if (signInErr || !signIn?.session) {
      // Exchange via admin sign-in (less elegant but reliable in edge environments)
      const { data: adminSignIn, error: adminErr } =
        await supabase.auth.admin.createSession(userId);

      if (adminErr || !adminSignIn?.session) {
        return new Response(JSON.stringify({ error: 'authentication failed' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(
        JSON.stringify({
          accessToken: adminSignIn.session.access_token,
          refreshToken: adminSignIn.session.refresh_token,
          userId,
          isNewUser,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({
        accessToken: signIn.session.access_token,
        refreshToken: signIn.session.refresh_token,
        userId,
        isNewUser,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('verify-otp error:', err);
    return new Response(JSON.stringify({ error: 'internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
