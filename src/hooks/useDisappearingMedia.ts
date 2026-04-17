import { useState, useEffect } from 'react';

export const useDisappearingMedia = (durationSec: number | null) => {
  const [opened, setOpened] = useState(false);
  const [expired, setExpired] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(durationSec);

  useEffect(() => {
    if (!opened || countdown === null) return;
    if (countdown <= 0) {
      setExpired(true);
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
