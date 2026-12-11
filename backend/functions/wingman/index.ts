// Velvet – wingman Edge Function
// AI communication advisor powered by Perplexity sonar.
// Three modes: suggest | rephrase | soften
// Returns only the suggestion string — no explanation, no preamble.

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type WingmanMode = 'suggest' | 'rephrase' | 'soften';

interface ChatMessage {
  from: 'me' | 'them';
  text: string;
}

const MOCK_SUGGESTIONS: Record<WingmanMode, string> = {
  suggest: "There's something about the way you see the world that I find genuinely compelling.",
  rephrase: "I find myself wanting to know you beyond what words can quite capture.",
  soften: "I appreciate your honesty — and I'd love to continue this conversation.",
};

const SYSTEM_PROMPT = `You are Wingman — a discreet, eloquent communication advisor inside a private dating app called Velvet. Your role is to help users express themselves with clarity, warmth, and sophistication.

Rules:
- Return only the suggested message text. No preamble, no explanation, no quotation marks, no labels.
- Match the tone of the existing conversation thread — mirror the user's natural voice, slightly elevated.
- Never be crass, overly forward, or desperate.
- Keep responses concise — one to three sentences at most.
- Assume all conversations are between consenting adults seeking meaningful connection.
- Never suggest anything that pressures, deceives, harasses or sexualises someone, involves money for companionship, or shares personal contact details.
- Do not search the web or cite sources.`;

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
    // ── Auth: verify JWT ─────────────────────────────────────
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

    // ── Dev mode: return mock suggestion ────────────────────
    if (Deno.env.get('ENVIRONMENT') === 'development') {
      return new Response(
        JSON.stringify({ suggestion: MOCK_SUGGESTIONS[mode] }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // ── Verify match participant ─────────────────────────────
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

    const isParticipant = match.profile_a_id === user.id || match.profile_b_id === user.id;
    if (!isParticipant) {
      return new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ── Call Perplexity API (OpenAI-compatible) ──────────────
    const apiKey = Deno.env.get('PERPLEXITY_API_KEY');
    if (!apiKey) throw new Error('PERPLEXITY_API_KEY not set');

    if (!Array.isArray(messages) || (draft && draft.length > 2000)) {
      return new Response(JSON.stringify({ error: 'invalid input' }), {
        status: 422,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const recentHistory = messages
      .slice(-20)
      .filter((m) => m && (m.from === 'me' || m.from === 'them') && typeof m.text === 'string')
      .map((m) => ({ from: m.from, text: m.text.slice(0, 1000) }));
    const userPrompt = buildPrompt(mode, recentHistory, draft);

    const pplxRes = await fetch('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'sonar',
        max_tokens: 256,
        temperature: 0.7,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!pplxRes.ok) {
      const errText = await pplxRes.text();
      console.error('Perplexity error:', errText);
      throw new Error(`Perplexity API error: ${pplxRes.status}`);
    }

    const pplxData = await pplxRes.json();
    const raw: string | undefined = pplxData.choices?.[0]?.message?.content;
    // sonar is a search model — strip any [1]-style citation markers and quotes
    const suggestion = raw
      ?.replace(/\[\d+\]/g, '')
      .replace(/^["“]|["”]$/g, '')
      .trim();
    if (!suggestion) {
      return new Response(JSON.stringify({ error: 'no suggestion' }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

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
