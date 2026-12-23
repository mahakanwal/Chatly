import React from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';

const names = {
  select:'checkbox-multiple-marked-outline', close:'close', forward:'share-outline',
  'information-circle-outline':'information-outline', 'arrow-undo':'reply-outline',
  star:'star-outline', 'star-outline':'star-outline', 'star-off':'star-off-outline',
  pin:'pin-outline', 'pin-outline':'pin-outline', 'pin-off':'pin-off-outline',
  copy:'content-copy', 'download-outline':'download-outline', flag:'flag-outline',
  trash:'trash-can-outline', 'trash-bin':'delete-sweep-outline',
  'archive-outline':'archive-outline', 'arrow-undo-outline':'archive-arrow-up-outline',
  'checkmark-done-outline':'check-all', 'notifications-outline':'bell-outline',
  'notifications-off-outline':'bell-off-outline', 'musical-notes-outline':'music-note-outline',
  'refresh-outline':'refresh', camera:'camera-outline', images:'image-multiple-outline',
  videocam:'video-outline', 'document-text':'file-document-outline', expand:'arrow-expand-all',
  'person-remove':'account-minus-outline', 'shield-checkmark':'shield-check-outline',
  'shield-outline':'shield-outline', chatbubble:'chat-outline', create:'pencil-outline',
};

export default function ActionIcon({ icon, destructive, colors }) {
  return <MaterialCommunityIcons name={names[icon] || 'dots-horizontal'}
    size={23} color={destructive ? colors.danger : colors.textSecondary} style={{marginRight:16}} />;
}
