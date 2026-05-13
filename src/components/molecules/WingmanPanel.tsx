import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { C } from '../../constants/colors';
import * as Haptics from 'expo-haptics';

const SUGGESTIONS = [
  "That's a beautiful way to put it. Silence really is its own language.",
  'You have a way of saying exactly what I was thinking.',
  "I'd love to hear more about what draws you to that.",
];

const REPHRASE: Record<string, string> = {
  hey: "I've been thinking about you.",
  'what are you doing': 'What does your evening look like?',
  'want to meet': 'I find myself wanting to continue this in person.',
  "you're beautiful": "There's something about the way you express yourself that stays with me.",
};

interface WingmanPanelProps {
  input: string;
  onClose: () => void;
  onUse: (text: string) => void;
  onEditFirst: (text: string) => void;
  // Optional real API callbacks — falls back to mock if not provided
  onSuggest?: () => Promise<string>;
  onRephrase?: (draft: string) => Promise<string>;
  loading?: boolean;
}

type WingmanMode = 'suggest' | 'rephrase' | 'tone';

export const WingmanPanel: React.FC<WingmanPanelProps> = ({
  input,
  onClose,
  onUse,
  onEditFirst,
  onSuggest,
  onRephrase,
  loading: externalLoading = false,
}) => {
  const [mode, setMode] = useState<WingmanMode>('suggest');
  const [internalLoading, setInternalLoading] = useState(false);
  const loading = externalLoading || internalLoading;
  const [result, setResult] = useState<string | null>(null);

  const activate = async (m: WingmanMode) => {
    setMode(m);
    setInternalLoading(true);
    setResult(null);
    try {
      if (m === 'suggest' && onSuggest) {
        setResult(await onSuggest());
      } else if (m === 'rephrase' && onRephrase && input.trim()) {
        setResult(await onRephrase(input));
      } else if (m === 'tone' && onRephrase && input.trim()) {
        setResult(await onRephrase(input));
      } else {
        // Mock fallback
        await new Promise((r) => setTimeout(r, 1200));
        if (m === 'rephrase' || m === 'tone') {
          const lower = input.toLowerCase();
          const key = Object.keys(REPHRASE).find((k) => lower.includes(k));
          setResult(
            key
              ? REPHRASE[key]
              : `${input.charAt(0).toUpperCase() + input.slice(1).replace(/[.?!]?$/, '.')} Perhaps.`
          );
        } else {
          setResult(SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)]);
        }
      }
    } catch {
      setResult(SUGGESTIONS[Math.floor(Math.random() * SUGGESTIONS.length)]);
    } finally {
      setInternalLoading(false);
    }
  };

  const modes = [
    { id: 'suggest' as WingmanMode, label: 'Suggest reply', icon: '◎' },
    { id: 'rephrase' as WingmanMode, label: 'Rephrase mine', icon: '◈' },
    { id: 'tone' as WingmanMode, label: 'Soften tone', icon: '♡' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.iconBadge}>
          <Text style={{ fontSize: 13 }}>✦</Text>
        </View>
        <Text style={styles.title}>AI Wingman</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Text style={{ color: C.ghost, fontSize: 14 }}>✕</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.modeRow}>
        {modes.map((m) => (
          <TouchableOpacity
            key={m.id}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              activate(m.id);
            }}
            style={[
              styles.modeBtn,
              mode === m.id && result
                ? { backgroundColor: C.wingman, borderColor: C.wingmanBorder }
                : { backgroundColor: 'transparent', borderColor: C.border },
            ]}
          >
            <Text style={{ fontSize: 14, marginBottom: 2 }}>{m.icon}</Text>
            <Text
              style={[
                styles.modeLabel,
                { color: mode === m.id && result ? C.wingmanColor : C.muted },
              ]}
            >
              {m.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading && (
        <View style={[styles.resultBox, { backgroundColor: C.wingman, borderColor: C.wingmanBorder }]}>
          <View style={styles.dots}>
            {[0, 1, 2].map((i) => (
              <View
                key={i}
                style={[styles.dot, { backgroundColor: C.wingmanColor }]}
              />
            ))}
          </View>
          <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.wingmanColor }}>
            Thinking…
          </Text>
        </View>
      )}

      {result && !loading && (
        <View style={[styles.resultBox, { backgroundColor: C.wingman, borderColor: C.wingmanBorder }]}>
          <Text style={styles.resultText}>"{result}"</Text>
          <View style={styles.resultActions}>
            <TouchableOpacity
              onPress={() => onEditFirst(result)}
              style={[styles.actionBtn, { borderColor: C.wingmanBorder }]}
            >
              <Text style={[styles.actionText, { color: C.wingmanColor }]}>Edit first</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                onUse(result);
              }}
              style={[
                styles.actionBtn,
                styles.actionBtnPrimary,
                { backgroundColor: C.wingman + '99', borderColor: C.wingmanBorder },
              ]}
            >
              <Text style={[styles.actionText, { color: C.wingmanColor, fontFamily: 'DMSans-Medium' }]}>
                Send this ✦
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: C.deep,
    borderTopWidth: 1,
    borderTopColor: C.wingmanBorder,
    padding: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: C.wingman,
    borderWidth: 1,
    borderColor: C.wingmanBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'DMSans-Medium',
    fontSize: 10,
    color: C.wingmanColor,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    flex: 1,
  },
  closeBtn: { padding: 4 },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  modeLabel: { fontFamily: 'DMSans', fontSize: 9, letterSpacing: 0.8 },
  resultBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  resultText: {
    fontFamily: 'CormorantGaramond-LightItalic',
    fontSize: 15,
    color: C.cream,
    lineHeight: 24,
    marginBottom: 12,
  },
  resultActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  actionBtnPrimary: { flex: 2 },
  actionText: { fontFamily: 'DMSans', fontSize: 10, letterSpacing: 0.8 },
  dots: { flexDirection: 'row', gap: 4, marginRight: 8 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
