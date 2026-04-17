import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from '../../constants/colors';

interface RealAvatarProps {
  size?: number;
  accent?: string;
  gradient?: string; // ignored on RN – use backgroundColor approximation
}

export const RealAvatar: React.FC<RealAvatarProps> = ({
  size = 48,
  accent = C.gold,
}) => {
  const r = Math.round(size * 0.33);
  const iconSize = size * 0.55;

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: r,
        backgroundColor: C.elevated,
        borderWidth: 1,
        borderColor: accent + '44',
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 60 60"
        style={{ opacity: 0.35 }}
      >
        <Circle cx="30" cy="21" r="11" fill={accent} />
        <Path
          d="M7 54c0-12.703 10.297-23 23-23s23 10.297 23 23"
          fill={accent}
        />
      </Svg>
    </View>
  );
};
