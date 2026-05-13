// src/hooks/useDisappearingMedia.ts
import { useState, useEffect } from 'react';

interface Options {
  durationSec: number | null;
  /** ms timestamp — set when the DB already has viewed_at (previous session) */
  alreadyViewedAt?: number;
}

export const useDisappearingMedia = ({ durationSec, alreadyViewedAt }: Options) => {
  const alreadyExpired =
    alreadyViewedAt != null && durationSec != null
      ? Date.now() > alreadyViewedAt + durationSec * 1000
      : false;

  const initialRemaining =
    alreadyViewedAt != null && durationSec != null
      ? Math.max(0, durationSec - Math.floor((Date.now() - alreadyViewedAt) / 1000))
      : durationSec;

  const [opened, setOpened] = useState(alreadyViewedAt != null);
  const [expired, setExpired] = useState(alreadyExpired);
  const [countdown, setCountdown] = useState<number | null>(initialRemaining);

  useEffect(() => {
    if (!opened || countdown === null || countdown <= 0) {
      if (opened && countdown !== null && countdown <= 0) setExpired(true);
      return;
    }
    const iv = setInterval(() => {
      setCountdown((c) => {
        if (c === null || c <= 1) {
          clearInterval(iv);
          setExpired(true);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [opened]);

  const open = () => {
    if (!expired) setOpened(true);
  };

  return { opened, expired, countdown, open };
};
