// src/api/storage.ts
import { supabase } from '../lib/supabase';

/** Decode a base64 string to Uint8Array without any extra packages. */
function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, '');
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) lookup[chars.charCodeAt(i)] = i;

  const bufLen = Math.floor(clean.length * 3 / 4);
  const bytes = new Uint8Array(bufLen);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const a = lookup[clean.charCodeAt(i)];
    const b = lookup[clean.charCodeAt(i + 1)];
    const c = lookup[clean.charCodeAt(i + 2)];
    const d = lookup[clean.charCodeAt(i + 3)];
    if (p < bufLen) bytes[p++] = (a << 2) | (b >> 4);
    if (p < bufLen) bytes[p++] = ((b & 15) << 4) | (c >> 2);
    if (p < bufLen) bytes[p++] = ((c & 3) << 6) | (d & 63);
  }
  return bytes;
}

/**
 * Upload a profile photo from an ImagePicker base64 result.
 * Deletes any existing profile_photos rows for the user first (single-photo Phase 3).
 * Returns the storage path (not a signed URL).
 */
export async function uploadProfilePhoto(
  base64: string,
  userId: string,
  mimeType = 'image/jpeg',
): Promise<string> {
  const ext = mimeType === 'image/png' ? 'png' : 'jpg';
  const path = `${userId}/photos/${Date.now()}.${ext}`;
  const bytes = base64ToBytes(base64);

  const { error: upErr } = await supabase.storage
    .from('profile-media')
    .upload(path, bytes, { contentType: mimeType, upsert: false });
  if (upErr) throw new Error(upErr.message);

  // Replace existing photo rows (single-photo for now)
  try {
    const { error: delErr } = await supabase.from('profile_photos').delete().eq('profile_id', userId);
    if (delErr) throw new Error(`Failed to clear existing photos: ${delErr.message}`);

    const { error: dbErr } = await supabase.from('profile_photos').insert({
      profile_id: userId,
      storage_path: path,
      display_order: 0,
      is_revealed_only: true,
    });
    if (dbErr) throw new Error(dbErr.message);
  } catch (err) {
    // Clean up the orphaned storage file before rethrowing
    await supabase.storage.from('profile-media').remove([path]);
    throw err;
  }

  return path;
}

/**
 * Upload a voice intro recording using FormData (works with file:// URIs in RN).
 * Always overwrites the previous voice intro (upsert).
 * Returns the storage path.
 */
export async function uploadVoiceIntro(
  localUri: string,
  userId: string,
): Promise<string> {
  const path = `${userId}/voice/intro.m4a`;

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) throw new Error('[storage] EXPO_PUBLIC_SUPABASE_URL is not set');

  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not authenticated');

  const form = new FormData();
  form.append('file', { uri: localUri, name: 'intro.m4a', type: 'audio/m4a' } as any);

  const res = await fetch(
    `${supabaseUrl}/storage/v1/object/profile-media/${path}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'x-upsert': 'true',
      },
      body: form,
    },
  );
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(`Voice upload failed: ${msg}`);
  }

  return path;
}

/**
 * Get a short-lived signed URL for any path in the profile-media bucket.
 * Default expiry: 1 hour.
 */
export async function getSignedUrl(
  storagePath: string,
  expiresIn = 3600,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from('profile-media')
    .createSignedUrl(storagePath, expiresIn);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

/**
 * Signed URL for another member's profile photo. RLS (migration 0006) only
 * returns the photo row — and Storage only signs it — after a mutual reveal.
 * Resolves to null when there is nothing the caller may see.
 */
export async function getRevealedPhotoUrl(profileId: string): Promise<string | null> {
  const { data } = await supabase
    .from('profile_photos')
    .select('storage_path')
    .eq('profile_id', profileId)
    .order('display_order')
    .limit(1)
    .maybeSingle();
  if (!data?.storage_path) return null;
  try {
    return await getSignedUrl(data.storage_path, 3600);
  } catch {
    return null;
  }
}
