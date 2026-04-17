// Velvet – wingman Edge Function
// AI communication advisor powered by Claude claude-sonnet-4-6.
// Three modes: suggest | rephrase | soften
// Returns only the suggestion string — no explanation, no preamble.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import Anthropic from 'https://esm.sh/@anthropic-ai/sdk@0.27.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type WingmanMode = 'suggest' | 'rephrase' | 'soften';

interface ChatMessage {
  from: 'me' | 'them';
  text: string;
}

const SYSTEM_PROMPT = `You are Wingman — a discreet, eloquent communication advisor inside a private dating app called Velvet. Your role is to help users express themselves with clarity, warmth, and sophistication.

Rules:
- Return only the suggested message text. No preamble, no explanation, no quotation marks, no labels.
- Match the tone of the existing conversation thread — mirror the user's natural voice, slightly elevated.
- Never be crass, overly forward, or desperate.
- Keep responses concise — one to three sentences at most.
- Assume all conversations are between consenting adults seeking meaningful connection.`;

function buildPrompt(mode: WingmanMode, history: ChatMessage[], draft?: string): string {
  const historyText = history
    .map((m) => `${m.from === 'me' ? 'Me' : 'Them'}: ${m.text}`)
    .join('\n');

  switch (mode) {
    case 'suggest':
      return `Conversation so far:\n${historyText}\n\nGenerate a natural, thoughtful reply I could send next. Output only the reply text.`;

    case 'rephrase':
      return `Conversation so far:\n${historyText}\n\nMy draft: "${draft}"\n\nRephrase my draft to be more articulate and engaging while keeping my meaning intact. Output only the rephrased text.`;

    case 'soften':
      return `Conversation so far:\n${historyText}\n\nMy draft: "${draft}"\n\nSoften the tone of my draft — keep the core message but reduce any harshness or bluntness. Output only the softened text.`;
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // ── Auth: verify JWT belongs to a match participant ──────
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

    const { matchId, messages, mode, draft } = await req.json() as {
      matchId: string;
      messages: ChatMessage[];
      mode: WingmanMode;
      draft?: string;
    };

    if (!matchId || !messages || !mode) {
      return new Response(JSON.stringify({ error: 'matchId, messages, and mode required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['suggest', 'rephrase', 'soften'].includes(mode)) {
      return new Response(JSON.stringify({ error: 'mode must be suggest | rephrase | soften' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if ((mode === 'rephrase' || mode === 'soften') && !draft?.trim()) {
      return new Response(JSON.stringify({ error: 'draft required for rephrase/soften' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Verify the user is actually a participant of this match
    const { data: match, error: matchErr } = await supabase
      .from('matches')
      .select('id, profile_a_id, profile_b_id')
      .eq('id', matchId)
      .single();

    if (matchErr || !match) {
      return new Response(JSON.stringify({ error: 'match not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Call Claude ──────────────────────────────────────────
    const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });

    // Use last 20 messages for context to keep token cost low
    const recentHistory = messages.slice(-20);
    const userPrompt = buildPrompt(mode, recentHistory, draft);

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 256,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const suggestion = (response.content[0] as { type: 'text'; text: string }).text.trim();

    return new Response(
      JSON.stringify({ suggestion }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('wingman error:', err);
    return new Response(JSON.stringify({ error: 'internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
