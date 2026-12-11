import { supabase } from '../lib/supabase';
import { captureException } from '../lib/sentry';

export const REPORT_REASONS = [
  'Fake profile or impersonation',
  'Harassment or threats',
  'Inappropriate or sexual content',
  'Asking for or offering money',
  'Appears to be under 18',
  'Spam or scam',
  'Something else',
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];

/** Block a user. Ends any match between you; they can no longer see or message you. */
export async function blockUser(targetId: string): Promise<void> {
  const { error } = await supabase.rpc('block_user', { _target: targetId });
  if (error) {
    captureException(error, { fn: 'blockUser' });
    throw new Error('Could not block this member. Please try again.');
  }
}

/** Report a user to the Velvet safety team. Blocks them too, by default. */
export async function reportUser(params: {
  targetId: string;
  reason: ReportReason;
  details?: string;
  matchId?: string;
  alsoBlock?: boolean;
}): Promise<void> {
  const { error } = await supabase.rpc('report_user', {
    _target: params.targetId,
    _reason: params.reason,
    _details: params.details ?? null,
    _match: params.matchId ?? null,
    _block: params.alsoBlock ?? true,
  });
  if (error) {
    captureException(error, { fn: 'reportUser' });
    throw new Error('Could not send your report. Please try again.');
  }
}

/** Permanently delete the signed-in account and all of its data. */
export async function deleteMyAccount(): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Not signed in');

  const res = await fetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({ confirm: 'DELETE' }),
    },
  );
  if (!res.ok) {
    captureException(new Error(`delete-account ${res.status}`), { fn: 'deleteMyAccount' });
    throw new Error('Could not delete your account. Please try again or contact support.');
  }

  // The auth user no longer exists — clear the local session.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
}
