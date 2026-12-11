/**
 * Membership purchases — single integration point.
 *
 * NOT CONFIGURED YET. Apple and Google require digital subscriptions to go
 * through their own billing. Plan (see docs/RELEASE.md → "Payments"):
 *   1. Create the Onyx / Obsidian / Velvet Black subscription products in
 *      App Store Connect and Play Console.
 *   2. Add RevenueCat (react-native-purchases) and set
 *      EXPO_PUBLIC_REVENUECAT_IOS_KEY / EXPO_PUBLIC_REVENUECAT_ANDROID_KEY.
 *   3. Implement purchaseTier() below and a RevenueCat webhook Edge Function
 *      that sets profiles.tier with the service role (clients can't — see
 *      migration 0006).
 */
import type { MemberTier } from '../types/database';

export const PURCHASES_ENABLED = false;

export async function purchaseTier(_tier: Exclude<MemberTier, 'pearl'>): Promise<never> {
  throw new Error('Memberships open soon.');
}

export async function restorePurchases(): Promise<void> {
  // no-op until purchases are configured
}
