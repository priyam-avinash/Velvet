import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { C } from '../../constants/colors';

interface TagProps {
  children: React.ReactNode;
  color?: string;
  bg?: string;
  border?: string;
  onPress?: () => void;
}

export const Tag: React.FC<TagProps> = ({
  children,
  color = C.ghost,
  bg = C.ghostDim,
  border = C.border,
  onPress,
}) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={onPress ? 0.7 : 1}
    disabled={!onPress}
    style={[
      styles.tag,
      { backgroundColor: bg, borderColor: border },
    ]}
  >
    <Text style={[styles.text, { color }]}>{children}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
    borderWidth: 1,
  },
  text: {
    fontSize: 9,
    fontFamily: 'DMSans',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
});
