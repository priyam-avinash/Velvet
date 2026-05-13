import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN || '';
const ENV = process.env.EXPO_PUBLIC_ENVIRONMENT || 'development';

/**
 * Initialise Sentry. Safe to call on every app start — no-ops if DSN not set.
 * Source maps are uploaded by EAS via the @sentry/react-native plugin in
 * production builds. In dev we keep `enabled: __DEV__ ? false : true` so
 * local crashes don't fill the org's quota.
 */
export function initSentry() {
  if (!SENTRY_DSN) {
    if (__DEV__) console.log('[sentry] DSN not configured — skipping init');
    return;
  }

  Sentry.init({
    dsn: SENTRY_DSN,
    environment: ENV,
    enabled: !__DEV__,
    debug: false,
    tracesSampleRate: ENV === 'production' ? 0.2 : 1.0,
    enableNative: true,
    attachStacktrace: true,
    release: Constants.expoConfig?.version,
    dist: String(
      Constants.expoConfig?.ios?.buildNumber ??
        Constants.expoConfig?.android?.versionCode ??
        '0',
    ),
    beforeSend(event) {
      // Strip PII before send
      if (event.user) {
        delete event.user.email;
        delete event.user.ip_address;
        delete (event.user as any).phone;
      }
      // Drop request bodies — may contain OTP codes / tokens
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
      }
      return event;
    },
  });
}

export const captureException = (e: unknown, ctx?: Record<string, unknown>) => {
  if (__DEV__) console.error('[captureException]', e, ctx);
  Sentry.captureException(e, ctx ? { extra: ctx } : undefined);
};

export const addBreadcrumb = (
  message: string,
  category = 'app',
  data?: Record<string, unknown>,
) => {
  Sentry.addBreadcrumb({ message, category, data, level: 'info' });
};

export { Sentry };
