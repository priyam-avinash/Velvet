import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { C } from '../../constants/colors';
import { TimerOption } from '../../types';

const TIMER_OPTIONS: TimerOption[] = [
  { label: '10s', sec: 10 },
  { label: '30s', sec: 30 },
  { label: '1m', sec: 60 },
  { label: '5m', sec: 300 },
];

interface TimerPickerProps {
  value: TimerOption;
  onChange: (t: TimerOption) => void;
}

export const TimerPicker: React.FC<TimerPickerProps> = ({ value, onChange }) => (
  <View style={styles.container}>
    <Text style={styles.label}>Vanish after:</Text>
    {TIMER_OPTIONS.map((t) => (
      <TouchableOpacity
        key={t.label}
        onPress={() => onChange(t)}
        style={[
          styles.option,
          value.sec === t.sec
            ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
            : { backgroundColor: 'transparent', borderColor: C.border },
        ]}
      >
        <Text
          style={[
            styles.optionText,
            { color: value.sec === t.sec ? C.goldLight : C.muted },
          ]}
        >
          {t.label}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
);

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: C.deep,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  label: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginRight: 4,
  },
  option: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  optionText: {
    fontFamily: 'DMSans-Medium',
    fontSize: 11,
  },
});

export { TIMER_OPTIONS };
