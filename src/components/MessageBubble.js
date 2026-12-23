import LinkedText from './LinkedText';
import { useOpenMoment } from '../context/MomentsContext';
import { bubbleColor } from '../utils/chatTheme';
import { systemType } from '../systemType';
import React, { memo } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { createThemeStyles } from '../context/ThemeContext';
import { formatBytes, formatDuration, formatTime } from '../utils/format';
import Ticks from './Ticks';
import { groupReactions } from './ReactionSheet';
import AudioMessage from './AudioMessage';

const MEDIA_WIDTH = 230;

function mediaHeight(media) {
  if (!media || !media.width || !media.height) return 230;
  const h = (MEDIA_WIDTH * media.height) / media.width;
  return Math.max(140, Math.min(320, h));
}

function Meta({ message, isMine, overlay }) {
  const { colors, styles } = useStyles();
  const onAccent = isMine && !overlay;
  const color = overlay ? '#FFFFFF' : onAccent ? colors.onAccentMuted : colors.textMuted;
  return (
    <View style={[styles.meta, overlay && styles.metaOverlay]}>
      {message.starred && !message.deleted && <Ionicons name="star" size={12} color={overlay || onAccent ? '#fff' : '#E8A323'} style={{ marginRight:3 }} />}
      <Text style={[styles.time, { color }]}>{formatTime(message.createdAt)}</Text>
      {isMine ? (
        <View style={{ marginLeft: 3 }}>
          <Ticks status={message.failed ? 'failed' : message.status} onAccent={onAccent} />
        </View>
      ) : null}
    </View>
  );
}

function ReplyQuote({ reply, isMine, myId, peerName, nameOf }) {
  const { colors, styles } = useStyles();
  if (!reply) return null;
  const fromMe = String(reply.sender) === String(myId);
  const otherName = nameOf ? nameOf(reply.sender) : peerName;
  const label =
    reply.type === 'image' ? 'Photo' : reply.type === 'video' ? 'Video' : reply.type === 'audio' ? 'Voice message' : reply.type === 'document' ? 'Document' : '';
  return (
    <View style={[styles.quote, { backgroundColor: isMine ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)' }]}>
      <View style={[styles.quoteBar, { backgroundColor: isMine ? '#FFFFFF' : colors.accent }]} />
      <View style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 8 }}>
        <Text style={[styles.quoteName, { color: isMine ? '#FFFFFF' : colors.accent }]} numberOfLines={1}>
          {fromMe ? 'You' : otherName}
        </Text>
        <Text style={[styles.quoteText, { color: isMine ? colors.onAccentMuted : colors.textSecondary }]} numberOfLines={2}>
          {reply.text || label}
        </Text>
      </View>
      {reply.mediaThumb ? <Image source={{ uri: reply.mediaThumb }} style={styles.quoteThumb} contentFit="cover" /> : null}
    </View>
  );
}

function MomentQuote({ moment, isMine, onLongPress }) {
  const { colors, styles } = useStyles();
  const openMoment = useOpenMoment();
  const label = moment.type === 'image' ? 'Photo' : moment.type === 'video' ? 'Video' : moment.text || 'Moment';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Open original moment"
      onPress={event => { event.stopPropagation(); openMoment({ momentId: moment.momentId }); }}
      onLongPress={onLongPress} style={[styles.quote, { backgroundColor: isMine ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.06)' }]}>
      <View style={[styles.quoteBar, { backgroundColor: isMine ? '#FFFFFF' : colors.accent }]} />
      <View style={{ flex: 1, paddingVertical: 6, paddingHorizontal: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="aperture" size={12} color={isMine ? '#FFFFFF' : colors.accent} />
          <Text style={[styles.quoteName, { color: isMine ? '#FFFFFF' : colors.accent, marginLeft: 4 }]}>Moment</Text>
        </View>
        <Text style={[styles.quoteText, { color: isMine ? colors.onAccentMuted : colors.textSecondary }]} numberOfLines={2}>
          {label}
        </Text>
      </View>
      {moment.thumb ? <Image source={{ uri: moment.thumb }} style={styles.quoteThumb} contentFit="cover" /> : null}
    </Pressable>
  );
}

/** Centered pill for group events ("Ali added Sara"). */
export function SystemMessage({ text }) {
  const { styles } = useStyles();
  return (
    <View style={styles.systemWrap}>
      <Text style={styles.systemText}>{text}</Text>
    </View>
  );
}

function MessageBubble({ bubbleTint, message, isMine, myId, peerName, senderName, senderColor, nameOf, onLongPress, onOpenMedia, onRetry, onReactPress }) {
  const { colors, raisedSoft, styles, isDark } = useStyles();
  const m = message;
  const bubbleStyle = [styles.bubble, isMine ? styles.mine : [styles.theirs, raisedSoft],
    { backgroundColor: bubbleColor(bubbleTint, isMine, { colors, isDark }) }];
  const textColor = isMine ? colors.onAccent : colors.text;
  const uploading = m.uploading;

  const handlePress = () => {
    if (m.failed && onRetry) return onRetry(m);
    if (m.deleted || uploading) return undefined;
    if (m.type === 'image' || m.type === 'video') return onOpenMedia(m);
    if (m.type === 'document' && m.media?.url && m.media.url.startsWith('http')) return Linking.openURL(m.media.url);
    return undefined;
  };

  const showOptions = !m.pending && !uploading && onLongPress ? () => onLongPress(m) : undefined;
  const renderText = () => (
    <LinkedText text={m.text} style={[styles.text, { color: textColor }]}
      linkColor={isMine ? colors.onAccent : colors.seen} onLongPress={showOptions} />
  );
  let body;
  if (m.deleted) {
    body = (
      <View style={styles.textRow}>
        <Ionicons name="ban-outline" size={15} color={isMine ? colors.onAccentMuted : colors.textMuted} style={{ marginRight: 6 }} />
        <Text style={[styles.deletedText, { color: isMine ? colors.onAccentMuted : colors.textMuted }]}>
          {isMine ? 'You deleted this message' : 'This message was deleted'}
        </Text>
        <Meta message={m} isMine={isMine} />
      </View>
    );
  } else if (m.type === 'image' || m.type === 'video') {
    const thumb = m.type === 'video' ? m.media?.thumbnail || m.media?.localThumb : m.media?.url;
    body = (
      <View>
        <View style={[styles.mediaBox, { aspectRatio: MEDIA_WIDTH / mediaHeight(m.media) }]}>
          {thumb ? (
            <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.mediaPlaceholder]}>
              <Ionicons name="videocam" size={36} color={colors.textMuted} />
            </View>
          )}
          {m.type === 'video' && !uploading ? (
            <View style={styles.playOverlay}>
              <View style={styles.playCircle}>
                <Ionicons name="play" size={26} color="#FFFFFF" style={{ marginLeft: 3 }} />
              </View>
            </View>
          ) : null}
          {m.type === 'video' && m.media?.duration ? (
            <View style={styles.durationTag}>
              <Ionicons name="videocam" size={12} color="#FFFFFF" />
              <Text style={styles.durationText}>{formatDuration(m.media.duration)}</Text>
            </View>
          ) : null}
          {uploading ? (
            <View style={styles.playOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
          ) : null}
          {!m.text ? <Meta message={m} isMine={isMine} overlay /> : null}
        </View>
        {m.text ? (
          <View style={[styles.textRow, { paddingHorizontal: 6, paddingTop: 6 }]}>
            {renderText()}
            <Meta message={m} isMine={isMine} />
          </View>
        ) : null}
      </View>
    );
  } else if (m.type === 'audio') {
    const meta = <Meta message={m} isMine={isMine} />;
    body = uploading ? (
      <View>
        <View style={styles.uploadRow}>
          <ActivityIndicator color={isMine ? '#FFFFFF' : colors.accent} />
          <Text style={[styles.uploadText, { color: textColor }]}>Sending voice message</Text>
        </View>
        <View style={{ alignSelf: 'flex-end' }}>{meta}</View>
      </View>
    ) : (
      <AudioMessage uri={m.media?.url} duration={m.media?.duration} isMine={isMine} meta={meta} />
    );
  } else if (m.type === 'document') {
    body = (
      <View>
        <View style={[styles.docRow, { backgroundColor: isMine ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.05)' }]}>
          <View style={[styles.docIcon, { backgroundColor: isMine ? 'rgba(255,255,255,0.2)' : colors.accentSoft }]}>
            {uploading ? (
              <ActivityIndicator size="small" color={isMine ? '#FFFFFF' : colors.accent} />
            ) : (
              <Ionicons name="document-text" size={22} color={isMine ? '#FFFFFF' : colors.accent} />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.docName, { color: textColor }]} numberOfLines={2}>
              {m.media?.name || 'Document'}
            </Text>
            <Text style={[styles.docSize, { color: isMine ? colors.onAccentMuted : colors.textMuted }]}>
              {formatBytes(m.media?.size)}
              {m.media?.name && m.media.name.includes('.') ? ` · ${m.media.name.split('.').pop().toUpperCase()}` : ''}
            </Text>
          </View>
        </View>
        <View style={{ alignSelf: 'flex-end' }}>
          <Meta message={m} isMine={isMine} />
        </View>
      </View>
    );
  } else {
    body = (
      <View style={styles.messageLine}>
        {renderText()}
        <View style={styles.textReceipt}>
          <Meta message={m} isMine={isMine} />
        </View>
      </View>
    );
  }

  const isAudio = !m.deleted && m.type === 'audio';
  const isMedia = !m.deleted && (m.type === 'image' || m.type === 'video');
  const isText = !m.deleted && m.type === 'text';

  const grouped = groupReactions(m.reactions, myId);
  return (
    <View style={[styles.col, { alignItems: isMine ? 'flex-end' : 'flex-start' }]}>
    <View style={[styles.row, isMine && styles.outgoing, (isMedia || isAudio) && styles.mediaRow, isText && styles.textMessageRow]}>
      <Pressable
        onPress={handlePress}
        onLongPress={showOptions}
        delayLongPress={300}
        style={[bubbleStyle, isMedia && styles.mediaBubble, isAudio && styles.audioBubble, isText && styles.textBubble,
          showOptions && !isMedia && styles.withArrow]}
        hitSlop={isText ? 4 : undefined}
        accessibilityHint="Long press for options"
      >
        <View style={showOptions && isMedia && (senderName || m.replyTo || m.momentRef || m.forwarded) ? styles.withArrow : null}>
        {m.forwarded && !m.deleted && (
          <View style={{flexDirection:'row',alignItems:'center',gap:4,marginBottom:4,marginHorizontal:isMedia?6:0}}>
            <Ionicons name="arrow-redo-outline" size={14} color={isMine?colors.onAccentMuted:colors.textSecondary}/>
            <Text style={{fontSize:12,fontStyle:'italic',color:isMine?colors.onAccentMuted:colors.textSecondary}}>Forwarded</Text>
          </View>
        )}
        {senderName && !isMine ? (
          <Text style={[styles.senderName, { color: senderColor || colors.accent }, isMedia && { marginHorizontal: 6, marginTop: 2 }]} numberOfLines={1}>
            {senderName}
          </Text>
        ) : null}
        <ReplyQuote reply={m.replyTo} isMine={isMine} myId={myId} peerName={peerName} nameOf={nameOf} />
        {m.momentRef?.momentId && !m.deleted ? (
          <MomentQuote moment={m.momentRef} isMine={isMine} onLongPress={() => !m.pending && !uploading && onLongPress?.(m)} />
        ) : null}
        </View>
        {body}
        {showOptions && (
          <Pressable accessibilityRole="button" accessibilityLabel="Message options" hitSlop={3}
            onPress={event => { event.stopPropagation(); showOptions(); }}
            style={({ pressed }) => [styles.arrow, isMedia && styles.mediaArrow, { opacity: pressed ? 0.5 : 0.74 }]}>
            <Ionicons name="chevron-down" size={15} color={isMedia ? '#fff' : textColor} />
          </Pressable>
        )}
      </Pressable>
    </View>
    {isMine && m.failed ? (
      <Pressable onPress={() => onRetry(m)} style={styles.retry} accessibilityRole="button" hitSlop={6}>
        <Text style={[styles.delivery, !m.waiting && { color: colors.danger }]}>
          {m.waiting ? 'Waiting for internet · Retry' : 'Failed · Retry'}
        </Text>
      </Pressable>
    ) : isMine && m.pending ? (
      <Text style={styles.delivery}>Sending…</Text>
    ) : null}
    {grouped.length && !m.deleted ? (
      <Pressable onPress={() => onReactPress && onReactPress(m)} style={[styles.reactPill, isMine ? { marginRight: 12 } : { marginLeft: 12 }]} accessibilityLabel="Message reactions">
        {grouped.map((g) => (
          <Text key={g.emoji} style={[styles.reactText, g.mine && { color: colors.accent }]}>
            {g.emoji}
            {g.count > 1 ? g.count : ''}
          </Text>
        ))}
      </Pressable>
    ) : null}
    </View>
  );
}

export default memo(MessageBubble);

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  col: { paddingHorizontal: 0 },
  withArrow: { paddingRight: 30, minHeight: 30 },
  arrow: { position:'absolute', right:2, top:5, width:24, height:24, borderRadius:12,
    alignItems:'center', justifyContent:'center' },
  mediaArrow: { right:8, top:8, backgroundColor:'rgba(15,20,26,0.65)' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginVertical: 3,
  },
  outgoing: { flexDirection: 'row-reverse' },
  textMessageRow: {
    alignSelf: 'stretch',
    alignItems: 'flex-end',
  },
  textBubble: {
    flexShrink: 1,
    borderRadius: 15,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  bubble: {
    flexShrink: 1,
    maxWidth: '84%',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mine: {
    backgroundColor: colors.accentFill,
    borderBottomRightRadius: 6,
  },
  theirs: {
    backgroundColor: colors.raised,
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  mediaRow: { alignSelf: 'stretch' },
  audioBubble: { width: 270, flexShrink: 1 },
  mediaBubble: {
    width: MEDIA_WIDTH + 8,
    paddingHorizontal: 4,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  textRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
  text: {
    fontSize: 16,
    lineHeight: 22,
    maxWidth: '100%',
    flexShrink: 1,
  },
  deletedText: {
    fontSize: 14,
    fontStyle: 'italic',
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
    marginTop: 2,
  },
  // Wrap the entire receipt together when the text needs the full line.
  messageLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  textReceipt: {
    marginLeft: 'auto',
    paddingBottom: 2,
    flexShrink: 0,
  },
  metaOverlay: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  time: {
    fontSize: 11,
  },
  mediaBox: {
    width: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#15171A',
  },
  mediaPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  playCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  durationTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: 11,
    marginLeft: 4,
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  uploadText: {
    flexShrink: 1,
    marginLeft: 10,
    fontSize: 14,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    padding: 10,
    width: 220, maxWidth:'100%',
  },
  docIcon: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  docName: {
    fontSize: 14,
    ...systemType.semibold,
  },
  docSize: {
    fontSize: 12,
    marginTop: 2,
  },
  quote: {
    flexDirection: 'row',
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 6,
    minWidth: 140,
    maxWidth: '100%',
  },
  quoteBar: {
    width: 4,
  },
  quoteName: {
    fontSize: 13,
    ...systemType.bold,
  },
  quoteText: {
    fontSize: 13,
    marginTop: 1,
  },
  quoteThumb: {
    width: 48,
    height: 48,
    alignSelf: 'center',
    marginRight: 4,
    borderRadius: 6,
  },
  delivery: { fontSize: 12, color: colors.textSecondary, marginRight: 14, marginBottom: 5 },
  retry: { paddingVertical: 3 },
  reactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: -2,
    marginBottom: 2,
  },
  reactText: { fontSize: 13, color: colors.textSecondary, marginHorizontal: 1 },
  senderName: {
    fontSize: 13,
    ...systemType.bold,
    marginBottom: 3,
  },
  systemWrap: {
    alignSelf: 'center',
    maxWidth: '86%',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: colors.surface,
    marginVertical: 3,
  },
  systemText: {
    color: colors.textSecondary,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
}));
