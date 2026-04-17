import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { C } from '../../constants/colors';

interface VeiledAvatarProps {
  size?: number;
  accent?: string;
}

export const VeiledAvatar: React.FC<VeiledAvatarProps> = ({
  size = 48,
  accent = C.veilColor,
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
        borderColor: C.veilBorder,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={iconSize} height={iconSize} viewBox="0 0 60 60">
        <Circle cx="30" cy="21" r="11" fill={accent} fillOpacity={0.22} />
        <Path
          d="M7 54c0-12.703 10.297-23 23-23s23 10.297 23 23"
          fill={accent}
          fillOpacity={0.22}
        />
      </Svg>
      {/* blur overlay */}
      <View
        style={{
          ...StyleSheet.absoluteFillObject,
          backgroundColor: 'rgba(12,12,16,0.5)',
        }}
      />
    </View>
  );
};
