import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

interface DecoyScreenProps {
  onBack: () => void;
}

/**
 * Decoy Mode — renders a convincing Finance Tracker UI.
 * Tap "Open App" to return to Velvet.
 */
export const DecoyScreen: React.FC<DecoyScreenProps> = ({ onBack }) => (
  <View style={styles.root}>
    <View style={styles.iconWrap}>
      <Text style={styles.iconText}>📊</Text>
    </View>
    <Text style={styles.title}>Finance Tracker</Text>
    <Text style={styles.subtitle}>Portfolio · Budget · Expenses</Text>

    <View style={styles.card}>
      {['Savings', 'Investments', 'Monthly Budget'].map((label) => (
        <View key={label} style={styles.row}>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowValue}>••••</Text>
        </View>
      ))}
    </View>

    <TouchableOpacity onPress={onBack} style={styles.btn} activeOpacity={0.85}>
      <Text style={styles.btnText}>Open App</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F5F5F7',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 32,
  },
  iconWrap: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: '#007AFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#007AFF',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  iconText: { fontSize: 36 },
  title: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 22,
    color: '#1C1C1E',
  },
  subtitle: {
    fontFamily: 'DMSans',
    fontSize: 13,
    color: '#8E8E93',
  },
  card: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowLabel: { fontFamily: 'DMSans', fontSize: 14, color: '#1C1C1E' },
  rowValue: { fontFamily: 'DMSans-Medium', fontSize: 14, color: '#007AFF' },
  btn: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#007AFF',
  },
  btnText: { fontFamily: 'DMSans-Medium', fontSize: 13, color: 'white' },
});
