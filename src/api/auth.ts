import { supabase } from '../lib/supabase';

const EDGE_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL + '/functions/v1';

export interface SendOtpResult {
  sessionToken: string;
  phoneHash: string;
}

export interface VerifyOtpResult {
  accessToken: string;
  refreshToken: string;
  userId: string;
  isNewUser: boolean;
}

export async function sendOtp(phone: string): Promise<SendOtpResult> {
  const res = await fetch(`${EDGE_BASE}/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Failed to send OTP');
  return data as SendOtpResult;
}

export async function verifyOtp(
  phone: string,
  sessionToken: string,
  otp: string,
): Promise<VerifyOtpResult> {
  const res = await fetch(`${EDGE_BASE}/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, sessionToken, otp }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Invalid OTP');

  // Hydrate the Supabase client with the returned session
  await supabase.auth.setSession({
    access_token: data.accessToken,
    refresh_token: data.refreshToken,
  });

  return data as VerifyOtpResult;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);
  return data.session;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(error.message);
  return data.user;
}
