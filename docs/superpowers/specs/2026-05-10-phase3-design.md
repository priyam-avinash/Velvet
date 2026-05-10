# Velvet Phase 3 — Design Spec
_Date: 2026-05-10_

## Scope

Three parallel workstreams:
- **3A** Chat screen fixes (FlashList, vanish timer, media placeholder, markViewed)
- **3B** Photo upload to Supabase Storage
- **3C** Voice intro recording, upload, and animated playback

## Constraints & decisions

- `expo-file-system` is NOT installed. Photo uploads use `base64: true` from ImagePicker decoded inline to `Uint8Array`. Voice uploads use a FormData + fetch approach (RN supports `file://` URIs in FormData).
- Storage bucket: `profile-media` (already created, RLS applied).
- Vanish timer applies **only** to media messages (`type: 'image' | 'video' | 'voice'`). Text messages are never timed.
- Realtime subscription and send button are already correctly implemented in `useChat.ts` and `ChatScreen.tsx` — no changes needed there.
- All DB calls go through `src/api/*.ts`. No inline supabase calls in screens.

---

## 3A — Chat screen fixes

### Files changed
- `src/screens/chat/ChatScreen.tsx`
- `src/components/molecules/MessageBubble.tsx` (vanish countdown + media placeholder)

### FlashList swap
Replace the `ScrollView` wrapping the message list with `FlashList<Message>` from `@shopify/flash-list`.

- `estimatedItemSize={72}` (reasonable for a text bubble)
- `ref` typed as `FlashList<Message>` — use `flashListRef.current?.scrollToEnd({ animated: true })`
- `keyExtractor` on `String(item.id)`
- `renderItem` renders `MessageBubble`
- Remove `contentContainerStyle` wrapper `View` — pass `contentContainerStyle` prop directly to FlashList

### markViewed on mount (media-only)
After `dbMessages` are loaded in `ChatScreen`, fire once (guarded by a ref so it only runs on first non-empty load):

```
for each message in dbMessages:
  if message.type !== 'text'
  AND message.sender_id !== myUserId   (received, not sent)
  AND message.viewed_at === null:
    markMessageViewed(message.id)
```

This is a best-effort batch — individual failures are swallowed silently.

### Media placeholder in MessageBubble
When `msg.type === 'image' || msg.type === 'video'`:
- Render a locked card: `◈ Media · Vanishes in {label}` where `label` is derived from `vanish_after_seconds` (e.g. 24h, 48h).
- If `viewed_at` is set and `vanish_after_seconds` is set, show a countdown (see below).
- No blob download, no `fetch()`.

### Vanish countdown in MessageBubble
Applies only when: `type !== 'text'` AND `viewed_at !== null` AND `vanish_after_seconds !== null`.

Logic:
1. On mount, compute `expiresAt = new Date(viewed_at).getTime() + vanish_after_seconds * 1000`.
2. Start a `setInterval` at 1000ms that recomputes remaining seconds = `Math.max(0, expiresAt - Date.now())`.
3. Display remaining time formatted as `Xh Ym` or `Xs` when under 60s.
4. Clear interval on unmount.
5. When remaining reaches 0, show "Vanishing…" label (the realtime UPDATE on `vanished_at` will remove the message from the store shortly after).

---

## 3B — Photo upload (Supabase Storage)

### New file: `src/api/storage.ts`

**`uploadProfilePhoto(base64: string, userId: string, mimeType: string): Promise<string>`**
- Decodes base64 to `Uint8Array` inline (no extra package: `atob` polyfill via `base64-js` is available via the RN runtime; alternatively implement a simple decode loop).
- Uploads to `profile-media/${userId}/photos/${Date.now()}.jpg` using `supabase.storage.from('profile-media').upload(path, uint8array, { contentType: mimeType, upsert: false })`.
- On success, inserts a row in `profile_photos`: `{ profile_id: userId, storage_path: path, display_order: 0 }`.
- Returns the storage path.

**`getSignedUrl(storagePath: string, expiresIn = 3600): Promise<string>`**
- Calls `supabase.storage.from('profile-media').createSignedUrl(storagePath, expiresIn)`.
- Returns the signed URL string. Used for both photos and voice intros.

### ProfileScreen changes
- In `pickPhoto` and `takePhoto`, add `base64: true` to the ImagePicker options.
- After the picker returns a non-cancelled result, call `uploadProfilePhoto(asset.base64, userId, 'image/jpeg')`.
- On success, call `getSignedUrl(path)` and pass the signed URL to `setPhotoUri()` (existing store call) so the avatar displays it.
- The `uploading` state and `ActivityIndicator` are already in place — no UI changes needed beyond wiring the API call.
- Fetch `myUserId` the same way `ChatScreen` does (`getCurrentUser()`), stored in local state at mount.

---

## 3C — Voice intro

### New component: `src/components/molecules/VoiceWaveform.tsx`

Props: `{ isPlaying: boolean; onComplete: () => void }`

- Array of 28 `Animated.Value` instances initialised to height 4.
- While `isPlaying`, a `setInterval` at 80ms:
  - Advances a `playheadIndex` ref.
  - For the 5 bars around the playhead, calls `Animated.spring(bar, { toValue: randomHeight(6, 28), ... })`.
  - Adjacent bars decay toward 4 using spring with low tension.
- On `isPlaying` becoming false, reset all bars to 4 via `Animated.parallel`.
- Renders as a `flexDirection: 'row'` of `Animated.View` strips with `width: 2.5`, `borderRadius: 2`, `backgroundColor: C.gold`, spaced by `gap: 3`.

### Recording logic (in ProfileScreen)

State:
- `isRecording: boolean`
- `recordingSeconds: number`
- `recordingUri: string | null` — path returned by `Audio.Recording.getURI()`
- `isPlaying: boolean`
- `uploadingVoice: boolean`

**Start recording:**
1. `await Audio.requestPermissionsAsync()` — alert if denied.
2. `await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })`.
3. `const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY)`.
4. Store `recording` in a ref. Start a `setInterval` incrementing `recordingSeconds`. At 60s, auto-stop.

**Stop recording:**
1. `await recording.stopAndUnloadAsync()`.
2. `setRecordingUri(recording.getURI())`.
3. Reset audio mode (`allowsRecordingIOS: false`).

**Playback:**
1. `const { sound } = await Audio.Sound.createAsync({ uri: recordingUri })`.
2. `await sound.playAsync()`. Set `isPlaying: true`.
3. `sound.setOnPlaybackStatusUpdate` — on `didJustFinish`, set `isPlaying: false`, unload sound.

**Upload:**
- Calls `uploadVoiceIntro(recordingUri, userId)` in `src/api/storage.ts`.
- On success, calls `updateProfile({ voice_intro_url: signedUrl })` from `src/api/profiles.ts`.
- Sets `uploadingVoice: false`.

### New function in `src/api/storage.ts`

**`uploadVoiceIntro(localUri: string, userId: string): Promise<string>`**
- Constructs a `FormData`:
  ```
  const form = new FormData();
  form.append('file', { uri: localUri, name: 'intro.m4a', type: 'audio/m4a' } as any);
  ```
- POSTs to `${SUPABASE_URL}/storage/v1/object/profile-media/${userId}/voice/intro.m4a` with `Authorization: Bearer <access_token>` and `x-upsert: true` header.
- Returns the storage path `${userId}/voice/intro.m4a`.
- Caller then calls `getSignedUrl` to get a signed URL and stores it in `profiles.voice_intro_url`.

### Voice Intro card in ProfileScreen

Inserted below the "Profile Photo" card (only when `!veilStatus`).

**No recording yet:**
```
[♪]  Record a voice intro
     Max 60 seconds · Heard before reveal
```
Tap ♪ button → start recording.

**Recording in progress:**
```
[■ 14s]  Recording…  (tap to stop)
```
Pulsing red border on button.

**Recording done, not uploaded:**
```
[▶]  [WaveformBar]  [Re-record]  [Upload ↑]
```
Tap ▶ to preview. Tap Upload to save.

**Uploaded:**
```
[▶]  [WaveformBar]  [Re-record]
     ✓ Saved to your profile
```

---

## Data flow summary

```
ProfileScreen
  ├── pickPhoto/takePhoto (expo-image-picker, base64:true)
  │     └── storage.uploadProfilePhoto → supabase.storage.upload
  │           └── profile_photos INSERT
  │                 └── getSignedUrl → setPhotoUri (store)
  │
  └── voice recording (expo-av)
        └── storage.uploadVoiceIntro → fetch POST to Supabase Storage REST
              └── profiles.updateProfile({ voice_intro_url })

ChatScreen
  └── useChat (existing) → FlashList
        └── on mount: markViewed for unviewed received media messages
  └── MessageBubble
        ├── type=image|video → placeholder card
        └── viewed_at set + vanish_after_seconds set → countdown timer
```

## Out of scope (Phase 3)

- Sending voice messages in chat (chat media send remains placeholder)
- Multiple profile photos / photo ordering
- Moderation queue for uploaded photos
- In-chat image/video viewer (blocked on expo-file-system or expo-image)
