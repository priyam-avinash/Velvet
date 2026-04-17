import { useState, useRef, useCallback } from 'react';

export const useVoiceRecorder = (maxSec = 30) => {
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = useCallback(() => {
    setRecording(true);
    setElapsed(0);
    timerRef.current = setInterval(() => {
      setElapsed((s) => {
        if (s >= maxSec - 1) {
          stop();
          return maxSec - 1;
        }
        return s + 1;
      });
    }, 1000);
  }, [maxSec]);

  const stop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    setRecorded(true);
  }, []);

  const reset = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setRecording(false);
    setRecorded(false);
    setElapsed(0);
  }, []);

  return { recording, recorded, elapsed, start, stop, reset };
};
