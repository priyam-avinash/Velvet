import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { C } from '../../constants/colors';
import { setPrompts } from '../../api/profiles';
import { captureException } from '../../lib/sentry';

export const PROMPT_QUESTIONS = [
  'I unwind by…',
  'What I value most…',
  'The kind of presence I seek…',
  'My idea of a perfect evening…',
  'Selective about…',
  'A green flag I look for…',
  'What I’m building…',
  'You’ll know we click if…',
] as const;

export interface EditablePrompt {
  question: string;
  answer: string;
}

interface Props {
  visible: boolean;
  initial: EditablePrompt[];
  onClose: () => void;
  onSaved: (prompts: EditablePrompt[]) => void;
}

const MAX_PROMPTS = 3;
const MAX_ANSWER = 160;

export const PromptEditor: React.FC<Props> = ({ visible, initial, onClose, onSaved }) => {
  const [items, setItems] = useState<EditablePrompt[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) setItems(initial.length ? initial.slice(0, MAX_PROMPTS) : []);
  }, [visible, initial]);

  const used = new Set(items.map((i) => i.question));

  const save = async () => {
    const clean = items
      .map((i) => ({ question: i.question, answer: i.answer.trim() }))
      .filter((i) => i.answer.length > 0);
    setSaving(true);
    try {
      await setPrompts(clean);
      onSaved(clean);
      onClose();
    } catch (e: any) {
      captureException(e, { fn: 'PromptEditor.save' });
      Alert.alert('Could not save', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onClose} disabled={saving}>
              <Text style={styles.cancel}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Your Prompts</Text>
            <TouchableOpacity onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color={C.gold} /> : <Text style={styles.save}>Save</Text>}
            </TouchableOpacity>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
            {items.map((item, idx) => (
              <View key={item.question} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.q}>{item.question}</Text>
                  <TouchableOpacity
                    onPress={() => setItems((all) => all.filter((_, i) => i !== idx))}
                    accessibilityLabel="Remove prompt"
                  >
                    <Text style={styles.remove}>✕</Text>
                  </TouchableOpacity>
                </View>
                <TextInput
                  value={item.answer}
                  onChangeText={(t) =>
                    setItems((all) => all.map((p, i) => (i === idx ? { ...p, answer: t } : p)))
                  }
                  placeholder="Your answer"
                  placeholderTextColor="rgba(242,232,216,0.22)"
                  maxLength={MAX_ANSWER}
                  multiline
                  style={styles.input}
                />
                <Text style={styles.count}>
                  {item.answer.length}/{MAX_ANSWER}
                </Text>
              </View>
            ))}

            {items.length < MAX_PROMPTS && (
              <>
                <Text style={styles.addLabel}>Add a prompt</Text>
                <View style={styles.choices}>
                  {PROMPT_QUESTIONS.filter((q) => !used.has(q)).map((q) => (
                    <TouchableOpacity
                      key={q}
                      onPress={() => setItems((all) => [...all, { question: q, answer: '' }])}
                      style={styles.choice}
                    >
                      <Text style={styles.choiceText}>{q}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </ScrollView>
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
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  title: { fontFamily: 'CormorantGaramond', fontSize: 20, color: C.cream },
  cancel: { fontFamily: 'DMSans', fontSize: 12, color: C.muted },
  save: { fontFamily: 'DMSans-SemiBold', fontSize: 12, color: C.goldLight },
  card: {
    backgroundColor: C.elevated,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  q: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.8, textTransform: 'uppercase' },
  remove: { color: C.ghost, fontSize: 12 },
  input: {
    fontFamily: 'CormorantGaramond',
    fontSize: 16,
    color: C.cream,
    minHeight: 44,
    textAlignVertical: 'top',
  },
  count: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, alignSelf: 'flex-end' },
  addLabel: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.ghost,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 8,
    marginBottom: 10,
  },
  choices: { gap: 8 },
  choice: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  choiceText: { fontFamily: 'DMSans', fontSize: 13, color: C.muted },
});
