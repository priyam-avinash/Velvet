import { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';

export const useScreenshotDetection = () => {
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    let last = AppState.currentState;
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      // On iOS, app briefly goes to background when screenshot is taken
      if (last === 'active' && next === 'inactive') {
        setDetected(true);
        const t = setTimeout(() => setDetected(false), 4000);
        return () => clearTimeout(t);
      }
      last = next;
    });
    return () => sub.remove();
  }, []);

  const dismiss = () => setDetected(false);

  return { detected, dismiss };
};
