import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { FlashList } from '@shopify/flash-list';
import { C } from '../../constants/colors';
import { Profile } from '../../types';
import { Tag, VeiledAvatar, RealAvatar } from '../../components/atoms';
import { getCodename } from '../../utils/codename';
import { MainTabParamList } from '../../navigation/MainTabNavigator';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { captureException } from '../../lib/sentry';
import { getMatches, getRevealRequests, respondToReveal, type MatchWithProfile } from '../../api/matches';
import { getProfile } from '../../api/profiles';
import type { RevealRequest } from '../../types/database';
import { supabase } from '../../lib/supabase';

const FILTERS = ['All', 'Veiled', 'Revealed', 'Acquaintance', 'Discreet'];

interface MatchRow {
  match: MatchWithProfile;
  profile: Profile;
}

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Matches'>,
  NativeStackScreenProps<RootStackParamList>
>;

export const MatchesScreen: React.FC<Props> = ({
  navigation,
}) => {
  const [filter, setFilter] = useState('All');
  const [matchRows, setMatchRows] = useState<MatchRow[]>([]);
  const [revealRequests, setRevealRequests] = useState<RevealRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const matches = await getMatches();
      // Load profiles for each match in parallel
      const rows = await Promise.all(
        matches.map(async (match, i) => {
          try {
            const dbProfile = await getProfile(match.otherProfileId);
            const uiProfile: Profile = {
              id: i,
              dbId: dbProfile.id,
              codename: dbProfile.codename,
              matchId: match.id,
              age: dbProfile.age ?? 0,
              city: dbProfile.city ?? '',
              mode: dbProfile.mode as Profile['mode'],
              tier: dbProfile.tier as Profile['tier'],
              accentColor: C.blush,
              gradient: '',
              lifestyle: (dbProfile.lifestyle_tier ?? 1) as Profile['lifestyle'],
              verified: dbProfile.is_verified,
              hasVoice: !!dbProfile.voice_intro_url,
              isVeiled: dbProfile.veil_enabled,
              revealState: match.revealed_at ? 'revealed' : match.reveal_state_a === 'requested' || match.reveal_state_b === 'requested' ? 'pending' : 'none',
              prompts: [],
              commStyle: dbProfile.comm_style ?? '',
              openTo: [],
              lastMsg: '',
              lastTime: new Date(match.created_at).toLocaleDateString(),
              unread: 0,
            };
            return { match, profile: uiProfile };
          } catch {
            return null;
          }
        })
      );

      setMatchRows(rows.filter(Boolean) as MatchRow[]);

      // Load all reveal requests across matches
      const allRequests = await Promise.all(
        matches.map((m) => getRevealRequests(m.id))
      );
      setRevealRequests(allRequests.flat().filter((r) => r.status === 'pending'));
    } catch (err) {
      captureException(err instanceof Error ? err : new Error(String(err)), { ctx: 'load matches' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    const channel = supabase
      .channel('matches-screen')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'matches' },
        () => { loadData(); },
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [loadData]);

  const handleRevealResponse = async (request: RevealRequest, accept: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await respondToReveal(request.id, request.match_id, accept);
      // Refresh to reflect new reveal state
      loadData();
    } catch (err) {
      captureException(err instanceof Error ? err : new Error(String(err)), { ctx: 'reveal response' });
    }
  };

  const filtered = matchRows.filter((row) => {
    const m = row.profile;
    if (filter === 'All') return true;
    if (filter === 'Veiled') return m.isVeiled;
    if (filter === 'Revealed') return !m.isVeiled;
    if (filter === 'Acquaintance') return m.mode === 'acquaintance';
    if (filter === 'Discreet') return m.mode === 'discreet';
    return true;
  });

  const pendingReveals = revealRequests.length;

  if (loading) {
    return (
      <View style={[styles.root, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={C.gold} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <FlashList
        data={filtered}
        keyExtractor={(row) => row.match.id}
        renderItem={({ item: row }) => {
          const m = row.profile;
          const codename = m.codename ?? getCodename(m.id);
          const name = m.isVeiled ? codename : (m.realName ?? codename);
          return (
            <TouchableOpacity
              key={row.match.id}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                navigation.navigate('Chat', { profile: m, matchId: row.match.id });
              }}
              style={[
                styles.matchRow,
                m.unread && m.unread > 0
                  ? { borderColor: m.accentColor + '33', shadowColor: m.accentColor }
                  : { borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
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

              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.matchName, m.isVeiled && { fontStyle: 'italic' }]}>{name}</Text>
                  <Text style={styles.matchAge}>{m.age}</Text>
                  {m.verified && !m.isVeiled && <Text style={{ fontSize: 9, color: C.gold }}>✓</Text>}
                </View>
                <Text style={styles.lastMsg} numberOfLines={1}>{m.lastMsg || 'New connection'}</Text>
                <Tag
                  color={m.mode === 'acquaintance' ? C.goldLight : C.blush}
                  bg={m.mode === 'acquaintance' ? C.goldDim : C.blushDim}
                  border={m.mode === 'acquaintance' ? C.borderGold : C.borderBlush}
                >
                  {m.mode === 'acquaintance' ? '✦ Acquaintance' : '◆ Discreet'}
                </Tag>
              </View>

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
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); loadData(); }}
            tintColor={C.gold}
          />
        }
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Your Connections</Text>
              <Text style={styles.subtitle}>
                {matchRows.length} mutual{pendingReveals > 0 ? ` · ${pendingReveals} reveal pending` : ''}
              </Text>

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

            {/* Reveal request banners */}
            {revealRequests.map((req) => {
              const matchRow = matchRows.find((r) => r.match.id === req.match_id);
              const requesterName = matchRow ? (matchRow.profile.codename ?? getCodename(matchRow.profile.id)) : 'Someone';
              return (
                <View key={req.id} style={styles.revealBanner}>
                  <View style={styles.revealIcon}>
                    <Text style={{ fontSize: 18 }}>◎</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.revealTitle}>{requesterName} requested a reveal</Text>
                    {req.message && <Text style={styles.revealBody}>"{req.message}"</Text>}
                  </View>
                  <View style={styles.revealBtns}>
                    <TouchableOpacity
                      onPress={() => handleRevealResponse(req, true)}
                      style={styles.acceptBtn}
                    >
                      <Text style={styles.acceptText}>Accept</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleRevealResponse(req, false)}
                      style={styles.notYetBtn}
                    >
                      <Text style={styles.notYetText}>Not yet</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </>
        }
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingTop: 40 }}>
            <Text style={{ fontFamily: 'CormorantGaramond-Light', fontSize: 20, color: C.muted }}>
              No connections yet
            </Text>
            <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.ghost, marginTop: 8 }}>
              Keep swiping in Discovery
            </Text>
          </View>
        }
        contentContainerStyle={{ padding: 14, paddingTop: 0, paddingBottom: 100 }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  header: { paddingTop: 56, paddingHorizontal: 18 },
  title: { fontFamily: 'CormorantGaramond-Light', fontSize: 28, color: C.cream, marginBottom: 4, letterSpacing: 0.4 },
  subtitle: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 16 },
  filterRow: { marginBottom: 4 },
  filterPill: { paddingHorizontal: 13, paddingVertical: 5, borderRadius: 99, borderWidth: 1, marginRight: 7 },
  filterText: { fontFamily: 'DMSans', fontSize: 9, letterSpacing: 0.9 },
  revealBanner: {
    margin: 14, marginTop: 14, padding: 14, paddingHorizontal: 16,
    borderRadius: 20, backgroundColor: C.veil, borderWidth: 1, borderColor: C.veilBorder,
    flexDirection: 'row', alignItems: 'center', gap: 14,
  },
  revealIcon: {
    width: 40, height: 40, borderRadius: 14,
    backgroundColor: 'rgba(160,140,200,0.2)', borderWidth: 1, borderColor: C.veilBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  revealTitle: { fontFamily: 'DMSans', fontSize: 10, color: C.veilColor, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 2 },
  revealBody: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  revealBtns: { gap: 6 },
  acceptBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, backgroundColor: C.goldDim, borderWidth: 1, borderColor: C.borderGold },
  acceptText: { fontFamily: 'DMSans-Medium', fontSize: 9, color: C.goldLight, letterSpacing: 0.9 },
  notYetBtn: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10, backgroundColor: 'transparent', borderWidth: 1, borderColor: C.border },
  notYetText: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9 },
  matchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, paddingHorizontal: 16,
    borderRadius: 22, backgroundColor: C.elevated, borderWidth: 1,
    shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  revealDot: {
    position: 'absolute', bottom: -2, right: -2, width: 16, height: 16,
    borderRadius: 6, borderWidth: 2, borderColor: C.elevated, alignItems: 'center', justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  matchName: { fontFamily: 'CormorantGaramond', fontSize: 17, color: C.cream },
  matchAge: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  lastMsg: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, marginBottom: 3 },
  timeText: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.8 },
  unreadBadge: { width: 20, height: 20, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontFamily: 'DMSans-SemiBold', fontSize: 9, color: C.obsidian },
});
