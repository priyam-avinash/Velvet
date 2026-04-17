import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Profile } from '../../types';
import { Tag, VeiledAvatar, RealAvatar } from '../../components/atoms';
import { getCodename } from '../../utils/codename';
import { MainTabParamList } from '../../navigation/MainTabNavigator';

const FILTERS = ['All', 'Veiled', 'Revealed', 'Acquaintance', 'Discreet'];

const MATCHES: Profile[] = [
  {
    id: 0, age: 31, city: 'Bandra', mode: 'discreet', tier: 'obsidian',
    accentColor: C.blush, gradient: '', lifestyle: 3, verified: true,
    hasVoice: true, isVeiled: true, revealState: 'pending',
    lastMsg: 'I liked your note about silence.', lastTime: '2m', unread: 2,
    prompts: [], commStyle: 'Slow burn', openTo: [],
  },
  {
    id: 1, age: 44, city: 'Delhi', mode: 'acquaintance', tier: 'velvet',
    accentColor: C.gold, gradient: '', lifestyle: 4, verified: true,
    hasVoice: false, isVeiled: false, revealState: 'revealed', realName: 'Arjun M.',
    lastMsg: 'Private dinner, no phones.', lastTime: '1h', unread: 0,
    prompts: [], commStyle: 'Direct', openTo: [],
  },
  {
    id: 2, age: 28, city: 'Bangalore', mode: 'acquaintance', tier: 'onyx',
    accentColor: '#7FB5A0', gradient: '', lifestyle: 3, verified: false,
    hasVoice: true, isVeiled: true, revealState: 'none',
    lastMsg: 'Voice note · 0:18', lastTime: '3h', unread: 1,
    prompts: [], commStyle: 'Playful', openTo: [],
  },
  {
    id: 3, age: 36, city: 'Pune', mode: 'discreet', tier: 'onyx',
    accentColor: '#8BA8C4', gradient: '', lifestyle: 2, verified: false,
    hasVoice: false, isVeiled: true, revealState: 'none',
    lastMsg: 'Something real…', lastTime: '1d', unread: 0,
    prompts: [], commStyle: 'Introspective', openTo: [],
  },
];

export const MatchesScreen: React.FC<BottomTabScreenProps<MainTabParamList, 'Matches'>> = ({
  navigation,
}) => {
  const [filter, setFilter] = useState('All');

  const filtered = MATCHES.filter((m) => {
    if (filter === 'All') return true;
    if (filter === 'Veiled') return m.isVeiled;
    if (filter === 'Revealed') return !m.isVeiled;
    if (filter === 'Acquaintance') return m.mode === 'acquaintance';
    if (filter === 'Discreet') return m.mode === 'discreet';
    return true;
  });

  return (
    <ScrollView style={styles.root} showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>Your Connections</Text>
        <Text style={styles.subtitle}>{MATCHES.length} mutual · 2 reveal pending</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
          {FILTERS.map((f) => (
            <TouchableOpacity
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterPill,
                filter === f
                  ? { backgroundColor: C.goldDim, borderColor: C.borderGold }
                  : { backgroundColor: 'transparent', borderColor: C.border },
              ]}
            >
              <Text style={[styles.filterText, { color: filter === f ? C.goldLight : C.muted }]}>
                {f}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Reveal pending banner */}
      <View style={styles.revealBanner}>
        <View style={styles.revealIcon}>
          <Text style={{ fontSize: 18 }}>◎</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.revealTitle}>Saffron requested a reveal</Text>
          <Text style={styles.revealBody}>"I'd like to know who you are."</Text>
        </View>
        <View style={styles.revealBtns}>
          <TouchableOpacity
            onPress={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
            style={styles.acceptBtn}
          >
            <Text style={styles.acceptText}>Accept</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.notYetBtn}>
            <Text style={styles.notYetText}>Not yet</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Match list */}
      <View style={styles.list}>
        {filtered.map((m) => {
          const codename = getCodename(m.id);
          const name = m.isVeiled ? codename : (m.realName ?? codename);
          return (
            <TouchableOpacity
              key={m.id}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                (navigation as any).navigate('Chat', { profile: m });
              }}
              style={[
                styles.matchRow,
                m.unread && m.unread > 0
                  ? { borderColor: m.accentColor + '33', shadowColor: m.accentColor }
                  : { borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
              {/* Avatar */}
              <View style={{ position: 'relative' }}>
                {m.isVeiled
                  ? <VeiledAvatar size={52} accent={m.accentColor} />
                  : <RealAvatar size={52} accent={m.accentColor} />
                }
                {m.revealState === 'pending' && (
                  <View style={[styles.revealDot, { backgroundColor: C.veilColor }]}>
                    <Text style={{ fontSize: 7 }}>◎</Text>
                  </View>
                )}
                {m.revealState === 'revealed' && (
                  <View style={[styles.revealDot, { backgroundColor: C.gold }]}>
                    <Text style={{ fontSize: 7, color: C.obsidian }}>✓</Text>
                  </View>
                )}
              </View>

              {/* Info */}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.matchName, m.isVeiled && { fontStyle: 'italic' }]}>
                    {name}
                  </Text>
                  <Text style={styles.matchAge}>{m.age}</Text>
                  {m.verified && !m.isVeiled && <Text style={{ fontSize: 9, color: C.gold }}>✓</Text>}
                </View>
                <Text style={styles.lastMsg} numberOfLines={1}>{m.lastMsg}</Text>
                <Tag
                  color={m.mode === 'acquaintance' ? C.goldLight : C.blush}
                  bg={m.mode === 'acquaintance' ? C.goldDim : C.blushDim}
                  border={m.mode === 'acquaintance' ? C.borderGold : C.borderBlush}
                >
                  {m.mode === 'acquaintance' ? '✦ Acquaintance' : '◆ Discreet'}
                </Tag>
              </View>

              {/* Right */}
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Text style={styles.timeText}>{m.lastTime}</Text>
                {m.unread && m.unread > 0 ? (
                  <View style={[styles.unreadBadge, { backgroundColor: m.accentColor }]}>
                    <Text style={styles.unreadText}>{m.unread}</Text>
                  </View>
                ) : null}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  header: { paddingTop: 56, paddingHorizontal: 18 },
  title: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 28,
    color: C.cream,
    marginBottom: 4,
    letterSpacing: 0.4,
  },
  subtitle: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 16 },
  filterRow: { marginBottom: 4 },
  filterPill: { paddingHorizontal: 13, paddingVertical: 5, borderRadius: 99, borderWidth: 1, marginRight: 7 },
  filterText: { fontFamily: 'DMSans', fontSize: 9, letterSpacing: 0.9 },
  revealBanner: {
    margin: 14,
    marginTop: 14,
    padding: 14,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: C.veil,
    borderWidth: 1,
    borderColor: C.veilBorder,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  revealIcon: {
    width: 40, height: 40, borderRadius: 14,
    backgroundColor: 'rgba(160,140,200,0.2)',
    borderWidth: 1, borderColor: C.veilBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  revealTitle: { fontFamily: 'DMSans', fontSize: 10, color: C.veilColor, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 2 },
  revealBody: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  revealBtns: { gap: 6 },
  acceptBtn: {
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10,
    backgroundColor: C.goldDim, borderWidth: 1, borderColor: C.borderGold,
  },
  acceptText: { fontFamily: 'DMSans-Medium', fontSize: 9, color: C.goldLight, letterSpacing: 0.9 },
  notYetBtn: {
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10,
    backgroundColor: 'transparent', borderWidth: 1, borderColor: C.border,
  },
  notYetText: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9 },
  list: { padding: 14, paddingTop: 0, gap: 10, paddingBottom: 100 },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: C.elevated,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  revealDot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: C.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  matchName: { fontFamily: 'CormorantGaramond', fontSize: 17, color: C.cream },
  matchAge: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  lastMsg: {
    fontFamily: 'DMSans', fontSize: 11, color: C.muted,
    marginBottom: 3,
  },
  timeText: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.8 },
  unreadBadge: {
    width: 20, height: 20, borderRadius: 7,
    alignItems: 'center', justifyContent: 'center',
  },
  unreadText: { fontFamily: 'DMSans-SemiBold', fontSize: 9, color: C.obsidian },
});
