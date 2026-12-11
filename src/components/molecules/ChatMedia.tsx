import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Image, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';
import { Audio, ResizeMode, Video } from 'expo-av';
import { C } from '../../constants/colors';
import { getSignedMediaUrl } from '../../api/messages';
import { captureException } from '../../lib/sentry';

/** Fetch a short-lived signed URL for an R2 chat-media key. */
function useSignedUrl(mediaKey?: string, enabled = true) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!mediaKey || !enabled) return;
    let alive = true;
    setError(false);
    getSignedMediaUrl(mediaKey, 300)
      .then((u) => alive && setUrl(u))
      .catch((e) => {
        captureException(e, { fn: 'useSignedUrl' });
        if (alive) setError(true);
      });
    return () => {
      alive = false;
    };
  }, [mediaKey, enabled]);

  return { url, error };
}

/** Opened image / video. Rendered only after the recipient taps to view. */
export const ChatVisualMedia: React.FC<{ type: 'image' | 'video'; mediaKey?: string }> = ({
  type,
  mediaKey,
}) => {
  const { url, error } = useSignedUrl(mediaKey);

  if (error || !mediaKey) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Media unavailable</Text>
      </View>
    );
  }
  if (!url) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={C.gold} />
      </View>
    );
  }
  return type === 'image' ? (
    <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
  ) : (
    <Video
      source={{ uri: url }}
      style={StyleSheet.absoluteFill}
      resizeMode={ResizeMode.COVER}
      shouldPlay
      isLooping={false}
      useNativeControls
    />
  );
};

function fmt(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Voice note player. */
export const ChatVoicePlayer: React.FC<{
  mediaKey?: string;
  accent: string;
  isMe: boolean;
  onFirstPlay?: () => void;
}> = ({ mediaKey, accent, isMe, onFirstPlay }) => {
  const soundRef = useRef<Audio.Sound | null>(null);
  const playedOnce = useRef(false);
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'paused' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync().catch(() => undefined);
    };
  }, []);

  const toggle = async () => {
    try {
      if (state === 'playing') {
        await soundRef.current?.pauseAsync();
        setState('paused');
        return;
      }
      if (soundRef.current) {
        await soundRef.current.playAsync();
        setState('playing');
        return;
      }
      if (!mediaKey) throw new Error('missing media key');
      setState('loading');
      const url = await getSignedMediaUrl(mediaKey, 300);
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false });
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true }, (st) => {
        if (!st.isLoaded) return;
        if (st.durationMillis) {
          setDuration(st.durationMillis / 1000);
          setProgress(st.positionMillis / st.durationMillis);
        }
        if (st.didJustFinish) {
          setState('paused');
          setProgress(0);
          sound.setPositionAsync(0).catch(() => undefined);
          sound.pauseAsync().catch(() => undefined);
        }
      });
      soundRef.current = sound;
      setState('playing');
      if (!playedOnce.current) {
        playedOnce.current = true;
        onFirstPlay?.();
      }
    } catch (e) {
      captureException(e, { fn: 'ChatVoicePlayer.toggle' });
      setState('error');
    }
  };

  return (
    <View style={styles.voiceRow}>
      <TouchableOpacity
        onPress={toggle}
        disabled={state === 'loading'}
        style={[styles.playBtn, { backgroundColor: isMe ? accent : C.overlay }]}
        accessibilityLabel={state === 'playing' ? 'Pause voice note' : 'Play voice note'}
      >
        {state === 'loading' ? (
          <ActivityIndicator size="small" color={isMe ? C.obsidian : C.cream} />
        ) : (
          <Text style={{ color: isMe ? C.obsidian : C.cream, fontSize: 12 }}>
            {state === 'playing' ? '❚❚' : '▶'}
          </Text>
        )}
      </TouchableOpacity>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { backgroundColor: isMe ? accent : C.muted, width: `${Math.round(progress * 100)}%` },
          ]}
        />
      </View>
      <Text style={styles.dur}>
        {state === 'error' ? 'Unavailable' : duration != null ? fmt(duration) : '♪'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  muted: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost },
  voiceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  playBtn: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 2, borderRadius: 1, backgroundColor: C.border, overflow: 'hidden' },
  fill: { height: 2 },
  dur: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, minWidth: 28 },
});
