import { supabase } from '../lib/supabase';

export interface PurgeResult {
  ok: boolean;
  alreadyPurged?: boolean;
  mediaDeleted?: number;
}

export async function purgeSession(matchId: string): Promise<PurgeResult> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not authenticated');

  const res = await fetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/purge-session`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ matchId }),
    },
  );

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Purge failed');
  return data as PurgeResult;
}
