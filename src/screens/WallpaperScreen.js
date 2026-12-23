import { Image } from 'expo-image';
import MessageBubble from '../components/MessageBubble';
import { bubbleColor, wallpapers } from '../utils/chatTheme';
import { systemType } from '../systemType';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { defaultTheme, themeOf } from '../utils/themePersistence';
import { useAuth } from '../context/AuthContext';
import ScreenHeader from '../components/ScreenHeader';
import ChatBackground from '../components/ChatBackground';
import { pickFromLibrary } from '../utils/pickers';

const PRESETS = [
  '#0B1014', '#101A2E', '#0F2A2A', '#1E1B3A', '#2B1620', '#262016',
  '#12301F', '#3A1D1D', '#1F2937', '#312E81', '#134E4A', '#4A044E',
];


const sent = ['', '#106C61', '#2458B5', '#6643B7', '#A62A63', '#985019', '#37465A'];
const received = ['', '#103F3A', '#193557', '#372953', '#512338', '#493224', '#303A4B'];

function OpacitySlider({ value, change, color, track }) {
  const [width, setWidth] = useState(0);
  const move = e => {
    if (width > 20) change(Math.max(0, Math.min(100, Math.round((e.nativeEvent.locationX - 10) * 100 / (width - 20)))));
  };
  const offset = Math.max(0, width - 20) * value / 100;
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Wallpaper opacity"
      accessibilityValue={{ min: 0, max: 100, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => change(Math.min(100, Math.max(0, value + (e.nativeEvent.actionName === 'increment' ? 5 : -5))))}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderGrant={move} onResponderMove={move}
      onResponderTerminationRequest={() => false} style={{ height: 42, justifyContent: 'center', touchAction: 'none' }}>
      <View pointerEvents="none" style={{ height: 5, marginHorizontal: 10, borderRadius: 4, backgroundColor: track }}>
        <View style={{ width: offset, height: 5, borderRadius: 4, backgroundColor: color }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: offset, width: 20, height: 20, borderRadius: 10, backgroundColor: color, borderWidth: 2, borderColor: 'white' }} />
    </View>
  );
}

export default function WallpaperScreen({ navigation }) {
  const theme = useStyles();
  const { colors, styles } = theme;
  const { user, applyChatTheme } = useAuth();
  const [draft, setDraft] = useState(() => themeOf(user));
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const { wallpaper } = draft;
  const patch = changes => setDraft(prev => ({ ...prev, ...changes }));
  const choose = (value, file = null) => {
    setPhoto(file);
    patch({ wallpaper: value });
  };
  const pickPhoto = async () => {
    try {
      const file = await pickFromLibrary({ allowVideo: false });
      if (file) choose(file.uri, file);
    } catch (err) { Alert.alert('Could not open gallery', err.message); }
  };
  const save = async () => {
    setBusy(true);
    try {
      const localOnly = await applyChatTheme(draft, photo);
      if (navigation.isFocused()) {
        navigation.goBack();
        if (localOnly) Alert.alert('Theme applied', 'Saved on this device. The server did not sync all theme settings.');
      }
    } catch (err) {
      Alert.alert('Could not save theme', err.message);
    } finally { setBusy(false); }
  };

  const check = <Ionicons name="checkmark-circle" size={22} color="#fff" style={{ backgroundColor: '#10182099', borderRadius: 12 }} />;
  const palette = (title, key, options) => (
    <>
      <Text style={styles.section}>{title}</Text>
      <View style={styles.grid}>
        {options.map(value => {
          const solid = key === 'wallpaper';
          const choice = solid ? 'color:' + value : value;
          const selected = draft[key] === choice;
          const backgroundColor = solid ? value : bubbleColor(value, key === 'sentBubble', theme);
          return (
            <Pressable key={choice} accessibilityRole="button" accessibilityState={{ selected }}
              accessibilityLabel={title + ' ' + (value || 'default')}
              onPress={() => solid ? choose(choice) : patch({ [key]: choice })}
              style={[styles.swatch, { backgroundColor }, selected && styles.selected]}>
              {selected ? check : !value ? <Ionicons name="refresh" size={16} color={key === 'sentBubble' ? 'white' : colors.text} /> : null}
            </Pressable>
          );
        })}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <ScreenHeader title="Chat Theme &amp; Wallpaper" onBack={busy ? undefined : () => navigation.goBack()} />
      <View style={styles.preview} accessibilityLabel="Live preview">
        <ChatBackground wallpaper={wallpaper} opacity={draft.wallpaperOpacity} />
        <View pointerEvents="none">
          <MessageBubble isMine={false} message={{ type: 'text', text: 'How does this look?', createdAt: Date.now() }} bubbleTint={draft.receivedBubble} />
          <MessageBubble isMine message={{ type: 'text', text: 'Love these colours!', status: 'read', createdAt: Date.now() }} bubbleTint={draft.sentBubble} />
        </View>
      </View>
      <ScrollView pointerEvents={busy ? 'none' : 'auto'} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}>
        <Text style={styles.section}>Premium wallpapers</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
          {Object.entries(wallpapers).map(([name, source]) => {
            const selected = wallpaper === 'preset:' + name;
            return (
              <Pressable key={name} onPress={() => choose('preset:' + name)} accessibilityRole="button" accessibilityState={{ selected }}
                style={[styles.card, selected && styles.selected]}>
                <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
                {selected && check}
                <Text style={styles.caption}>{name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable onPress={pickPhoto} style={styles.row}>
          <Ionicons name="images-outline" size={21} color={colors.accent} />
          <Text style={styles.rowText}>Choose from gallery</Text>
          <Ionicons name={wallpaper && !/^(color|preset):/.test(wallpaper) ? 'checkmark-circle' : 'chevron-forward'} size={20} color={colors.accent} />
        </Pressable>
        <Text style={styles.section}>Wallpaper opacity   {draft.wallpaperOpacity}%</Text>
        <OpacitySlider value={draft.wallpaperOpacity} change={wallpaperOpacity => patch({ wallpaperOpacity })} color={colors.accent} track={colors.borderStrong} />
        {palette('Sent bubbles', 'sentBubble', sent)}
        {palette('Received bubbles', 'receivedBubble', received)}
        {palette('Solid colours', 'wallpaper', PRESETS)}
      </ScrollView>
      <View style={styles.footer}>
        <Pressable disabled={busy} onPress={() => { setPhoto(null); setDraft(defaultTheme); }} style={{ paddingVertical: 12 }}>
          <Text style={{ color: colors.textSecondary }}>Reset to default</Text>
        </Pressable>
        <Pressable disabled={busy} onPress={save} style={styles.save}>
          {busy ? <ActivityIndicator color="white" /> : <Text style={{ color: 'white', ...systemType.semibold }}>Save theme</Text>}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  preview: { marginHorizontal: 16, height: '23%', minHeight: 96, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.chatBg, justifyContent: 'center' },
  section: { color: colors.textSecondary, fontSize: 14, ...systemType.semibold, marginTop: 16, marginBottom: 8 },
  card: { width: 88, height: 118, borderRadius: 14, overflow: 'hidden', alignItems: 'flex-end', padding: 5 },
  caption: { position: 'absolute', bottom: 0, width: '100%', left: 0, textAlign: 'center', textTransform: 'capitalize', color: 'white', backgroundColor: '#0005', paddingVertical: 6, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, marginTop: 14, borderRadius: 14, padding: 14 },
  rowText: { flex: 1, color: colors.text, fontSize: 15, marginLeft: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderStrong },
  selected: { borderWidth: 2, borderColor: colors.accent },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderTopWidth: 1, borderColor: colors.border },
  save: { backgroundColor: colors.accentFill, paddingVertical: 13, paddingHorizontal: 24, borderRadius: 14 },
}));
