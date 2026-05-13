import { useState, useRef, useCallback } from 'react';
import { Alert } from 'react-native';
import { Audio } from 'expo-av';

export const useVoiceRecorder = (maxSec = 30) => {
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recordingRef.current) {
      try {
        await recordingRef.current.stopAndUnloadAsync();
        setRecordingUri(recordingRef.current.getURI());
      } catch {
        // ignore — may already be stopped
      }
      recordingRef.current = null;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
    setRecording(false);
    setRecorded(true);
  }, []);

  const start = useCallback(async () => {
    const { status } = await Audio.requestPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Microphone needed', 'Allow microphone access in Settings to record a voice intro.');
      return;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const { recording: rec } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY,
    );
    recordingRef.current = rec;
    setRecording(true);
    setRecorded(false);
    setElapsed(0);
    setRecordingUri(null);
    timerRef.current = setInterval(() => {
      setElapsed((s) => {
        if (s >= maxSec - 1) {
          // Fix M5: call clearInterval directly instead of calling stop() — avoids stale closure
          if (timerRef.current) clearInterval(timerRef.current);
          timerRef.current = null;
          // Kick off stop async (fire-and-forget is safe here)
          rec.stopAndUnloadAsync().then(() => {
            setRecordingUri(rec.getURI());
            recordingRef.current = null;
            Audio.setAudioModeAsync({ allowsRecordingIOS: false });
            setRecording(false);
            setRecorded(true);
          }).catch(() => {});
          return maxSec - 1;
        }
        return s + 1;
      });
    }, 1000);
  }, [maxSec]);

  const reset = useCallback(async () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
    if (recordingRef.current) {
      try { await recordingRef.current.stopAndUnloadAsync(); } catch {}
      recordingRef.current = null;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false }).catch(() => {});
    setRecording(false);
    setRecorded(false);
    setElapsed(0);
    setRecordingUri(null);
  }, []);

  return { recording, recorded, elapsed, recordingUri, start, stop, reset };
};
