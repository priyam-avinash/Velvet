import { supabase } from '../lib/supabase';
import type { Message, MessageType } from '../types/database';

const R2_BASE = process.env.EXPO_PUBLIC_R2_PUBLIC_URL; // optional CDN base for public assets

export interface SendMessagePayload {
  matchId: string;
  type: MessageType;
  content?: string;
  mediaLocalUri?: string;   // local file URI for uploads
  vanishAfterSeconds?: number;
}

export interface SendMessageResult extends Message {}

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp',
  mp4: 'video/mp4', mov: 'video/quicktime',
  m4a: 'audio/mp4', aac: 'audio/aac', caf: 'audio/x-caf',
};

async function uploadMedia(localUri: string, matchId: string): Promise<string> {
  const ext = (localUri.split('?')[0].split('.').pop() ?? '').toLowerCase();
  if (!CONTENT_TYPES[ext]) throw new Error('This file type is not supported.');

  // Get a signed upload URL from R2 via Supabase Edge Function
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/r2-sign-upload`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ matchId, ext }),
    },
  );

  if (!res.ok) throw new Error('Failed to get upload URL');
  const { uploadUrl, key } = (await res.json()) as { uploadUrl: string; key: string };

  // Upload via signed PUT
  const file = await fetch(localUri);
  const blob = await file.blob();
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': CONTENT_TYPES[ext] },
    body: blob,
  });
  if (!uploadRes.ok) throw new Error('Media upload failed');

  return key;
}

export async function sendMessage(payload: SendMessagePayload): Promise<SendMessageResult> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  let mediaUrl: string | undefined;

  if (payload.mediaLocalUri) {
    const key = await uploadMedia(payload.mediaLocalUri, payload.matchId);
    mediaUrl = key; // stored as R2 object key; signed URL generated on read
  }

  const { data, error } = await supabase
    .from('messages')
    .insert({
      match_id: payload.matchId,
      sender_id: user.id,
      type: payload.type,
      content: payload.content ?? null,
      media_url: mediaUrl ?? null,
      vanish_after_seconds: payload.vanishAfterSeconds ?? null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function markViewed(messageId: string): Promise<void> {
  const { error } = await supabase
    .from('messages')
    .update({ viewed_at: new Date().toISOString() })
    .eq('id', messageId)
    .is('viewed_at', null); // only set once

  if (error) throw new Error(error.message);
}

export async function getHistory(matchId: string, limit = 50, before?: string): Promise<Message[]> {
  let query = supabase
    .from('messages')
    .select('*')
    .eq('match_id', matchId)
    .is('vanished_at', null)      // exclude purged media
    .order('created_at', { ascending: false })
    .limit(limit);

  if (before) {
    query = query.lt('created_at', before);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data ?? []).reverse(); // return chronological order
}

// Generate a short-lived signed URL for a media message
export async function getSignedMediaUrl(objectKey: string, expiresIn = 300): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(
    `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/r2-sign-read`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ key: objectKey, expiresIn }),
    },
  );

  if (!res.ok) throw new Error('Failed to get signed URL');
  const { url } = await res.json();
  return url;
}
