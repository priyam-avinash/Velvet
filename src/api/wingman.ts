import { supabase } from '../lib/supabase';

export type WingmanMode = 'suggest' | 'rephrase' | 'soften';

export interface WingmanMessage {
  from: 'me' | 'them';
  text: string;
}

export interface WingmanResult {
  suggestion: string;
}

export async function getSuggestion(
  matchId: string,
  messages: WingmanMessage[],
): Promise<WingmanResult> {
  return callWingman({ matchId, messages, mode: 'suggest' });
}

export async function rephrase(
  matchId: string,
  messages: WingmanMessage[],
  draft: string,
): Promise<WingmanResult> {
  return callWingman({ matchId, messages, mode: 'rephrase', draft });
}

export async function soften(
  matchId: string,
  messages: WingmanMessage[],
  draft: string,
): Promise<WingmanResult> {
  return callWingman({ matchId, messages, mode: 'soften', draft });
}

async function callWingman(payload: {
  matchId: string;
  messages: WingmanMessage[];
  mode: WingmanMode;
  draft?: string;
}): Promise<WingmanResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const res = await fetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/wingman`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify(payload),
    },
  );

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Wingman request failed');
  return data as WingmanResult;
}
