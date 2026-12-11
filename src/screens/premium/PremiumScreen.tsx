import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { PURCHASES_ENABLED, purchaseTier } from '../../lib/purchases';
import type { MemberTier } from '../../types/database';
import { C } from '../../constants/colors';
import { MainTabParamList } from '../../navigation/MainTabNavigator';

type TierId = 'pearl' | 'onyx' | 'obsidian' | 'velvet';

interface TierDef {
  id: TierId;
  name: string;
  price: string;
  period?: string;
  sub: string;
  color: string;
  bg: string;
  border: string;
  features: string[];
  locked: string[];
  popular?: boolean;
}

const TIERS: TierDef[] = [
  {
    id: 'pearl',
    name: 'Pearl',
    price: 'Free',
    sub: 'Begin your journey',
    color: C.ghost,
    bg: 'transparent',
    border: C.border,
    features: ['5 connections/day', 'Basic discovery', 'Public profile only'],
    locked: ['Ghost Mode', 'Veil controls', 'AI Wingman', 'Disappearing media', 'Voice intro'],
  },
  {
    id: 'onyx',
    name: 'Onyx',
    price: '₹999',
    period: '/mo',
    sub: 'For the intentional',
    color: '#A0A0C0',
    bg: 'rgba(100,100,160,0.12)',
    border: 'rgba(120,120,180,0.28)',
    features: ['Unlimited connections', 'Ghost Mode', 'Voice intro', 'Veil controls', 'Disappearing media', 'AI Wingman (10/day)'],
    locked: ['Travel Mode', 'Priority placement', 'Concierge matching'],
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    price: '₹2,999',
    period: '/mo',
    sub: 'For those who know',
    color: '#C0B8D8',
    bg: 'rgba(140,120,200,0.14)',
    border: 'rgba(160,140,220,0.30)',
    features: ['Everything in Onyx', 'Verified badge', 'Travel Mode', 'Priority placement', 'AI Wingman (unlimited)', 'Proximity Pulse', 'Scheduled purge'],
    locked: ['Concierge matching'],
    popular: true,
  },
  {
    id: 'velvet',
    name: 'Velvet Black',
    price: '₹7,999',
    period: '/mo',
    sub: 'No compromises',
    color: C.goldLight,
    bg: C.goldDim,
    border: C.borderGold,
    features: ['Everything in Obsidian', 'Velvet Concierge', 'Weekly curated intros', 'Mood Ring analytics', 'Dedicated support'],
    locked: [],
  },
];

export const PremiumScreen: React.FC<BottomTabScreenProps<MainTabParamList, 'Premium'>> = () => {
  const [selected, setSelected] = useState<TierId>('obsidian');
  const active = TIERS.find((t) => t.id === selected)!;

  return (
    <ScrollView style={styles.root} showsVerticalScrollIndicator={false}>
      <View style={styles.inner}>
        <Text style={styles.heading}>Choose your tier</Text>
        <Text style={styles.sub}>Every tier is private. Every feature is intentional.</Text>

        {/* Tier selector */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.selectorRow}
          contentContainerStyle={{ gap: 7 }}
        >
          {TIERS.map((t) => (
            <TouchableOpacity
              key={t.id}
              onPress={() => {
                Haptics.selectionAsync();
                setSelected(t.id);
              }}
              style={[
                styles.selectorBtn,
                selected === t.id
                  ? { backgroundColor: t.bg, borderColor: t.border }
                  : { backgroundColor: C.elevated, borderColor: C.border },
              ]}
              activeOpacity={0.8}
            >
              {t.popular && (
                <View style={styles.popularBadge}>
                  <Text style={styles.popularText}>Most popular</Text>
                </View>
              )}
              <Text style={[styles.selectorName, { color: selected === t.id ? t.color : C.muted }]}>
                {t.name}
              </Text>
              <Text style={[styles.selectorPrice, { color: selected === t.id ? t.color : C.ghost }]}>
                {t.price}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Active tier detail */}
        <View
          style={[
            styles.detailCard,
            { backgroundColor: active.bg || C.elevated, borderColor: active.border || C.border },
          ]}
        >
          <View style={styles.detailHeader}>
            <Text style={[styles.detailName, { color: active.color }]}>{active.name}</Text>
            <Text style={styles.detailSub}>{active.sub}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>{active.price}</Text>
              {active.period && <Text style={styles.period}>{active.period}</Text>}
            </View>
          </View>

          <View style={styles.featureList}>
            {active.features.map((f) => (
              <View key={f} style={styles.featureRow}>
                <Text style={[styles.featureDot, { color: active.color }]}>✦</Text>
                <Text style={styles.featureText}>{f}</Text>
              </View>
            ))}
            {active.locked.map((f) => (
              <View key={f} style={[styles.featureRow, { opacity: 0.35 }]}>
                <Text style={[styles.featureDot, { color: C.ghost }]}>◇</Text>
                <Text style={[styles.featureText, { textDecorationLine: 'line-through' }]}>{f}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* CTA */}
        {active.id !== 'pearl' && (
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              if (!PURCHASES_ENABLED) {
                Alert.alert('Memberships open soon', "We'll let you know the moment upgrades are available.");
                return;
              }
              purchaseTier(active.id as Exclude<MemberTier, 'pearl'>).catch((e) =>
                Alert.alert('Purchase failed', e?.message ?? 'Please try again.'),
              );
            }}
            style={[
              styles.ctaBtn,
              active.id === 'velvet'
                ? { backgroundColor: C.gold, borderColor: 'transparent', shadowColor: C.gold }
                : { backgroundColor: active.bg, borderColor: active.border },
            ]}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.ctaText,
                { color: active.id === 'velvet' ? C.obsidian : active.color },
              ]}
            >
              Begin {active.name} · {active.price}{active.period ?? ''}
            </Text>
          </TouchableOpacity>
        )}

        {/* AI Wingman callout */}
        <View style={[styles.callout, { backgroundColor: C.wingman, borderColor: C.wingmanBorder }]}>
          <View style={styles.calloutHeader}>
            <View style={styles.calloutIcon}>
              <Text style={{ fontSize: 16 }}>✦</Text>
            </View>
            <View>
              <Text style={[styles.calloutTitle, { color: C.wingmanColor }]}>AI Wingman</Text>
              <Text style={styles.calloutSub}>Onyx and above</Text>
            </View>
          </View>
          <Text style={styles.calloutBody}>
            "Rephrases your messages, corrects grammar, suggests replies based on your conversation pattern. Your voice — just more refined."
          </Text>
        </View>

        {/* Concierge callout */}
        <View style={[styles.callout, { backgroundColor: C.goldDim, borderColor: C.borderGold }]}>
          <Text style={styles.conciergeLabel}>✦ Velvet Concierge</Text>
          <Text style={styles.calloutBody}>
            "A human matchmaker — not an algorithm — who understands your life and makes curated introductions weekly."
          </Text>
          <Text style={styles.conciergeNote}>Exclusive to Velvet Black members.</Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  inner: { padding: 18, paddingTop: 56, paddingBottom: 100 },
  heading: {
    fontFamily: 'CormorantGaramond-Light',
    fontSize: 30,
    color: C.cream,
    marginBottom: 4,
    letterSpacing: 0.4,
  },
  sub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, marginBottom: 20, lineHeight: 18 },
  selectorRow: { marginBottom: 20 },
  selectorBtn: {
    flexShrink: 0,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    gap: 3,
    position: 'relative',
  },
  popularBadge: {
    position: 'absolute',
    top: -8,
    alignSelf: 'center',
    backgroundColor: C.gold,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  popularText: {
    fontFamily: 'DMSans-SemiBold',
    fontSize: 7,
    color: C.obsidian,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  selectorName: { fontFamily: 'CormorantGaramond', fontSize: 15 },
  selectorPrice: { fontFamily: 'DMSans-Medium', fontSize: 10 },
  detailCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    marginBottom: 16,
  },
  detailHeader: { marginBottom: 18 },
  detailName: { fontFamily: 'CormorantGaramond-Light', fontSize: 28, marginBottom: 4, letterSpacing: 0.5 },
  detailSub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, marginBottom: 10 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  price: { fontFamily: 'CormorantGaramond-Light', fontSize: 36, color: C.cream },
  period: { fontFamily: 'DMSans', fontSize: 12, color: C.muted },
  featureList: { gap: 9 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  featureDot: { fontSize: 12, flexShrink: 0 },
  featureText: { fontFamily: 'DMSans', fontSize: 12, color: C.muted },
  ctaBtn: {
    width: '100%',
    padding: 17,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 10,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 32,
    elevation: 0,
  },
  ctaText: { fontFamily: 'DMSans-SemiBold', fontSize: 13, letterSpacing: 0.9 },
  callout: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    marginBottom: 10,
  },
  calloutHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  calloutIcon: {
    width: 36,
    height: 36,
    borderRadius: 13,
    backgroundColor: 'rgba(100,160,255,0.22)',
    borderWidth: 1,
    borderColor: C.wingmanBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutTitle: { fontFamily: 'DMSans-Medium', fontSize: 11, letterSpacing: 0.8 },
  calloutSub: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  calloutBody: {
    fontFamily: 'CormorantGaramond-LightItalic',
    fontSize: 14,
    color: C.cream,
    lineHeight: 22,
  },
  conciergeLabel: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.gold,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  conciergeNote: { fontFamily: 'DMSans', fontSize: 10, color: C.muted, marginTop: 6 },
});
