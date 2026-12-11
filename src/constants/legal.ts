/**
 * Public legal / support URLs. Set these in .env (and as EAS env vars for
 * production builds) before release — both stores reject dating apps
 * without a reachable privacy policy and terms. Drafts of all three
 * documents live in docs/legal/.
 */
export const TOS_VERSION = '2026-12-11';

export const LEGAL = {
  terms: process.env.EXPO_PUBLIC_TERMS_URL ?? '',
  privacy: process.env.EXPO_PUBLIC_PRIVACY_URL ?? '',
  guidelines: process.env.EXPO_PUBLIC_GUIDELINES_URL ?? '',
  supportEmail: process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? '',
};
