import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import { C } from '../../constants/colors';

interface SqProps {
  size?: number;
  radius?: number;
  children: React.ReactNode;
  bg?: string;
  border?: string;
  color?: string;
  fontSize?: number;
  glow?: string;
  onPress?: () => void;
  style?: ViewStyle;
}

export const Sq: React.FC<SqProps> = ({
  size = 44,
  radius,
  children,
  bg = C.elevated,
  border = C.border,
  color = C.muted,
  fontSize,
  glow,
  onPress,
  style,
}) => {
  const r = radius ?? Math.round(size * 0.36);
  const fs = fontSize ?? Math.round(size * 0.38);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      style={[
        {
          width: size,
          height: size,
          borderRadius: r,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: border,
          alignItems: 'center',
          justifyContent: 'center',
          shadowColor: glow ?? '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: glow ? 0.4 : 0.3,
          shadowRadius: glow ? 12 : 6,
          elevation: 4,
        },
        style,
      ]}
    >
      {typeof children === 'string' ? (
        <Text style={{ fontSize: fs, color }}>{children}</Text>
      ) : (
        children
      )}
    </TouchableOpacity>
  );
};
