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
  ActivityIndicator,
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
import * as ImagePicker from 'expo-image-picker';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';
import { getRevealedPhotoUrl } from '../../api/storage';
import { SafetySheet } from '../../components/molecules/SafetySheet';
import { captureException } from '../../lib/sentry';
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
    mediaKey: m.media_url ?? undefined,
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

  const codename = profile.codename ?? getCodename(profile.id);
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
  const [wingmanLoading, setWingmanLoading] = useState(false);
  const [showSafety, setShowSafety] = useState(false);
  const [uploading, setUploading] = useState(false);
  const voice = useVoiceRecorder(60);
  const voiceRec = voice.recording;
  const voiceSec = voice.elapsed;
  const flashListRef = useRef<FlashListRef<Message>>(null);

  useEffect(() => {
    getCurrentUser().then((u) => setMyUserId(u?.id ?? ''));
  }, []);

  // After a mutual reveal, show their real photo (RLS gates this server-side).
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (profile.revealState !== 'revealed' || !profile.dbId) return;
    getRevealedPhotoUrl(profile.dbId).then(setPhotoUrl).catch(() => undefined);
  }, [profile.revealState, profile.dbId]);

  // useChat handles all store subscriptions with useShallow internally — no infinite loop
  const { messages: dbMessages, sendText: sendTextAPI, sendMedia: sendMediaAPI, markMessageViewed } = useChat({
    matchId: matchIdStr,
    myProfileId: myUserId,
  });

  // Convert DB messages to UI shape
  const dbUIMessages: Message[] = dbMessages.map((m) => toUIMessage(m, myUserId, matchIdNum));

  const allMsgs: Message[] = isUUID ? dbUIMessages : [];

  useEffect(() => {
    flashListRef.current?.scrollToEnd({ animated: true });
  }, [allMsgs.length, showWingman]);

  const startVoice = useCallback(() => {
    if (!isUUID) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    voice.start().catch((err) => captureException(err, { fn: 'startVoice' }));
  }, [isUUID, voice]);

  const stopVoice = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    voice.stop().catch((err) => captureException(err, { fn: 'stopVoice' }));
  }, [voice]);

  // When a recording finishes, upload and send it as a voice note.
  useEffect(() => {
    if (!voice.recorded || !voice.recordingUri || !isUUID) return;
    const uri = voice.recordingUri;
    voice.reset();
    setUploading(true);
    sendMediaAPI(uri, 'voice')
      .catch((err) => {
        captureException(err, { fn: 'sendVoice' });
        Alert.alert('Voice note failed', 'Could not send your voice note. Please try again.');
      })
      .finally(() => setUploading(false));
  }, [voice.recorded, voice.recordingUri, isUUID, sendMediaAPI, voice]);

  const sendText = useCallback(async (t?: string) => {
    const txt = (t ?? input).trim();
    if (!txt) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setInput('');
    setShowWingman(false);

    if (!isUUID || !myUserId) return;
    sendTextAPI(txt).catch((err) => {
      captureException(err, { fn: 'sendText' });
      setInput(txt);
      Alert.alert('Message failed', 'Could not send. Please try again.');
    });
  }, [input, isUUID, myUserId, sendTextAPI]);

  const sendMedia = useCallback(async (type: 'image' | 'video') => {
    if (!isUUID) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setShowMedia(false);
    // The system photo picker needs no library permission (iOS 14+, Android).
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: type === 'image' ? ['images'] : ['videos'],
      quality: 0.8,
      videoMaxDuration: 60,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.[0]?.uri) return;
    setUploading(true);
    try {
      await sendMediaAPI(result.assets[0].uri, type, timer.sec);
    } catch (err: any) {
      captureException(err, { fn: 'sendMedia' });
      Alert.alert('Upload failed', err?.message ?? 'Could not send. Please try again.');
    } finally {
      setUploading(false);
    }
  }, [isUUID, sendMediaAPI, timer.sec]);

  const handlePurge = useCallback(async () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    if (isUUID) {
      try {
        await purgeSession(matchIdStr);
      } catch (err) {
        captureException(err, { fn: 'purgeSession' });
        setShowPurge(false);
        setPurgeStep(0);
        Alert.alert('Purge failed', 'Nothing was deleted. Please try again.');
        return;
      }
    }
    purgeChat(matchIdStr);
    setPurgeStep(2);
  }, [isUUID, matchIdStr, purgeChat]);

  // ── Wingman ────────────────────────────────────────────────
  const wingmanMessages = allMsgs.map((m) => ({ from: m.from, text: m.text ?? '' }));

  const handleWingmanSuggest = useCallback(async () => {
    setWingmanLoading(true);
    try {
      const result = await getSuggestion(matchIdStr, wingmanMessages);
      return result.suggestion;
    } finally {
      setWingmanLoading(false);
    }
  }, [matchIdStr, wingmanMessages]);

  const handleWingmanRephrase = useCallback(async (draft: string) => {
    setWingmanLoading(true);
    try {
      const result = await rephrase(matchIdStr, wingmanMessages, draft);
      return result.suggestion;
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
            <Text style={styles.warnTitle}>Screenshot detected</Text>
            <Text style={styles.warnSub}>Please respect their privacy. Discretion is everything.</Text>
          </View>
        </View>
      )}

      {/* Header */}
      <View style={styles.header}>
        <Sq size={36} radius={13} onPress={() => navigation.goBack()} fontSize={18}>‹</Sq>
        <View style={{ position: 'relative' }}>
          {photoUrl
            ? <RealAvatar size={44} accent={profile.accentColor} imageUri={photoUrl} />
            : profile.isVeiled
              ? <VeiledAvatar size={44} accent={profile.accentColor} />
              : <RealAvatar size={44} accent={profile.accentColor} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.chatName, profile.isVeiled && { fontStyle: 'italic' }]}>
            {displayName}
          </Text>
          <Text style={styles.chatSub}>
            {profile.isVeiled ? '◎ Veiled · ' : '✦ Revealed · '}{uploading ? 'sending…' : 'media vanishes after viewing'}
          </Text>
        </View>
        <Sq
          size={36} radius={13} color={C.muted}
          onPress={() => setShowSafety(true)}
          fontSize={15}
        >
          ⋯
        </Sq>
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
            <Text style={styles.connectedText}>
              {isUUID ? '✦ Connected · Photos, videos & voice notes vanish after viewing' : '◎ This connection is no longer available'}
            </Text>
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
            editable={isUUID}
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

      <SafetySheet
        visible={showSafety}
        targetId={profile.dbId}
        targetName={displayName}
        matchId={isUUID ? matchIdStr : undefined}
        onClose={() => setShowSafety(false)}
        onBlocked={() => {
          purgeChat(matchIdStr);
          navigation.goBack();
        }}
      />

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
                  onPress={() => { setPurgeStep(1); handlePurge(); }}
                  style={[styles.purgeBtn, styles.purgeBtnDestructive]}
                >
                  <Text style={styles.purgeDestructiveText}>Purge Everything</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : purgeStep === 1 ? (
            <View style={styles.purgeSuccess}>
              <ActivityIndicator color={C.blush} size="large" />
              <Text style={[styles.purgeSuccessBody, { marginTop: 16 }]}>Erasing…</Text>
            </View>
          ) : (
            <View style={styles.purgeSuccess}>
              <Text style={{ fontSize: 44, marginBottom: 16 }}>🔥</Text>
              <Text style={styles.purgeSuccessTitle}>Like it never happened.</Text>
              <Text style={styles.purgeSuccessBody}>Everything between you has been erased. You're clear.</Text>
              <TouchableOpacity
                onPress={() => { setShowPurge(false); setPurgeStep(0); navigation.goBack(); }}
                style={styles.purgeCloseBtn}
              >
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
