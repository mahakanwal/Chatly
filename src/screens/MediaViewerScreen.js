import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import ZoomPhoto from '../components/ZoomPhoto';
import { savePhoto } from '../utils/savePhoto';
import { useVideoPlayer, VideoView } from 'expo-video';
import RoundButton from '../components/RoundButton';

function VideoPlayer({ url }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls allowsFullscreen />;
}

export default function MediaViewerScreen({ route, navigation }) {
  const { type, url, viewOnce } = route.params;
  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {type === 'video' ? (
        <VideoPlayer url={url} />
      ) : (
        <ZoomPhoto key={url} uri={url} />
      )}
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.top} pointerEvents="box-none">
        <RoundButton icon="close" onPress={() => navigation.goBack()} size={42} accessibilityLabel="Close" />
        {type === 'image' && url && !viewOnce && (
          <RoundButton icon="download-outline" onPress={() => savePhoto(url)} size={42} accessibilityLabel="Save photo" />
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: {
    position: 'absolute',
    top: 16,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
});
