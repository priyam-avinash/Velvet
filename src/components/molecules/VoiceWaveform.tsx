// src/components/molecules/VoiceWaveform.tsx
import React, { useEffect, useRef, useMemo } from 'react';
import { View, Animated } from 'react-native';
import { C } from '../../constants/colors';

interface Props {
  isPlaying: boolean;
}

const BAR_COUNT = 28;

export const VoiceWaveform: React.FC<Props> = ({ isPlaying }) => {
  const bars = useMemo(
    () => Array.from({ length: BAR_COUNT }, () => new Animated.Value(4)),
    [],
  );
  const playheadRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (isPlaying) {
      playheadRef.current = 0;
      intervalRef.current = setInterval(() => {
        const head = playheadRef.current;
        for (let offset = -2; offset <= 2; offset++) {
          const idx = (head + offset + BAR_COUNT) % BAR_COUNT;
          const height =
            offset === 0 ? 6 + Math.random() * 22 : 4 + Math.random() * 12;
          Animated.spring(bars[idx], {
            toValue: height,
            useNativeDriver: false,
            tension: 120,
            friction: 8,
          }).start();
        }
        playheadRef.current = (head + 1) % BAR_COUNT;
      }, 80);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      Animated.parallel(
        bars.map((b) =>
          Animated.spring(b, { toValue: 4, useNativeDriver: false }),
        ),
      ).start();
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isPlaying]);

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, height: 32 }}>
      {bars.map((anim, i) => (
        <Animated.View
          key={i}
          style={{
            width: 2.5,
            height: anim,
            borderRadius: 2,
            backgroundColor: C.gold,
          }}
        />
      ))}
    </View>
  );
};
