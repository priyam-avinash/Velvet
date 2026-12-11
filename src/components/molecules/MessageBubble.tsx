import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { C } from '../../constants/colors';
import { Message, Profile } from '../../types';
import { Sq } from '../atoms/Sq';
import { fmtTime } from '../../utils/time';
import { useDisappearingMedia } from '../../hooks/useDisappearingMedia';
import { ChatVisualMedia, ChatVoicePlayer } from './ChatMedia';

interface Props {
  msg: Message;
  profile: Pick<Profile, 'accentColor' | 'isVeiled'>;
  /** Called when a received media message is first opened. Optional. */
  onView?: () => void;
}

function fmtCountdown(sec: number): string {
  if (sec >= 3600) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  if (sec >= 60) return `${Math.floor(sec / 60)}m`;
  return `${sec}s`;
}

export const MessageBubble: React.FC<Props> = ({ msg, profile, onView }) => {
  const isMe = msg.from === 'me';

  const { opened, expired, countdown, open } = useDisappearingMedia({
    durationSec: msg.vanishAfterSec ?? msg.timer?.sec ?? null,
    alreadyViewedAt: msg.viewedAt,
  });

  const bubbleRadius = isMe
    ? { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 20, borderBottomRightRadius: 6 }
    : { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomLeftRadius: 6, borderBottomRightRadius: 20 };

  const handleOpen = () => {
    open();
    onView?.();
  };

  return (
    <View style={[styles.row, { justifyContent: isMe ? 'flex-end' : 'flex-start' }]}>
      <View style={[styles.col, { alignItems: isMe ? 'flex-end' : 'flex-start' }]}>
        {msg.type === 'text' && (
          <View
            style={[
              styles.textBubble,
              bubbleRadius,
              {
                backgroundColor: isMe ? profile.accentColor + '33' : C.elevated,
                borderColor: isMe ? profile.accentColor + '44' : C.border,
              },
            ]}
          >
            <Text style={styles.bodyText}>{msg.text}</Text>
          </View>
        )}

        {msg.type === 'voice' && (
          <View
            style={[
              styles.voiceBubble,
              {
                backgroundColor: isMe ? profile.accentColor + '28' : C.elevated,
                borderColor: isMe ? profile.accentColor + '33' : C.border,
              },
            ]}
          >
            <ChatVoicePlayer
              mediaKey={msg.mediaKey}
              accent={profile.accentColor}
              isMe={isMe}
              onFirstPlay={isMe ? undefined : onView}
            />
          </View>
        )}

        {(msg.type === 'image' || msg.type === 'video') && (
          <View
            style={[
              styles.mediaBubble,
              { borderColor: C.border, backgroundColor: C.elevated },
            ]}
          >
            {isMe && !expired ? (
              <View style={styles.mediaCenter}>
                <Text style={{ fontSize: 24 }}>{msg.type === 'video' ? '▶' : '◈'}</Text>
                <Text style={styles.tapText}>{msg.viewedAt ? 'Opened' : 'Sent'}</Text>
                {(msg.vanishAfterSec != null || msg.timer?.label) && (
                  <Text style={styles.vanishHint}>
                    Vanishes {msg.timer?.label ?? fmtCountdown(msg.vanishAfterSec!)} after opening
                  </Text>
                )}
              </View>
            ) : expired ? (
              <View style={styles.mediaCenter}>
                <Text style={{ fontSize: 24 }}>◎</Text>
                <Text style={styles.vanishedText}>Vanished</Text>
              </View>
            ) : !opened ? (
              <TouchableOpacity onPress={handleOpen} style={styles.mediaCenter}>
                <Text style={{ fontSize: 26 }}>{msg.type === 'video' ? '▶' : '◈'}</Text>
                <Text style={styles.tapText}>Tap to view</Text>
                {(msg.vanishAfterSec != null || msg.timer?.label) && (
                  <Text style={styles.vanishHint}>
                    Vanishes in {msg.timer?.label ?? fmtCountdown(msg.vanishAfterSec!)}
                  </Text>
                )}
              </TouchableOpacity>
            ) : (
              <>
              <ChatVisualMedia type={msg.type as 'image' | 'video'} mediaKey={msg.mediaKey} />
              <View style={styles.mediaOpenedOverlay} pointerEvents="box-none">
                {countdown != null && countdown > 0 && (
                  <View style={[styles.countdownBadge, { backgroundColor: 'rgba(0,0,0,0.7)' }]}>
                    <View
                      style={[
                        styles.countdownDot,
                        { backgroundColor: countdown > 10 ? C.sage : C.blush },
                      ]}
                    />
                    <Text
                      style={[
                        styles.countdownText,
                        { color: countdown > 10 ? C.sage : C.blush },
                      ]}
                    >
                      {fmtCountdown(countdown)}
                    </Text>
                  </View>
                )}
              </View>
              </>
            )}
          </View>
        )}

        <Text style={styles.timestamp}>
          {fmtTime(msg.ts)}
          {isMe ? ' · ✓' : ''}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', marginBottom: 8 },
  col: { maxWidth: '72%', gap: 3 },
  textBubble: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
  },
  bodyText: {
    fontFamily: 'CormorantGaramond',
    fontSize: 15,
    color: C.cream,
    lineHeight: 24,
  },
  voiceBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 20,
    borderWidth: 1,
    minWidth: 150,
  },
  waveform: { flex: 1 },
  waveformTrack: {
    height: 2,
    borderRadius: 1,
    backgroundColor: C.border,
    position: 'relative',
  },
  waveformFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 1,
  },
  duration: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost },
  mediaBubble: {
    borderRadius: 20,
    width: 180,
    height: 220,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mediaCenter: { alignItems: 'center', padding: 20 },
  tapText: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.gold,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    marginTop: 6,
  },
  vanishHint: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, marginTop: 4 },
  vanishedText: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.ghost,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  mediaOpenedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    padding: 8,
  },
  countdownBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  countdownDot: { width: 6, height: 6, borderRadius: 3 },
  countdownText: { fontFamily: 'DMSans', fontSize: 9 },
  timestamp: { fontFamily: 'DMSans', fontSize: 8, color: C.ghost, letterSpacing: 0.5 },
});
