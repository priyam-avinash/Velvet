import React from 'react';
import { Text, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { C } from '../constants/colors';

import { DiscoveryScreen } from '../screens/discovery/DiscoveryScreen';
import { MatchesScreen } from '../screens/matches/MatchesScreen';
import { MessagesScreen } from '../screens/matches/MessagesScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { PremiumScreen } from '../screens/premium/PremiumScreen';

export type MainTabParamList = {
  Discover: undefined;
  Matches: undefined;
  Messages: undefined;
  Profile: undefined;
  Premium: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

const TAB_ICONS: Record<string, string> = {
  Discover: '◈',
  Matches: '✦',
  Messages: '◎',
  Profile: '◇',
  Premium: '◆',
};

interface TabIconProps {
  label: string;
  focused: boolean;
}

const TabIcon: React.FC<TabIconProps> = ({ label, focused }) => (
  <View style={styles.tabItem}>
    <Text style={[styles.tabIcon, { color: focused ? C.gold : C.ghost }]}>
      {TAB_ICONS[label] ?? '●'}
    </Text>
    <Text style={[styles.tabLabel, { color: focused ? C.gold : C.ghost }]}>
      {label}
    </Text>
    {focused && <View style={styles.activeDot} />}
  </View>
);

export const MainTabNavigator: React.FC = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarShowLabel: false,
      tabBarStyle: styles.tabBar,
      tabBarIcon: ({ focused }) => (
        <TabIcon label={route.name} focused={focused} />
      ),
    })}
  >
    <Tab.Screen name="Discover" component={DiscoveryScreen} />
    <Tab.Screen name="Matches" component={MatchesScreen} />
    <Tab.Screen name="Messages" component={MessagesScreen} />
    <Tab.Screen name="Profile" component={ProfileScreen} />
    <Tab.Screen name="Premium" component={PremiumScreen} />
  </Tab.Navigator>
);

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: C.deep,
    borderTopWidth: 1,
    borderTopColor: C.border,
    height: 82,
    paddingBottom: 14,
    paddingTop: 8,
  },
  tabItem: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
  },
  tabIcon: {
    fontSize: 19,
    lineHeight: 22,
  },
  tabLabel: {
    fontFamily: 'DMSans',
    fontSize: 8,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  activeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.gold,
    marginTop: -3,
  },
});
