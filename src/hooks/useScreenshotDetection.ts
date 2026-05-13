import { useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

export const useScreenshotDetection = () => {
  const [detected, setDetected] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let last = AppState.currentState;
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (last === 'active' && next === 'inactive') {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        setDetected(true);
        timeoutRef.current = setTimeout(() => setDetected(false), 4000);
      }
      last = next;
    });
    return () => {
      sub.remove();
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const dismiss = () => setDetected(false);

  return { detected, dismiss };
};
