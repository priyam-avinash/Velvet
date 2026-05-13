import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { C } from '../../constants/colors';
import { Tag, VeiledAvatar, RealAvatar } from '../../components/atoms';
import { useProfileStore } from '../../store/useProfileStore';
import { useAuthStore } from '../../store/useAuthStore';
import { MainTabParamList } from '../../navigation/MainTabNavigator';
import { DecoyScreen } from './DecoyScreen';
import { signOut, getCurrentUser } from '../../api/auth';
import { uploadProfilePhoto, getSignedUrl, uploadVoiceIntro } from '../../api/storage';
import { Audio } from 'expo-av';
import { VoiceWaveform } from '../../components/molecules';
import { updateProfile, getMyProfile } from '../../api/profiles';
import { captureException } from '../../lib/sentry';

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
  const { veilStatus, ghostMode, photoUri, setVeilStatus, setGhostMode, setPhotoUri } = useProfileStore();
  const [showDecoy, setShowDecoy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [myUserId, setMyUserId] = useState('');
  const [codename, setCodename] = useState('');
  const [profileAge, setProfileAge] = useState<number | null>(null);
  const [profileCity, setProfileCity] = useState('');

  useEffect(() => {
    getCurrentUser().then((u) => {
      setMyUserId(u?.id ?? '');
      if (u?.id) {
        getMyProfile().then((p) => {
          setCodename(p.codename ?? '');
          setProfileAge(p.age ?? null);
          setProfileCity(p.city ?? '');
        }).catch(() => {}); // silently ignore if profile not loaded
      }
    });
  }, []);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [voiceSaved, setVoiceSaved] = useState(false);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);
  const recTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      void soundRef.current?.stopAsync().then(() => soundRef.current?.unloadAsync());
      void recordingRef.current?.stopAndUnloadAsync();
    };
  }, []);

  const pickPhoto = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow photo access in Settings to add a profile photo.', [{ text: 'OK' }]);
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });

    if (!result.canceled && result.assets[0] && result.assets[0].base64) {
      setUploading(true);
      try {
        const path = await uploadProfilePhoto(result.assets[0].base64, myUserId, 'image/jpeg');
        const signedUrl = await getSignedUrl(path);
        setPhotoUri(signedUrl);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e: any) {
        Alert.alert('Upload failed', e?.message ?? 'Could not upload photo.');
      } finally {
        setUploading(false);
      }
    }
  }, [myUserId, setPhotoUri]);

  const takePhoto = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Allow camera access in Settings to take a photo.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      base64: true,
    });

    if (!result.canceled && result.assets[0] && result.assets[0].base64) {
      setUploading(true);
      try {
        const path = await uploadProfilePhoto(result.assets[0].base64, myUserId, 'image/jpeg');
        const signedUrl = await getSignedUrl(path);
        setPhotoUri(signedUrl);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e: any) {
        Alert.alert('Upload failed', e?.message ?? 'Could not upload photo.');
      } finally {
        setUploading(false);
      }
    }
  }, [myUserId, setPhotoUri]);

  const handleEditPhoto = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Alert.alert(
      photoUri ? 'Change Photo' : 'Add Photo',
      'Choose how to add your profile photo',
      [
        { text: 'Camera', onPress: takePhoto },
        { text: 'Photo Library', onPress: pickPhoto },
        photoUri
          ? { text: 'Remove Photo', style: 'destructive', onPress: () => { setPhotoUri(null); } }
          : null,
        { text: 'Cancel', style: 'cancel' },
      ].filter(Boolean) as any[],
    );
  }, [photoUri, pickPhoto, takePhoto, setPhotoUri]);

  const stopRecording = useCallback(async () => {
    if (recTimerRef.current) {
      clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    const rec = recordingRef.current;
    if (!rec) return;
    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      const uri = rec.getURI();
      setRecordingUri(uri ?? null);
      setVoiceSaved(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e: any) {
      Alert.alert('Recording error', e?.message ?? 'Could not stop recording.');
    } finally {
      recordingRef.current = null;
      setIsRecording(false);
      setRecordingSec(0);
    }
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Allow microphone access in Settings to record a voice intro.');
        return;
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      recordingRef.current = recording;
      setIsRecording(true);
      setRecordingSec(0);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

      recTimerRef.current = setInterval(() => {
        setRecordingSec((s) => {
          if (s >= 59) {
            stopRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch (e: any) {
      Alert.alert('Recording error', e?.message ?? 'Could not start recording.');
    }
  }, [stopRecording]);

  const playVoice = useCallback(async () => {
    if (!recordingUri) return;
    if (isPlayingVoice) {
      await soundRef.current?.stopAsync();
      setIsPlayingVoice(false);
      return;
    }
    try {
      const { sound } = await Audio.Sound.createAsync({ uri: recordingUri });
      soundRef.current = sound;
      setIsPlayingVoice(true);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          setIsPlayingVoice(false);
          void sound.unloadAsync();
        }
      });
      await sound.playAsync();
    } catch (e: any) {
      Alert.alert('Playback error', e?.message ?? 'Could not play recording.');
      setIsPlayingVoice(false);
    }
  }, [recordingUri, isPlayingVoice]);

  const uploadVoice = useCallback(async () => {
    if (!recordingUri || !myUserId) return;
    setUploadingVoice(true);
    try {
      const path = await uploadVoiceIntro(recordingUri, myUserId);
      const signedUrl = await getSignedUrl(path);
      await updateProfile({ voice_intro_url: signedUrl });
      setVoiceSaved(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Alert.alert('Upload failed', e?.message ?? 'Could not save voice intro.');
    } finally {
      setUploadingVoice(false);
    }
  }, [recordingUri, myUserId]);

  if (showDecoy) return <DecoyScreen onBack={() => setShowDecoy(false)} />;

  return (
    <ScrollView style={styles.root} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.avatarRow}>
          <View style={{ position: 'relative' }}>
            {veilStatus
              ? <VeiledAvatar size={76} accent={C.veilColor} />
              : <RealAvatar size={76} accent={C.gold} imageUri={photoUri} />}

            {/* Photo edit button */}
            <TouchableOpacity
              onPress={handleEditPhoto}
              style={styles.editBtn}
              activeOpacity={0.8}
              disabled={uploading}
            >
              {uploading
                ? <ActivityIndicator size="small" color={C.obsidian} style={{ transform: [{ scale: 0.6 }] }} />
                : <Text style={{ fontSize: 11, color: C.obsidian }}>{photoUri ? '✎' : '+'}</Text>}
            </TouchableOpacity>

            {/* Photo label under avatar */}
            {!veilStatus && !photoUri && (
              <TouchableOpacity onPress={handleEditPhoto} style={styles.addPhotoLabel}>
                <Text style={styles.addPhotoText}>Add photo</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[styles.profileName, veilStatus && { fontStyle: 'italic' }]}>
              {veilStatus ? (codename || 'Veiled') : (codename || 'Your Name')}
            </Text>
            <Text style={styles.profileMeta}>{[profileAge != null ? String(profileAge) : null, profileCity || null].filter(Boolean).join(' · ')}{profileAge != null || profileCity ? ' · ' : ''}◈◈◈</Text>
            <View style={styles.badgeRow}>
              <Tag color={C.goldLight} bg={C.goldDim} border={C.borderGold}>✦ Obsidian Member</Tag>
              <Tag color={C.sage} bg={C.sageDim} border="rgba(122,196,140,0.25)">✓ Verified</Tag>
            </View>
          </View>
        </View>

        {/* Veil note */}
        {veilStatus && (
          <View style={styles.veilNote}>
            <Text style={styles.veilNoteText}>
              ◎ Photo hidden while Veil is on · Disable Veil to show your photo
            </Text>
          </View>
        )}

        {/* Toggle row */}
        <View style={styles.toggleRow}>
          {[
            { label: 'Veil', on: veilStatus, toggle: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); const next = !veilStatus; setVeilStatus(next); updateProfile({ veil_enabled: next }).catch((err) => captureException(err, { ctx: 'veil toggle' })); }, icon: '◎', color: C.veilColor, bg: C.veil, border: C.veilBorder },
            { label: 'Ghost', on: ghostMode, toggle: () => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); const next = !ghostMode; setGhostMode(next); updateProfile({ ghost_mode: next }).catch((err) => captureException(err, { ctx: 'ghost toggle' })); }, icon: '👻', color: '#B09CE8', bg: 'rgba(160,140,220,0.14)', border: 'rgba(160,140,220,0.28)' },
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

        {/* Photo + Voice intro section */}
        {!veilStatus && (
          <>
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Profile Photo</Text>
                <TouchableOpacity onPress={handleEditPhoto}>
                  <Text style={styles.editLink}>{photoUri ? 'Change' : 'Add'}</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity
                onPress={handleEditPhoto}
                style={styles.photoUploadArea}
                activeOpacity={0.8}
              >
                {photoUri ? (
                  <RealAvatar size={120} accent={C.gold} imageUri={photoUri} />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Text style={styles.photoPlaceholderIcon}>+</Text>
                    <Text style={styles.photoPlaceholderText}>Add Profile Photo</Text>
                    <Text style={styles.photoPlaceholderSub}>Square · 1:1 ratio · Shown after mutual reveal</Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Voice intro card */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>Voice Intro</Text>
                {recordingUri && !isRecording && (
                  <TouchableOpacity onPress={() => { setRecordingUri(null); setVoiceSaved(false); }}>
                    <Text style={styles.editLink}>Re-record</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.voiceCardBody}>
                {isRecording ? (
                  <TouchableOpacity onPress={stopRecording} style={styles.voiceRecordBtn} activeOpacity={0.8}>
                    <View style={[styles.voiceRecordDot, { backgroundColor: C.blush }]} />
                    <Text style={[styles.voiceRecordLabel, { color: C.blush }]}>{recordingSec}s · tap to stop</Text>
                  </TouchableOpacity>
                ) : recordingUri ? (
                  <View style={styles.voicePlayRow}>
                    <TouchableOpacity onPress={playVoice} style={styles.voicePlayBtn} activeOpacity={0.8}>
                      <Text style={{ color: C.obsidian, fontSize: 14 }}>{isPlayingVoice ? '■' : '▶'}</Text>
                    </TouchableOpacity>
                    <VoiceWaveform isPlaying={isPlayingVoice} />
                    {!voiceSaved && (
                      <TouchableOpacity
                        onPress={uploadVoice}
                        disabled={uploadingVoice}
                        style={styles.voiceUploadBtn}
                        activeOpacity={0.8}
                      >
                        {uploadingVoice
                          ? <ActivityIndicator size="small" color={C.obsidian} style={{ transform: [{ scale: 0.7 }] }} />
                          : <Text style={{ color: C.obsidian, fontSize: 12 }}>↑</Text>}
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <TouchableOpacity onPress={startRecording} style={styles.voiceStartRow} activeOpacity={0.8}>
                    <View style={styles.voiceStartBtn}>
                      <Text style={{ fontSize: 18, color: C.gold }}>♪</Text>
                    </View>
                    <View>
                      <Text style={styles.voiceStartLabel}>Record a voice intro</Text>
                      <Text style={styles.voiceStartSub}>Max 60 seconds · Heard before reveal</Text>
                    </View>
                  </TouchableOpacity>
                )}

                {voiceSaved && (
                  <Text style={styles.voiceSavedLabel}>✓ Saved to your profile</Text>
                )}
              </View>
            </View>
          </>
        )}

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

        {/* Sign out */}
        <TouchableOpacity
          onPress={() => {
            Alert.alert(
              'Sign out?',
              'You can return any time with the same email.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Sign out',
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      await signOut();
                      // onAuthStateChange in App.tsx fires SIGNED_OUT and
                      // resets the auth store, which flips RootNavigator
                      // back to the onboarding stack.
                    } catch (e: any) {
                      captureException(e, { fn: 'ProfileScreen.signOut' });
                      Alert.alert('Could not sign out', e?.message ?? '');
                    }
                  },
                },
              ],
            );
          }}
          style={styles.signOutBtn}
          activeOpacity={0.8}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>

        {__DEV__ && (
          <TouchableOpacity
            onPress={() => {
              Alert.alert(
                'Reset swipes?',
                'Clears all your swipes so seed profiles reappear in discovery.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: async () => {
                      const { supabase } = require('../../lib/supabase');
                      const { data: { user } } = await supabase.auth.getUser();
                      if (!user) return;
                      const { error } = await supabase
                        .from('swipes')
                        .delete()
                        .eq('swiper_id', user.id);
                      if (error) {
                        Alert.alert('Error', error.message);
                      } else {
                        Alert.alert('Done', 'Swipes cleared — refresh the discovery feed.');
                      }
                    },
                  },
                ],
              );
            }}
            style={[styles.signOutBtn, { borderColor: '#555', marginTop: 8 }]}
            activeOpacity={0.8}
          >
            <Text style={[styles.signOutText, { color: '#888' }]}>⚙ Reset swipes (dev)</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 32 }} />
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
  avatarRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginBottom: 16 },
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
  addPhotoLabel: {
    position: 'absolute',
    bottom: -22,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  addPhotoText: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.gold,
    letterSpacing: 0.8,
  },
  veilNote: {
    backgroundColor: C.veil,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.veilBorder,
    padding: 10,
    paddingHorizontal: 13,
    marginBottom: 14,
  },
  veilNoteText: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.veilColor,
    letterSpacing: 0.5,
    lineHeight: 16,
  },
  profileName: { fontFamily: 'CormorantGaramond', fontSize: 22, color: C.cream, marginBottom: 2 },
  profileMeta: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase', marginBottom: 10 },
  badgeRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: {
    flex: 1, padding: 10, borderRadius: 16, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
  },
  toggleLabel: { fontFamily: 'DMSans', fontSize: 10, letterSpacing: 0.9, textTransform: 'uppercase' },
  content: { padding: 18, paddingBottom: 100, gap: 14 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1, padding: 14, paddingVertical: 14,
    borderRadius: 18, backgroundColor: C.elevated,
    borderWidth: 1, borderColor: C.border, alignItems: 'center',
  },
  statNum: { fontFamily: 'CormorantGaramond-Light', fontSize: 24, color: C.cream, marginBottom: 2 },
  statLabel: { fontFamily: 'DMSans', fontSize: 9, color: C.ghost, letterSpacing: 0.9, textTransform: 'uppercase' },
  card: { backgroundColor: C.elevated, borderRadius: 22, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, paddingHorizontal: 16 },
  cardTitle: { fontFamily: 'DMSans', fontSize: 10, color: C.ghost, letterSpacing: 1.2, textTransform: 'uppercase' },
  editLink: { fontFamily: 'DMSans', fontSize: 9, color: C.gold },
  photoUploadArea: {
    alignItems: 'center',
    paddingBottom: 20,
    paddingTop: 4,
  },
  photoPlaceholder: {
    width: 120, height: 120,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1.5,
    borderColor: C.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photoPlaceholderIcon: {
    fontSize: 28,
    color: C.ghost,
    lineHeight: 32,
  },
  photoPlaceholderText: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.muted,
    letterSpacing: 0.8,
  },
  photoPlaceholderSub: {
    fontFamily: 'DMSans',
    fontSize: 9,
    color: C.ghost,
    textAlign: 'center',
    paddingHorizontal: 12,
    lineHeight: 14,
  },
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
    padding: 16, borderRadius: 18,
    backgroundColor: C.blushDim, borderWidth: 1,
    borderColor: 'rgba(196,132,122,0.22)',
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  decoyText: { fontFamily: 'DMSans-Medium', fontSize: 11, color: C.blush, letterSpacing: 0.9, textTransform: 'uppercase' },
  signOutBtn: {
    marginTop: 16,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    backgroundColor: 'transparent',
  },
  signOutText: {
    fontFamily: 'DMSans',
    fontSize: 11,
    color: C.muted,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  voiceCardBody: {
    padding: 16,
    gap: 12,
  },
  voiceRecordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: C.blushDim,
    borderWidth: 1,
    borderColor: 'rgba(196,132,122,0.28)',
  },
  voiceRecordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  voiceRecordLabel: {
    fontFamily: 'DMSans',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  voicePlayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  voicePlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceUploadBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceStartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  voiceStartBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: C.goldDim,
    borderWidth: 1,
    borderColor: C.borderGold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceStartLabel: {
    fontFamily: 'DMSans',
    fontSize: 13,
    color: C.cream,
  },
  voiceStartSub: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.ghost,
    marginTop: 2,
  },
  voiceSavedLabel: {
    fontFamily: 'DMSans',
    fontSize: 10,
    color: C.sage,
    letterSpacing: 0.8,
    textAlign: 'center',
  },
});
