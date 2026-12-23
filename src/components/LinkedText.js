import React from 'react';
import { Alert, Linking, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { API_URL } from '../config';
import { chatlyInvite, linkParts, webAddress } from '../utils/links';

export default function LinkedText({ text, style, linkColor, onLongPress }) {
  const navigation = useNavigation();
  return (
    <Text style={style} selectable={false}>
      {linkParts(text).map((part, i) => i % 2 ? (
        <Text key={i} accessibilityRole="link"
          style={{ color: linkColor, textDecorationLine: 'underline', fontWeight: '500' }}
          onLongPress={onLongPress}
          onPress={event => {
            event.stopPropagation();
            const url = webAddress(part);
            const code = chatlyInvite(url, API_URL);
            if (code) {
              navigation.navigate('Invite', { code });
              return;
            }
            Linking.openURL(url).catch(() =>
              Alert.alert('Cannot open link', 'Check that a browser is available on this device.'));
          }}>
          {part}
        </Text>
      ) : part)}
    </Text>
  );
}
