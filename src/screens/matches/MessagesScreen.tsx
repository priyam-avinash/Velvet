import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { C } from '../../constants/colors';
import { MainTabParamList } from '../../navigation/MainTabNavigator';

export const MessagesScreen: React.FC<BottomTabScreenProps<MainTabParamList, 'Messages'>> = ({
  navigation,
}) => (
  <View style={styles.root}>
    <View style={styles.iconBox}>
      <Text style={styles.icon}>◎</Text>
    </View>
    <Text style={styles.title}>Your messages</Text>
    <Text style={styles.body}>Open a chat from Matches or Discovery to begin.</Text>
    <TouchableOpacity
      onPress={() => navigation.navigate('Matches')}
      style={styles.btn}
      activeOpacity={0.85}
    >
      <Text style={styles.btnText}>Go to Matches ✦</Text>
    </TouchableOpacity>
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: C.elevated,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  icon: { fontSize: 26, color: C.muted },
  title: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 24,
    color: C.cream,
    marginBottom: 8,
  },
  body: {
    fontFamily: 'DMSans',
    fontSize: 12,
    color: C.muted,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  btn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: C.goldDim,
    borderWidth: 1,
    borderColor: C.borderGold,
  },
  btnText: {
    fontFamily: 'DMSans-Medium',
    fontSize: 11,
    color: C.goldLight,
    letterSpacing: 0.8,
  },
});
