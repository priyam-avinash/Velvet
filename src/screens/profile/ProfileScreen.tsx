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
import { Tag, VeiledAvatar, RealAvatar } from '../../components/atoms';
import { useProfileStore } from '../../store/useProfileStore';
import { MainTabParamList } from '../../navigation/MainTabNavigator';
import { DecoyScreen } from './DecoyScreen';

const PROMPTS = [
  { q: 'I unwind by…', a: 'Long drives after midnight with no destination in mind.' },
  { q: 'What I value most…', a: "Silence that doesn't feel awkward." },
  { q: 'The kind of presence I seek…', a: 'Someone who listens before they speak.' },
];

const PRIVACY_SETTINGS = [
  { icon: '◎', label: 'Location precision', val: 'Neighbourhood only' },
  { icon: '◈', label: 'Photo visibility', val: 'After mutual reveal' },
  { icon: '◷', label: 'Default message timer', val: '48 hours' },
  { icon: '🔥', label: 'Scheduled purge', val: 'Every Sunday, midnight' },
];

export const ProfileScreen: React.FC<BottomTabScreenProps<MainTabParamList, 'Profile'>> = () => {
  const { veilStatus, ghostMode, setVeilStatus, setGhostMode } = useProfileStore();
  const [showDecoy, setShowDecoy] = useState(false);

  if (showDecoy) return <DecoyScreen onBack={() => setShowDecoy(false)} />;

  return (
    <ScrollView style={styles.root} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.avatarRow}>
          <View style={{ position: 'relative' }}>
            {veilStatus
              ? <VeiledAvatar size={76} accent={C.veilColor} />
              : <RealAvatar size={76} accent={C.gold} />}
            <TouchableOpacity style={styles.editBtn}>
              <Text style={{ fontSize: 11, color: C.obsidian }}>✎</Text>
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.profileName, veilStatus && { fontStyle: 'italic' }]}>
              {veilStatus ? 'Monsoon' : 'Your Name'}
            </Text>
            <Text style={styles.profileMeta}>31 · Bandra, Mumbai · ◈◈◈</Text>
            <View style={styles.badgeRow}>
              <Tag color={C.goldLight} bg={C.goldDim} border={C.borderGold}>✦ Obsidian Member</Tag>
              <Tag color={C.sage} bg={C.sageDim} border="rgba(122,196,140,0.25)">✓ Verified</Tag>
            </View>
          </View>
        </View>

        {/* Toggle row */}
        <View style={styles.toggleRow}>
          {[
            { label: 'Veil', on: veilStatus, toggle: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setVeilStatus(!veilStatus); }, icon: '◎', color: C.veilColor, bg: C.veil, border: C.veilBorder },
            { label: 'Ghost', on: ghostMode, toggle: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setGhostMode(!ghostMode); }, icon: '👻', color: '#B09CE8', bg: 'rgba(160,140,220,0.14)', border: 'rgba(160,140,220,0.28)' },
          ].map((t) => (
            <TouchableOpacity
              key={t.label}
              onPress={t.toggle}
              style={[
                styles.toggleBtn,
                t.on
                  ? { backgroundColor: t.bg, borderColor: t.border }
                  : { backgroundColor: C.elevated, borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 13 }}>{t.icon}</Text>
              <Text style={[styles.toggleLabel, { color: t.on ? t.color : C.muted }]}>
                {t.label} {t.on ? 'On' : 'Off'}
              </Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            onPress={() => setShowDecoy(true)}
            style={[styles.toggleBtn, { backgroundColor: C.elevated, borderColor: C.border }]}
            activeOpacity={0.8}
          >
            <Text style={{ fontSize: 13 }}>🛡️</Text>
            <Text style={[styles.toggleLabel, { color: C.muted }]}>Decoy</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.content}>
        {/* Stats */}
        <View style={styles.statsRow}>
          {[{ n: '12', l: 'Connections' }, { n: '3', l: 'Reveals' }, { n: '94%', l: 'Response' }].map((s) => (
            <View key={s.l} style={styles.statCard}>
              <Text style={styles.statNum}>{s.n}</Text>
              <Text style={styles.statLabel}>{s.l}</Text>
            </View>
          ))}
        </View>

        {/* Prompts */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Your Prompts</Text>
            <Text style={styles.editLink}>Edit</Text>
          </View>
          {PROMPTS.map((p, i) => (
            <View
              key={i}
              style={[styles.promptItem, i < PROMPTS.length - 1 && styles.promptDivider]}
            >
              <Text style={styles.promptQ}>{p.q}</Text>
              <Text style={styles.promptA}>{p.a}</Text>
            </View>
          ))}
        </View>

        {/* Acquaintance terms */}
        <View style={[styles.card, { borderColor: C.borderGold }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: C.goldLight }]}>✦ Acquaintance Terms</Text>
            <Text style={styles.editLink}>Edit</Text>
          </View>
          <View style={styles.tagsWrap}>
            {['Gifting', 'Travel', 'Deep conversation', 'Discretion first', 'Long-term'].map((t) => (
              <Tag key={t} color={C.goldLight} bg={C.goldDim} border={C.borderGold}>{t}</Tag>
            ))}
          </View>
          <View style={styles.freqBox}>
            <Text style={styles.freqLabel}>Frequency preference</Text>
            <Text style={styles.freqVal}>Twice a month · flexible</Text>
          </View>
        </View>

        {/* Privacy */}
        <View style={styles.card}>
          <View style={[styles.cardHeader, { borderBottomWidth: 1, borderBottomColor: C.border }]}>
            <Text style={styles.cardTitle}>Privacy Settings</Text>
          </View>
          {PRIVACY_SETTINGS.map((s, i) => (
            <View
              key={s.label}
              style={[
                styles.privacyRow,
                i < PRIVACY_SETTINGS.length - 1 && styles.promptDivider,
              ]}
            >
              <View style={styles.privacyLeft}>
                <Text style={{ fontSize: 14, color: C.muted }}>{s.icon}</Text>
                <Text style={styles.privacyLabel}>{s.label}</Text>
              </View>
              <Text style={styles.privacyVal}>{s.val}</Text>
            </View>
          ))}
        </View>

        {/* Decoy CTA */}
        <TouchableOpacity
          onPress={() => setShowDecoy(true)}
          style={styles.decoyBtn}
          activeOpacity={0.8}
        >
          <Text style={{ fontSize: 16 }}>🛡️</Text>
          <Text style={styles.decoyText}>Activate Decoy Mode</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  header: {
    paddingTop: 56,
    paddingHorizontal: 18,
    paddingBottom: 20,
    backgroundColor: C.deep,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginBottom: 20 },
  editBtn: {
    position: 'absolute',
    bottom: -4, right: -4,
    width: 26, height: 26,
    borderRadius: 9,
    backgroundColor: C.gold,
    borderWidth: 2,
    borderColor: C.deep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { fontFamily: 'CormorantGaramond', fontSize: 22, color: C.cream, marginBottom: 2 },
  profileMeta: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 10 },
  badgeRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: {
    flex: 1,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  toggleLabel: { fontFamily: 'DMSans', fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase' },
  content: { padding: 18, paddingBottom: 100, gap: 14 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1, padding: 14, paddingVertical: 14,
    borderRadius: 18, backgroundColor: C.elevated,
    borderWidth: 1, borderColor: C.border,
    alignItems: 'center',
  },
  statNum: { fontFamily: 'CormorantGaramond-Light', fontSize: 24, color: C.cream, marginBottom: 2 },
  statLabel: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase' },
  card: { backgroundColor: C.elevated, borderRadius: 22, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, paddingHorizontal: 16 },
  cardTitle: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 1.2, textTransform: 'uppercase' },
  editLink: { fontFamily: 'DMSans', fontSize: 9, color: C.gold },
  promptItem: { padding: 14, paddingHorizontal: 16 },
  promptDivider: { borderBottomWidth: 1, borderBottomColor: C.border },
  promptQ: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 4 },
  promptA: { fontFamily: 'CormorantGaramond-LightItalic', fontSize: 14, color: C.muted, lineHeight: 22 },
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, padding: 16, paddingTop: 0 },
  freqBox: { margin: 16, marginTop: 0, padding: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: C.goldDim, borderWidth: 1, borderColor: C.borderGold },
  freqLabel: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 2 },
  freqVal: { fontFamily: 'DMSans', fontSize: 11, color: C.goldLight },
  privacyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 13, paddingHorizontal: 16 },
  privacyLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  privacyLabel: { fontFamily: 'DMSans', fontSize: 12, color: C.muted },
  privacyVal: { fontFamily: 'DMSans', fontSize: 11, color: C.ghost },
  decoyBtn: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: C.blushDim,
    borderWidth: 1,
    borderColor: 'rgba(196,132,122,0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  decoyText: { fontFamily: 'DMSans-Medium', fontSize: 11, color: C.blush, letterSpacing: 0.9, textTransform: 'uppercase' },
});
