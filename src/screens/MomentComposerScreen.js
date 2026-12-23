import { systemType } from '../systemType';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PhotoEditor from '../components/PhotoEditor';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { api, uploadFile } from '../api/client';
import RoundButton from '../components/RoundButton';

// Muted, professional backgrounds for text moments
export const MOMENT_COLORS = ['#E8473F', '#1F2937', '#0F766E', '#1E3A8A', '#4C1D95', '#7C2D12', '#065F46', '#374151'];

function VideoPreview({ uri }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}

/** Create a Moment: text on a colour, or a photo/video with an optional caption. */
export default function MomentComposerScreen({ route, navigation }) {
  const { mode, file } = route.params || {};
  const isText = mode === 'text' || !file;
  const [text, setText] = useState('');
  const [colorIdx, setColorIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const bgColor = MOMENT_COLORS[colorIdx];

  const share = async (caption = text, attachment = file) => {
    if (busy) return;
    if (isText && !text.trim()) return;
    // PhotoEditor owns the submission lock across the entire photo selection.
    const photo = !isText && attachment.kind === 'image';
    if (!photo) setBusy(true);
    try {
      if (isText) {
        await api('/moments', { method: 'POST', body: { type: 'text', text: text.trim(), bgColor } });
      } else {
        const { media } = await uploadFile('/media/upload', attachment, { duration: attachment.duration });
        await api('/moments', {
          method: 'POST',
          body: {
            type: attachment.kind,
            text: caption.trim(),
            media: {
              ...media,
              width: media.width || attachment.width,
              height: media.height || attachment.height,
              duration: media.duration || attachment.duration,
            },
          },
        });
      }
      if (!photo) navigation.goBack();
      return true;
    } catch (err) {
      if (!photo || !Array.isArray(file)) Alert.alert('Could not share moment', err.message);
      if (!photo) setBusy(false);
      return false;
    }
  };

  if (!isText && (Array.isArray(file) || file.kind === 'image')) {
    return <PhotoEditor moment file={file} onClose={() => navigation.goBack()} onSend={share} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: isText ? bgColor : '#000' }]}>
      {!isText && <VideoPreview uri={file.uri} />}

      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.top}>
          <RoundButton icon="close" size={42} onPress={() => navigation.goBack()} accessibilityLabel="Cancel" />
          <Text style={styles.title}>New moment</Text>
          {isText ? (
            <RoundButton
              icon="color-palette"
              size={42}
              onPress={() => setColorIdx((i) => (i + 1) % MOMENT_COLORS.length)}
              accessibilityLabel="Change background colour"
            />
          ) : <View style={{ width: 42 }} />}
        </View>

        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {isText ? (
            <View style={styles.textWrap}>
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder="Type a moment"
                placeholderTextColor="rgba(255,255,255,0.6)"
                style={[styles.bigInput, text.length > 100 && { fontSize: 18, lineHeight: 24 }]}
                multiline
                autoFocus
                maxLength={700}
                textAlign="center"
                accessibilityLabel="Moment text"
              />
            </View>
          ) : (
            <View style={{ flex: 1 }} />
          )}

          {isText && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            style={{ flexGrow: 0, maxHeight: 54 }} contentContainerStyle={styles.palette}>
            {MOMENT_COLORS.map((color, i) => (
              <Pressable key={color} onPress={() => setColorIdx(i)} accessibilityRole="button"
                accessibilityLabel={'Background ' + (i + 1)} accessibilityState={{ selected: colorIdx === i }}
                style={[styles.swatch, { backgroundColor: color, borderColor: i === colorIdx ? 'white' : '#FFFFFF55' }]}>
                {i === colorIdx && <Ionicons name="checkmark" size={18} color="white" />}
              </Pressable>
            ))}
          </ScrollView>}
          <View style={styles.bottom}>
            {!isText ? (
              <View style={styles.captionPill}>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder="Add a caption"
                  placeholderTextColor={colors.textMuted}
                  style={styles.caption}
                  maxLength={700}
                  multiline
                  accessibilityLabel="Caption"
                />
              </View>
            ) : (
              <Text style={styles.hint}>Visible to people you chat with for 24 hours</Text>
            )}
            <Pressable
              onPress={() => share()}
              disabled={busy || (isText && !text.trim())}
              style={[styles.send, isText && { backgroundColor: '#FFFFFF' }, (busy || (isText && !text.trim())) && { opacity: 0.5 }]}
              accessibilityRole="button"
              accessibilityLabel="Share moment"
            >
              {busy ? (
                <ActivityIndicator color={isText ? bgColor : '#FFFFFF'} />
              ) : (
                <Ionicons name="send" size={22} color={isText ? bgColor : '#FFFFFF'} />
              )}
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { flex: 1, textAlign: 'center', fontSize: 17, color: 'white', ...systemType.bold },
  palette: { alignItems: 'center', justifyContent: 'center', flexGrow: 1, paddingHorizontal: 14, gap: 8 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 6 },
  textWrap: { flex: 1, justifyContent: 'center', paddingHorizontal: 28 },
  bigInput: { color: '#FFFFFF', fontSize: 30, ...systemType.semibold, lineHeight: 40, maxHeight: '80%' },
  bottom: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 14, paddingBottom: 14, paddingTop: 8 },
  captionPill: {
    flex: 1,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(23,28,33,0.92)',
    paddingHorizontal: 18,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  caption: { color: colors.text, fontSize: 15, maxHeight: 110, paddingVertical: 12 },
  hint: { flex: 1, color: 'rgba(255,255,255,0.75)', fontSize: 13, marginBottom: 16 },
  send: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accentFill,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
});
