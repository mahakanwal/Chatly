import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { viewerParams } from '../utils/chatGallery';

const columns = 3;

export default function SharedMedia({ media, conversationId, navigation }) {
  const { colors, styles } = useStyles();
  const [expanded, setExpanded] = useState(false);
  const count = media.length;
  const rows = expanded ? Math.ceil(count / columns) : Math.min(count, 1);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="images-outline" size={19} color={colors.textSecondary} />
        <Text style={styles.title}>Media</Text>
        <Text style={styles.count}>{count}</Text>
        {count > columns && (
          <Pressable onPress={() => setExpanded(value => !value)} accessibilityRole="button"
            accessibilityState={{ expanded }} hitSlop={6} style={styles.toggle}>
            <Text style={styles.link}>{expanded ? 'Show less' : 'See all'}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} color={colors.accent} size={16} />
          </Pressable>
        )}
      </View>
      {!count && <Text style={styles.empty}>No shared photos or videos yet.</Text>}
      {Array.from({ length: rows }, (_, row) => (
        <View key={row} style={styles.row}>
          {Array.from({ length: columns }, (_, column) => {
            const index = row * columns + column;
            const item = media[index];
            if (!item) return <View key={column} style={styles.cell} />;
            const video = item.type === 'video';
            const uri = video ? item.media?.thumbnail : item.media?.url;
            return (
              <Pressable key={item._id} accessibilityRole="button"
                accessibilityLabel={(video ? 'Video ' : 'Photo ') + (index + 1) + ' of ' + count}
                onPress={() => navigation.navigate('MediaViewer', viewerParams(item, media, conversationId))}
                style={({ pressed }) => [styles.cell, styles.tile, pressed && { opacity: 0.7 }]}>
                {!!uri && <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />}
                {video && <View style={styles.play}><Ionicons name="play" size={14} color="#fff" /></View>}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  card: { marginHorizontal:16, marginBottom:14, backgroundColor:colors.surface, padding:14,
    borderRadius:18, borderWidth:1, borderColor:colors.border, gap:8 },
  header: { flexDirection:'row', alignItems:'center', gap:8, minHeight:32, marginBottom:2 },
  title: { color:colors.text, fontSize:16, fontWeight:'600' },
  count: { color:colors.textSecondary, backgroundColor:colors.input, borderRadius:9,
    paddingHorizontal:7, paddingVertical:2, fontSize:12, overflow:'hidden' },
  toggle: { marginLeft:'auto', flexDirection:'row', alignItems:'center', gap:4, minHeight:34 },
  link: { color:colors.accent, fontSize:14, fontWeight:'600' },
  empty: { color:colors.textMuted, fontSize:14 },
  row: { flexDirection:'row', alignItems:'flex-start', justifyContent:'center', gap:8 },
  cell: { flex:1, minWidth:0, maxWidth:144, aspectRatio:1 },
  tile: { borderRadius:12, overflow:'hidden', backgroundColor:colors.input },
  play: { position:'absolute', right:6, bottom:6, padding:5, borderRadius:14, backgroundColor:'rgba(0,0,0,0.65)' },
}));
