import React, { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { initialZoom, touchFrame, zoomFrom } from '../utils/photoZoom';

export default function ZoomPhoto({ uri }) {
  const frame = useRef(null);
  const image = useRef(null);
  const gesture = useRef(null);
  const lastTap = useRef(null);
  const pose = useRef(initialZoom);
  const [zoom, setZoom] = useState(initialZoom);

  function update(next) {
    pose.current = next;
    setZoom(next);
  }

  function track(event) {
    const touches = event.nativeEvent.touches;
    if (!touches.length || !frame.current || !image.current) return;
    const point = touchFrame(touches, frame.current);
    const g = gesture.current;
    if (!g || g.point.count !== point.count) {
      gesture.current = { point, base: pose.current, tap: !g && point.count === 1, time: Date.now() };
      if (point.count > 1) lastTap.current = null;
      return;
    }
    if (Math.hypot(point.x-g.point.x, point.y-g.point.y) > 8) g.tap = false;
    update(zoomFrom(g.point, point, g.base, frame.current, image.current));
  }

  function release() {
    const g = gesture.current;
    gesture.current = null;
    if (!g?.tap || Date.now()-g.time > 300) return;
    const last = lastTap.current;
    if (last && g.time-last.time < 350 && Math.hypot(last.point.x-g.point.x,last.point.y-g.point.y) < 40) {
      update(zoomFrom(g.point, g.point, g.base, frame.current, image.current, g.base.scale > 1 ? 1 : 2.5));
      lastTap.current = null;
    } else lastTap.current = g;
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={e => {
      frame.current = e.nativeEvent.layout;
      gesture.current = null;
      update(initialZoom);
    }} onStartShouldSetResponder={() => true} onResponderGrant={track}
      onResponderStart={track} onResponderMove={track} onResponderEnd={track}
      onResponderRelease={release} onResponderTerminate={() => { gesture.current = null; }}>
      <Image pointerEvents="none" source={{ uri }} contentFit="contain" cachePolicy="memory-disk"
        onLoad={({ source }) => { if (source.width && source.height) image.current = source; }}
        style={[StyleSheet.absoluteFill, { transform: [
          { translateX: zoom.x }, { translateY: zoom.y }, { scale: zoom.scale },
        ] }]} />
    </View>
  );
}
