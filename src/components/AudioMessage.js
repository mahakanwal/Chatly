import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { createThemeStyles } from '../context/ThemeContext';
import { formatDuration } from '../utils/format';

/** Voice note player: play/pause, progress bar and time. */
export default function AudioMessage({ uri, duration = 0, isMine, meta }) {
  const { colors, styles, isDark } = useStyles();
  const player = useAudioPlayer(uri ? { uri } : null);
  const status = useAudioPlayerStatus(player);
  const [barWidth, setBarWidth] = useState(1);

  const total = status.duration && status.duration > 0 ? status.duration : duration;
  const current = status.currentTime || 0;
  const progress = total > 0 ? Math.max(0, Math.min(current / total, 1)) : 0;

  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (total > 0 && current >= total - 0.2) player.seekTo(0);
      player.play();
    }
  };

  const seek = (e) => {
    if (!total) return;
    const ratio = Math.max(0, Math.min(1, (e.nativeEvent.locationX - 5) / Math.max(1, barWidth - 10)));
    player.seekTo(ratio * total);
  };

  const fg = isMine ? colors.onAccent : colors.accent;
  const muted = isMine ? colors.onAccentMuted : colors.textSecondary;
  const track = isMine ? 'rgba(255,255,255,0.4)' : isDark ? 'rgba(255,255,255,0.24)' : 'rgba(0,0,0,0.2)';
  const position = Math.max(0, barWidth - 10) * progress;

  return (
    <View style={styles.row}>
      <Pressable onPress={toggle} accessibilityRole="button"
        style={[styles.play, { backgroundColor: isMine ? 'rgba(0,0,0,0.23)' : colors.accentFill }]}
        accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={22} color={colors.onAccent}
          style={!status.playing && { marginLeft: 2 }} />
      </Pressable>
      <View style={styles.middle}>
        <Pressable onPress={seek} onLayout={e => setBarWidth(e.nativeEvent.layout.width || 1)}
          accessibilityLabel="Seek voice message" style={styles.trackHit}>
          <View pointerEvents="none" style={[styles.track, { backgroundColor: track }]}>
            <View style={[styles.fill, { width: position, backgroundColor: fg }]} />
          </View>
          <View pointerEvents="none" style={[styles.knob, { left: position, backgroundColor: fg }]} />
        </Pressable>
        <View style={styles.details}>
          <View style={styles.duration}>
            <Ionicons name="mic" size={14} color={muted} />
            <Text style={[styles.time, { color: muted }]}>
              {formatDuration(status.playing || current > 0 ? current : total)}
            </Text>
          </View>
          {meta}
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemeStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  play: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  middle: { flex: 1, minWidth: 0 },
  trackHit: { height: 28, justifyContent: 'center' },
  track: { height: 4, marginHorizontal: 5, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  knob: { position: 'absolute', width: 10, height: 10, borderRadius: 5, top: 9 },
  details: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' },
  duration: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
}));
