import React from 'react';
import { Alert, Linking, Text } from 'react-native';
import { linkParts, webAddress } from '../utils/links';

export default function LinkedText({ text, style, linkColor, onLongPress }) {
  return (
    <Text style={style} selectable={false}>
      {linkParts(text).map((part, i) => i % 2 ? (
        <Text key={i} accessibilityRole="link"
          style={{ color: linkColor, textDecorationLine: 'underline', fontWeight: '500' }}
          onLongPress={onLongPress}
          onPress={event => {
            event.stopPropagation();
            Linking.openURL(webAddress(part)).catch(() =>
              Alert.alert('Cannot open link', 'Check that a browser is available on this device.'));
          }}>
          {part}
        </Text>
      ) : part)}
    </Text>
  );
}
