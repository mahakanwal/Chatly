import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { createThemeStyles } from '../context/ThemeContext';

export default function TabBar({ state, navigation }) {
  const { colors, styles } = useStyles();
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index].name;

  const openCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera access needed', 'Allow camera access in Settings to take photos.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 120 });
    if (!result.canceled && result.assets?.length) {
      navigation.navigate('SendTo', { asset: result.assets[0] });
    }
  };

  const items = [
    { key: 'Chats', icon: 'chat-outline', label: 'Chats', onPress: () => navigation.navigate('Chats') },
    { key: 'Moments', icon: 'circle-double', label: 'Moments', onPress: () => navigation.navigate('Moments') },
    { key: 'Calls', icon: 'phone-outline', label: 'Calls', onPress: () => navigation.navigate('Calls') },
    { key: 'Camera', icon: 'camera-outline', label: 'Camera', onPress: openCamera },
    { key: 'AI', icon: 'creation', label: 'AI Assistant', onPress: () => navigation.navigate('Chat', { ai: true }) },
    { key: 'Settings', icon: 'cog-outline', label: 'Settings', onPress: () => navigation.navigate('Settings') },
  ];

  return (
    <View style={[styles.outer, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <View style={styles.bar}>
        {items.map((item) => {
          const active = current === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.btn,
                pressed && !active && { backgroundColor: colors.raised },
              ]}
            >
              <View style={[styles.indicator, active && styles.active]}>
                <MaterialCommunityIcons
                  name={active && item.icon.endsWith('-outline') ? item.icon.replace('-outline', '') : item.icon}
                  size={22}
                  color={active ? colors.accent : colors.textSecondary}
                />
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82}
                style={[styles.label, active && { color:colors.accent }]}>
                {item.key === 'AI' ? 'AI' : item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  outer: { backgroundColor:colors.surface, borderTopWidth:StyleSheet.hairlineWidth, borderColor:colors.borderStrong, paddingTop:5 },
  bar: { flexDirection:'row', paddingHorizontal:4, alignSelf:'center', width:'100%', maxWidth:580 },
  btn: { flex:1, minWidth:0, minHeight:56, alignItems:'center', justifyContent:'center', borderRadius:14, gap:3 },
  indicator: { width:'86%', maxWidth:54, height:30, borderRadius:16, alignItems:'center', justifyContent:'center' },
  active: { backgroundColor:colors.accentSoft },
  label: { fontSize:11, fontWeight:'600', color:colors.textSecondary, maxWidth:'100%' },
}));
