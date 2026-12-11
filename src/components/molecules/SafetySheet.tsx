import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { C } from '../../constants/colors';
import { REPORT_REASONS, ReportReason, blockUser, reportUser } from '../../api/safety';

interface Props {
  visible: boolean;
  targetId?: string;
  targetName: string;
  matchId?: string;
  onClose: () => void;
  /** Called after a successful block or report (the member is now blocked). */
  onBlocked?: () => void;
}

type Stage = 'menu' | 'report';

/**
 * Block / report sheet. Required by App Store guideline 1.2 and Google
 * Play's UGC policy for any app where members can contact each other.
 */
export const SafetySheet: React.FC<Props> = ({
  visible,
  targetId,
  targetName,
  matchId,
  onClose,
  onBlocked,
}) => {
  const [stage, setStage] = useState<Stage>('menu');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    if (busy) return;
    setStage('menu');
    setReason(null);
    setDetails('');
    onClose();
  };

  const done = (title: string, body: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setBusy(false);
    setStage('menu');
    setReason(null);
    setDetails('');
    onClose();
    onBlocked?.();
    Alert.alert(title, body);
  };

  const handleBlock = () => {
    if (!targetId) return;
    Alert.alert(
      `Block ${targetName}?`,
      "They won't be able to see your profile or message you, and your connection will end.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await blockUser(targetId);
              done('Blocked', `${targetName} can no longer see or contact you.`);
            } catch (e: any) {
              setBusy(false);
              Alert.alert('Something went wrong', e?.message ?? 'Please try again.');
            }
          },
        },
      ],
    );
  };

  const handleReport = async () => {
    if (!targetId || !reason) return;
    setBusy(true);
    try {
      await reportUser({
        targetId,
        reason,
        details: details.trim() || undefined,
        matchId,
        alsoBlock: true,
      });
      done(
        'Report sent',
        `Thank you. Our safety team reviews every report within 24 hours. ${targetName} has also been blocked.`,
      );
    } catch (e: any) {
      setBusy(false);
      Alert.alert('Something went wrong', e?.message ?? 'Please try again.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={close} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {stage === 'menu' ? (
            <>
              <Text style={styles.title}>{targetName}</Text>
              <Text style={styles.sub}>Your safety comes first. They won't be told who reported or blocked them.</Text>

              <TouchableOpacity
                style={styles.row}
                onPress={() => setStage('report')}
                disabled={busy || !targetId}
                accessibilityRole="button"
              >
                <Text style={[styles.rowText, { color: C.blush }]}>Report {targetName}</Text>
                <Text style={styles.rowSub}>Tell us what happened. They'll be blocked too.</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.row}
                onPress={handleBlock}
                disabled={busy || !targetId}
                accessibilityRole="button"
              >
                <Text style={styles.rowText}>Block</Text>
                <Text style={styles.rowSub}>End the connection and hide each other.</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.cancel} onPress={close} disabled={busy}>
                {busy ? (
                  <ActivityIndicator color={C.gold} />
                ) : (
                  <Text style={styles.cancelText}>Cancel</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.title}>Why are you reporting?</Text>
              <View style={{ gap: 8, marginBottom: 14 }}>
                {REPORT_REASONS.map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setReason(r);
                    }}
                    style={[
                      styles.reason,
                      reason === r && { backgroundColor: C.blushDim, borderColor: C.borderBlush },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: reason === r }}
                  >
                    <Text style={[styles.reasonText, reason === r && { color: C.cream }]}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                value={details}
                onChangeText={setDetails}
                placeholder="Anything else we should know? (optional)"
                placeholderTextColor="rgba(242,232,216,0.22)"
                multiline
                maxLength={2000}
                style={styles.details}
              />

              <TouchableOpacity
                onPress={handleReport}
                disabled={!reason || busy}
                style={[
                  styles.submit,
                  reason && !busy
                    ? { backgroundColor: C.blush }
                    : { backgroundColor: C.elevated, borderWidth: 1, borderColor: C.border },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={C.obsidian} />
                ) : (
                  <Text style={[styles.submitText, { color: reason ? C.obsidian : C.ghost }]}>
                    Send report
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.cancel} onPress={() => setStage('menu')} disabled={busy}>
                <Text style={styles.cancelText}>Back</Text>
              </TouchableOpacity>
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: C.deep,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 34,
    maxHeight: '85%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.ghost,
    marginBottom: 18,
  },
  title: { fontFamily: 'CormorantGaramond', fontSize: 22, color: C.cream, marginBottom: 6 },
  sub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted, lineHeight: 17, marginBottom: 18 },
  row: {
    backgroundColor: C.elevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginBottom: 10,
  },
  rowText: { fontFamily: 'DMSans-Medium', fontSize: 14, color: C.cream, marginBottom: 3 },
  rowSub: { fontFamily: 'DMSans', fontSize: 11, color: C.muted },
  reason: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.elevated,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  reasonText: { fontFamily: 'DMSans', fontSize: 13, color: C.muted },
  details: {
    minHeight: 80,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.elevated,
    padding: 14,
    fontFamily: 'DMSans',
    fontSize: 13,
    color: C.cream,
    textAlignVertical: 'top',
    marginBottom: 16,
  },
  submit: { padding: 16, borderRadius: 18, alignItems: 'center' },
  submitText: { fontFamily: 'DMSans-SemiBold', fontSize: 12, letterSpacing: 0.9 },
  cancel: { padding: 14, alignItems: 'center', marginTop: 6 },
  cancelText: { fontFamily: 'DMSans', fontSize: 12, color: C.muted },
});
