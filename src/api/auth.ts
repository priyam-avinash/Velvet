import { supabase } from '../lib/supabase';
import { captureException } from '../lib/sentry';

/**
 * EMAIL-OTP via Supabase native auth.
 *
 * Why email and not phone:
 *   - Phone OTP requires a paid SMS provider (Twilio Verify, MessageBird,
 *     MSG91 with DLT registration in India). For pre-launch we keep cost zero.
 *   - Supabase's built-in email OTP delivers via their managed SMTP at no
 *     cost — fine for v1. When a verified domain is available, swap to a
 *     custom SMTP (Resend) in the Supabase dashboard. No code changes
 *     needed here.
 *
 * Flow:
 *   1. User enters email → sendOtp(email)
 *   2. Supabase emails a 6-digit code (token type 'email')
 *   3. User enters code → verifyOtp(email, otp) — Supabase mints a real
 *      session and persists via AsyncStorage. onAuthStateChange in App.tsx
 *      mirrors it into useAuthStore.
 */

/**
 * App Store / Play review login. Reviewers can't read an OTP email, so the
 * account whose email equals EXPO_PUBLIC_REVIEW_EMAIL signs in with a
 * 6-digit *password* set on that user in the Supabase dashboard
 * (Authentication → Users → … → Reset password). Use a dedicated demo
 * account with no real data. Leave the variable unset to disable.
 */
const REVIEW_EMAIL = (process.env.EXPO_PUBLIC_REVIEW_EMAIL ?? '').trim().toLowerCase();
const isReviewEmail = (email: string) => !!REVIEW_EMAIL && email === REVIEW_EMAIL;

const EMAIL_RE =
  /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

export interface SendOtpResult {
  email: string;
}

/**
 * Send a 6-digit email OTP. shouldCreateUser:true means new emails are
 * accepted as fresh signups; the resulting auth user has no profiles row
 * until onboarding completes (profile insert in Phase 1.7).
 */
export async function sendEmailOtp(email: string): Promise<SendOtpResult> {
  const cleaned = email.trim().toLowerCase();
  if (!isValidEmail(cleaned)) {
    throw new Error('Please enter a valid email address.');
  }

  if (isReviewEmail(cleaned)) return { email: cleaned };

  const { error } = await supabase.auth.signInWithOtp({
    email: cleaned,
    options: {
      shouldCreateUser: true,
      // No emailRedirectTo — we want OTP token, not magic link.
    },
  });

  if (error) {
    captureException(error, { fn: 'sendEmailOtp' });
    // Soft-classify common errors for nicer UX
    if (error.message.toLowerCase().includes('rate'))
      throw new Error('Too many attempts. Try again in a minute.');
    throw new Error(error.message);
  }

  return { email: cleaned };
}

export interface VerifyOtpResult {
  userId: string;
  isNewUser: boolean;
}

export async function verifyEmailOtp(
  email: string,
  token: string,
): Promise<VerifyOtpResult> {
  const cleaned = email.trim().toLowerCase();
  const code = token.trim();

  if (!/^\d{6}$/.test(code)) {
    throw new Error('Code must be 6 digits.');
  }

  const { data, error } = isReviewEmail(cleaned)
    ? await supabase.auth.signInWithPassword({ email: cleaned, password: code })
    : await supabase.auth.verifyOtp({ email: cleaned, token: code, type: 'email' });

  if (error) {
    captureException(error, { fn: 'verifyEmailOtp' });
    if (error.message.toLowerCase().includes('expired'))
      throw new Error('Code expired. Tap resend.');
    if (error.message.toLowerCase().includes('invalid'))
      throw new Error('Incorrect code. Try again.');
    throw new Error(error.message);
  }

  if (!data.user) throw new Error('Verification did not return a user.');

  // Detect new vs returning user — `created_at == last_sign_in_at` is a
  // reasonable heuristic immediately post-signup. We re-check via a
  // profiles-row lookup in the caller for the authoritative answer.
  const isNew =
    !!data.user.created_at &&
    !!data.user.last_sign_in_at &&
    Math.abs(
      new Date(data.user.created_at).getTime() -
        new Date(data.user.last_sign_in_at).getTime(),
    ) < 5_000;

  return { userId: data.user.id, isNewUser: isNew };
}

/**
 * Resend the OTP. Same as sendEmailOtp — Supabase invalidates the previous
 * token automatically.
 */
export async function resendEmailOtp(email: string): Promise<void> {
  await sendEmailOtp(email);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    captureException(error, { fn: 'signOut' });
    throw new Error(error.message);
  }
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new Error(error.message);
  return data.session;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (error.message?.toLowerCase().includes('session missing')) return null;
    throw new Error(error.message);
  }
  return data.user;
}

// ──────────────────────────────────────────────────────────────────
// Legacy phone-OTP shims — kept so older imports compile during the
// migration. They throw at runtime if anything still calls them.
// Remove these once a grep confirms no callers remain.
// ──────────────────────────────────────────────────────────────────
export async function sendOtp(_phone: string): Promise<never> {
  throw new Error(
    'Phone OTP is deprecated — use sendEmailOtp(email) instead.',
  );
}

export async function verifyOtp(
  _phone: string,
  _sessionToken: string,
  _otp: string,
): Promise<never> {
  throw new Error(
    'Phone verifyOtp is deprecated — use verifyEmailOtp(email, code).',
  );
}
