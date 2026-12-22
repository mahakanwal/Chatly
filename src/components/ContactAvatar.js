import React from 'react';
import { Pressable } from 'react-native';
import Avatar from './Avatar';
import MomentRing from './MomentRing';
import { useMoments, useOpenMoment } from '../context/MomentsContext';

export default function ContactAvatar({ peer, size, isGroup, blocked, onPhoto, onFallback, onLongPress }) {
  const { byUser } = useMoments();
  const openMoment = useOpenMoment();
  const group = !isGroup && !blocked && !peer?.isBot && !peer?.isDeleted && byUser.get(peer?._id);
  if (!group) {
    const avatar = <Avatar uri={peer?.avatar} name={peer?.name} isBot={peer?.isBot} isGroup={isGroup} size={size} />;
    if (!onPhoto && !onFallback) return avatar;
    return <Pressable onPress={onPhoto || onFallback} onLongPress={onLongPress}
      accessibilityLabel={onPhoto ? 'View profile photo' : peer?.name}>{avatar}</Pressable>;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={'View moments from ' + (peer.name || peer.username)}
      onLongPress={onLongPress} onPress={() => openMoment({ contactId: peer._id })}>
      <MomentRing uri={peer.avatar} name={peer.name} size={size - 8} state={group.allSeen ? 'seen' : 'unseen'} />
    </Pressable>
  );
}
