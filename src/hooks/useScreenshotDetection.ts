import { useEffect, useRef, useState } from 'react';
import * as ScreenCapture from 'expo-screen-capture';
import { captureException } from '../lib/sentry';

/**
 * Chat screen-capture protection.
 *   - Android: FLAG_SECURE — screenshots and screen recordings come out black.
 *   - iOS: screen recording / mirroring is blanked; iOS can't block a
 *     screenshot, but it tells us one was taken, so we show a warning.
 * `detected` flips true for a few seconds after a screenshot.
 */
export const useScreenshotDetection = (key = 'velvet-chat') => {
  const [detected, setDetected] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  ScreenCapture.usePreventScreenCapture(key);

  useEffect(() => {
    let sub: ScreenCapture.Subscription | null = null;
    try {
      sub = ScreenCapture.addScreenshotListener(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setDetected(true);
        timeoutRef.current = setTimeout(() => setDetected(false), 4000);
      });
    } catch (e) {
      captureException(e, { fn: 'useScreenshotDetection' });
    }
    return () => {
      sub?.remove();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const dismiss = () => setDetected(false);

  return { detected, dismiss };
};
