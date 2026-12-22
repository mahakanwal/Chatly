import { wallpapers } from '../utils/chatTheme';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useAuth } from '../context/AuthContext';

/** Shrinks Cloudinary wallpapers so chats open fast on mobile data. */
export function optimizeWallpaperUrl(url, width = 1080) {
  if (typeof url !== 'string' || !url.includes('/res.cloudinary.com/') || !url.includes('/upload/')) return url;
  return url.replace('/upload/', `/upload/w_${width},c_limit,q_auto,f_auto/`);
}

/** Renders the user's chosen chat wallpaper behind the whole chat screen (nothing = default dark). */
export default function ChatBackground({ wallpaper, opacity }) {
  const { user } = useAuth();
  const value = wallpaper !== undefined ? wallpaper : user?.wallpaper || '';
  if (!value) return null;

  const layer = [StyleSheet.absoluteFill, { opacity: (opacity ?? user?.wallpaperOpacity ?? 100) / 100 }];
  if (value.startsWith('preset:')) {
    const source = wallpapers[value.slice(7)];
    return source ? <View pointerEvents="none" style={layer}><Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" /></View> : null;
  }
  if (value.startsWith('color:')) {
    return <View pointerEvents="none" style={[layer, { backgroundColor: value.slice(6) }]} />;
  }
  return (
    <View pointerEvents="none" style={layer}>
      <Image source={{ uri: optimizeWallpaperUrl(value) }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
      {/* Slight dark tint so message text stays readable on bright photos */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.35)' }]} />
    </View>
  );
}
