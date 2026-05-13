import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { FlashList, FlashListRef } from '@shopify/flash-list';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { Message, TimerOption } from '../../types';
import { Sq, VeiledAvatar, RealAvatar } from '../../components/atoms';
import { MessageBubble, WingmanPanel, TimerPicker, TIMER_OPTIONS } from '../../components/molecules';
import { getCodename } from '../../utils/codename';
import { useScreenshotDetection } from '../../hooks/useScreenshotDetection';
import { useShallow } from 'zustand/react/shallow';
import { useChatStore } from '../../store/useChatStore';
import { RootStackParamList } from '../../navigation/RootNavigator';
import { useChat } from '../../hooks/useChat';
import { getCurrentUser } from '../../api/auth';
import { purgeSession } from '../../api/purge';
import { getSuggestion, rephrase } from '../../api/wingman';
import type { Message as DBMessage } from '../../types/database';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

function formatVanishLabel(seconds: number): string {
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  return `${Math.floor(seconds / 86400)}d`;
}

// Map DB message → UI message shape for MessageBubble
function toUIMessage(m: DBMessage, myId: string, matchId: string | number): Message {
  return {
    id: m.id,
    matchId,
    from: m.sender_id === myId ? 'me' : 'them',
    type: m.type as Message['type'],
    text: m.content ?? undefined,
    ts: new Date(m.created_at).getTime(),
    vanishAfterSec: m.vanish_after_seconds ?? undefined,
    viewedAt: m.viewed_at ? new Date(m.viewed_at).getTime() : undefined,
    timer: m.vanish_after_seconds
      ? { sec: m.vanish_after_seconds, label: formatVanishLabel(m.vanish_after_seconds) }
      : undefined,
  };
}

export const ChatScreen: React.FC<Props> = ({ route, navigation }) => {
  const { profile } = route.params;
  const matchIdStr: string = (route.params as any).matchId ?? String(profile.id);
  const matchIdNum = profile.id;
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(matchIdStr);

  const codename = getCodename(profile.id);
  const displayName = profile.isVeiled ? codename : (profile.realName ?? codename);

  const { detected: screenshotWarn } = useScreenshotDetection();

  // Only need purgeChat from the store — messages come from useChat below
  const { purgeChat } = useChatStore(
    useShallow((s) => ({ purgeChat: s.purgeChat })),
  );

  const [myUserId, setMyUserId] = useState('');
  const [input, setInput] = useState('');
  const [showMedia, setShowMedia] = useState(false);
  const [showTimer, setShowTimer] = useState(false);
  const [timer, setTimer] = useState<TimerOption>(TIMER_OPTIONS[1]);
  const [showPurge, setShowPurge] = useState(false);
  const [purgeStep, setPurgeStep] = useState(0);
  const [showWingman, setShowWingman] = useState(false);
  const [showRevealBanner, setShowRevealBanner] = useState(profile.revealState === 'pending');
  const [voiceRec, setVoiceRec] = useState(false);
  const [voiceSec, setVoiceSec] = useState(0);
  const [wingmanLoading, setWingmanLoading] = useState(false);
  // Local optimistic messages for mock (non-UUID) sessions
  const [localMsgs, setLocalMsgs] = useState<Message[]>([]);
  const voiceTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const flashListRef = useRef<FlashListRef<Message>>(null);

  useEffect(() => {
    getCurrentUser().then((u) => setMyUserId(u?.id ?? ''));
  }, []);

  // useChat handles all store subscriptions with useShallow internally — no infinite loop
  const { messages: dbMessages, sendText: sendTextAPI, markMessageViewed } = useChat({
    matchId: matchIdStr,
    myProfileId: myUserId,
  });

  // Convert DB messages to UI shape
  const dbUIMessages: Message[] = dbMessages.map((m) => toUIMessage(m, myUserId, matchIdNum));

  // Final message list: prefer DB messages when we have a real UUID match
  const allMsgs: Message[] = isUUID ? dbUIMessages : localMsgs;

  useEffect(() => {
    flashListRef.current?.scrollToEnd({ animated: true });
  }, [allMsgs.length, showWingman]);

  const startVoice = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setVoiceRec(true);
    setVoiceSec(0);
    voiceTimer.current = setInterval(() => setVoiceSec((s) => s + 1), 1000);
  }, []);

  const stopVoice = useCallback(() => {
    if (voiceTimer.current) clearInterval(voiceTimer.current);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setVoiceRec(false);
    setVoiceSec(0);
    // Optimistic local voice message
    const voiceMsg: Message = {
      id: Date.now(),
      matchId: matchIdNum,
      from: 'me',
      type: 'voice',
      ts: Date.now(),
    };
    setLocalMsgs((prev) => [...prev, voiceMsg]);
  }, [matchIdNum]);

  const sendText = useCallback(async (t?: string) => {
    const txt = (t ?? input).trim();
    if (!txt) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInput('');
    setShowWingman(false);

    if (isUUID && myUserId) {
      sendTextAPI(txt).catch((err) => {
        console.error('sendText failed:', err);
        Alert.alert('Message failed', 'Could not send. Please try again.');
      });
    } else {
      // Mock / offline: add locally
      const msg: Message = {
        id: Date.now(),
        matchId: matchIdNum,
        from: 'me',
        type: 'text',
        text: txt,
        ts: Date.now(),
      };
      setLocalMsgs((prev) => [...prev, msg]);
    }
  }, [input, isUUID, myUserId, matchIdNum, sendTextAPI]);

  const sendMedia = useCallback((type: 'image' | 'video') => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const msg: Message = {
      id: Date.now(),
      matchId: matchIdNum,
      from: 'me',
      type,
      ts: Date.now(),
    };
    setLocalMsgs((prev) => [...prev, msg]);
    setShowMedia(false);
  }, [matchIdNum]);

  const handlePurge = useCallback(async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (isUUID) {
      try { await purgeSession(matchIdStr); } catch (err) { console.error('Purge failed:', err); }
    }
    purgeChat(matchIdStr);
    setLocalMsgs([]);
    setShowPurge(false);
    setPurgeStep(0);
  }, [isUUID, matchIdStr, purgeChat]);

  // ── Wingman ────────────────────────────────────────────────
  const wingmanMessages = allMsgs.map((m) => ({ from: m.from, text: m.text ?? '' }));

  const handleWingmanSuggest = useCallback(async () => {
    setWingmanLoading(true);
    try {
      const result = await getSuggestion(matchIdStr, wingmanMessages);
      return result.suggestion;
    } catch {
      return "I find that genuinely interesting.";
    } finally {
      setWingmanLoading(false);
    }
  }, [matchIdStr, wingmanMessages]);

  const handleWingmanRephrase = useCallback(async (draft: string) => {
    setWingmanLoading(true);
    try {
      const result = await rephrase(matchIdStr, wingmanMessages, draft);
      return result.suggestion;
    } catch {
      return draft;
    } finally {
      setWingmanLoading(false);
    }
  }, [matchIdStr, wingmanMessages]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {screenshotWarn && (
        <View style={styles.screenshotWarn}>
          <Text style={{ fontSize: 16 }}>⚠️</Text>
          <View>
            <Text style={styles.warnTitle}>Screenshot attempt detected</Text>
            <Text style={styles.warnSub}>This has been logged. Discretion is everything.</Text>
          </View>
        </View>
      )}

      {/* Header */}
      <View style={styles.header}>
        <Sq size={36} radius={13} onPress={() => navigation.goBack()} fontSize={18}>‹</Sq>
        <View style={{ position: 'relative' }}>
          {profile.isVeiled
            ? <VeiledAvatar size={44} accent={profile.accentColor} />
            : <RealAvatar size={44} accent={profile.accentColor} />}
          <View style={styles.onlineDot} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.chatName, profile.isVeiled && { fontStyle: 'italic' }]}>
            {displayName}
          </Text>
          <Text style={styles.chatSub}>
            {profile.isVeiled ? '◎ Veiled · ' : '✓ Verified · '}msgs vanish 48h
          </Text>
        </View>
        <Sq
          size={36} radius={13} color={C.blush}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); setShowPurge(true); }}
          fontSize={15}
        >
          🔥
        </Sq>
      </View>

      {showRevealBanner && (
        <View style={styles.revealBanner}>
          <Text style={styles.revealText}>◎ Reveal request sent · Waiting for {displayName}</Text>
          <TouchableOpacity onPress={() => setShowRevealBanner(false)}>
            <Text style={{ color: C.ghost, fontSize: 12 }}>✕</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Messages */}
      <FlashList
        ref={flashListRef}
        data={allMsgs}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <MessageBubble
            msg={item}
            profile={profile}
            onView={
              item.type !== 'text' && item.from === 'them'
                ? () => { markMessageViewed(item.id as string).catch(console.error); }
                : undefined
            }
          />
        )}
        contentContainerStyle={styles.messageContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.connectedBadge}>
            <Text style={styles.connectedText}>✦ Connected · Messages vanish in 48h</Text>
          </View>
        }
        style={styles.messageArea}
      />

      {/* Wingman Panel */}
      {showWingman && (
        <WingmanPanel
          input={input}
          onClose={() => setShowWingman(false)}
          onUse={(t) => sendText(t)}
          onEditFirst={(t) => { setInput(t); setShowWingman(false); }}
          onSuggest={handleWingmanSuggest}
          onRephrase={handleWingmanRephrase}
          loading={wingmanLoading}
        />
      )}

      {showTimer && (
        <TimerPicker value={timer} onChange={(t) => setTimer(t)} />
      )}

      {showMedia && (
        <View style={styles.mediaPicker}>
          {(['image', 'video'] as const).map((type) => (
            <TouchableOpacity key={type} onPress={() => sendMedia(type)} style={styles.mediaBtn}>
              <Text style={{ fontSize: 20 }}>{type === 'image' ? '◈' : '▶'}</Text>
              <Text style={styles.mediaLabel}>{type}</Text>
              <Text style={styles.mediaHint}>Vanishes in {timer.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Input bar */}
      <View style={styles.inputBar}>
        <Sq
          size={40} radius={14}
          bg={showWingman ? C.wingman : 'transparent'}
          border={showWingman ? C.wingmanBorder : C.border}
          color={showWingman ? C.wingmanColor : C.muted}
          fontSize={15}
          onPress={() => { setShowWingman((s) => !s); setShowMedia(false); setShowTimer(false); }}
        >
          ✦
        </Sq>
        <Sq
          size={40} radius={14}
          bg={showTimer ? C.goldDim : 'transparent'}
          border={showTimer ? C.borderGold : C.border}
          color={showTimer ? C.goldLight : C.muted}
          fontSize={14}
          onPress={() => { setShowTimer((s) => !s); setShowMedia(false); }}
        >
          ◷
        </Sq>
        <Sq
          size={40} radius={14}
          bg={showMedia ? C.goldDim : 'transparent'}
          border={showMedia ? C.borderGold : C.border}
          color={showMedia ? C.goldLight : C.muted}
          fontSize={16}
          onPress={() => { setShowMedia((s) => !s); setShowTimer(false); }}
        >
          ◈
        </Sq>

        <View style={[styles.textInputWrap, { borderColor: input ? C.borderMid : C.border }]}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Say something real…"
            placeholderTextColor="rgba(242,232,216,0.22)"
            multiline
            style={styles.textInput}
            onSubmitEditing={() => sendText()}
          />
        </View>

        {input.trim() ? (
          <Sq
            size={40} radius={14}
            bg={profile.accentColor} border="transparent"
            color={C.obsidian} glow={profile.accentColor}
            fontSize={18} onPress={() => sendText()}
          >
            ↑
          </Sq>
        ) : (
          <Sq
            size={40} radius={14}
            bg={voiceRec ? C.blushDim : 'transparent'}
            border={voiceRec ? C.blush : C.border}
            color={voiceRec ? C.blush : C.muted}
            fontSize={16} glow={voiceRec ? C.blush : undefined}
            onPress={voiceRec ? stopVoice : startVoice}
          >
            {voiceRec ? `${voiceSec}s` : '♪'}
          </Sq>
        )}
      </View>

      {/* Purge Modal */}
      {showPurge && (
        <View style={styles.purgeOverlay}>
          {purgeStep === 0 ? (
            <View style={styles.purgeCard}>
              <View style={styles.purgeIcon}><Text style={{ fontSize: 26 }}>🔥</Text></View>
              <Text style={styles.purgeTitle}>Purge Session</Text>
              <Text style={styles.purgeBody}>
                All messages, media, and this match will be permanently erased.{'\n'}
                <Text style={{ color: C.blush }}>No trace. No recovery.</Text>
              </Text>
              <View style={styles.purgeActions}>
                <TouchableOpacity
                  onPress={() => setShowPurge(false)}
                  style={[styles.purgeBtn, { backgroundColor: 'transparent', borderColor: C.border }]}
                >
                  <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setPurgeStep(1)}
                  style={[styles.purgeBtn, styles.purgeBtnDestructive]}
                >
                  <Text style={styles.purgeDestructiveText}>Purge Everything</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.purgeSuccess}>
              <Text style={{ fontSize: 44, marginBottom: 16 }}>🔥</Text>
              <Text style={styles.purgeSuccessTitle}>Like it never happened.</Text>
              <Text style={styles.purgeSuccessBody}>Everything between you has been erased. You're clear.</Text>
              <TouchableOpacity onPress={handlePurge} style={styles.purgeCloseBtn}>
                <Text style={{ fontFamily: 'DMSans', fontSize: 11, color: C.muted }}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.obsidian },
  screenshotWarn: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 200,
    backgroundColor: 'rgba(196,132,122,0.96)', padding: 12, paddingHorizontal: 20,
    flexDirection: 'row', alignItems: 'center', gap: 10,
  },
  warnTitle: { fontFamily: 'DMSans-Medium', fontSize: 11, color: C.void },
  warnSub: { fontFamily: 'DMSans', fontSize: 10, color: 'rgba(0,0,0,0.55)' },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingTop: 52, paddingHorizontal: 16, paddingBottom: 12,
    backgroundColor: C.deep, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  onlineDot: {
    position: 'absolute', bottom: 0, right: -1,
    width: 11, height: 11, borderRadius: 5.5,
    backgroundColor: C.sage, borderWidth: 2, borderColor: C.deep,
  },
  chatName: { fontFamily: 'CormorantGaramond', fontSize: 18, color: C.cream },
  chatSub: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase' },
  revealBanner: {
    margin: 10, marginHorizontal: 16, padding: 10, paddingHorizontal: 14,
    borderRadius: 16, backgroundColor: C.veil, borderWidth: 1, borderColor: C.veilBorder,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  revealText: { fontFamily: 'DMSans', fontSize: 10, color: C.veilColor, letterSpacing: 0.8, flex: 1 },
  messageArea: { flex: 1 },
  messageContent: { padding: 16, paddingBottom: 12 },
  connectedBadge: { alignItems: 'center', marginBottom: 16 },
  connectedText: {
    fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase',
    backgroundColor: C.elevated, paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 99, borderWidth: 1, borderColor: C.border,
  },
  mediaPicker: {
    flexDirection: 'row', gap: 10, padding: 14, paddingHorizontal: 16,
    backgroundColor: C.deep, borderTopWidth: 1, borderTopColor: C.border,
  },
  mediaBtn: {
    flex: 1, padding: 13, borderRadius: 18, backgroundColor: C.elevated,
    borderWidth: 1, borderColor: C.border, alignItems: 'center', gap: 5,
  },
  mediaLabel: { fontFamily: 'DMSans', fontSize: 9, letterSpacing: 0.9, textTransform: 'uppercase', color: C.muted },
  mediaHint: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost },
  inputBar: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 10, paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 16,
    backgroundColor: C.deep, borderTopWidth: 1, borderTopColor: C.border,
  },
  textInputWrap: {
    flex: 1, backgroundColor: C.elevated, borderRadius: 18,
    borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11,
  },
  textInput: {
    fontFamily: 'CormorantGaramond-LightItalic', fontSize: 15,
    color: C.cream, lineHeight: 20, maxHeight: 80,
  },
  purgeOverlay: {
    ...StyleSheet.absoluteFillObject, zIndex: 300,
    backgroundColor: 'rgba(5,5,7,0.94)', alignItems: 'center', justifyContent: 'center', padding: 28,
  },
  purgeCard: {
    width: '100%', backgroundColor: C.elevated, borderRadius: 28,
    borderWidth: 1, borderColor: 'rgba(196,132,122,0.22)', padding: 28, alignItems: 'center', gap: 18,
  },
  purgeIcon: {
    width: 60, height: 60, borderRadius: 20, backgroundColor: C.blushDim,
    borderWidth: 1, borderColor: 'rgba(196,132,122,0.28)', alignItems: 'center', justifyContent: 'center',
  },
  purgeTitle: { fontFamily: 'CormorantGaramond', fontSize: 26, color: C.cream },
  purgeBody: { fontFamily: 'DMSans', fontSize: 12, color: C.muted, lineHeight: 20, textAlign: 'center' },
  purgeActions: { flexDirection: 'row', gap: 10, width: '100%' },
  purgeBtn: { flex: 1, padding: 14, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  purgeBtnDestructive: { flex: 2, backgroundColor: C.blushDim, borderColor: 'rgba(196,132,122,0.28)' },
  purgeDestructiveText: { fontFamily: 'DMSans-Medium', fontSize: 11, color: C.blush, letterSpacing: 0.8 },
  purgeSuccess: { alignItems: 'center' },
  purgeSuccessTitle: { fontFamily: 'CormorantGaramond-Light', fontSize: 28, color: C.cream, marginBottom: 10 },
  purgeSuccessBody: { fontFamily: 'DMSans', fontSize: 12, color: C.muted, lineHeight: 20, maxWidth: 240, textAlign: 'center', marginBottom: 24 },
  purgeCloseBtn: { paddingHorizontal: 28, paddingVertical: 12, borderRadius: 16, backgroundColor: C.elevated, borderWidth: 1, borderColor: C.border },
});
