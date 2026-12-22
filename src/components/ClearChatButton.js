import { systemType } from '../systemType';
import React, { useRef, useState } from 'react';
import { Modal, StyleSheet, Switch, Text, View } from 'react-native';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { createThemeStyles } from '../context/ThemeContext';
import PrimaryButton from './PrimaryButton';

export default function ClearChatButton({ conversationId, navigation, disabled }) {
  const { styles } = useStyles();
  const { outbox } = useSocket();
  const [visible, setVisible] = useState(false);
  const [deleteStarred, setDeleteStarred] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);

  const close = () => {
    if (!pending.current) setVisible(false);
  };

  const confirm = async () => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setError('');
    try {
      const result = await api(`/conversations/${conversationId}/messages?deleteStarred=${deleteStarred}`, { method: 'DELETE' });
      if (!result?.ok) throw new Error('Could not clear chat. Please try again.');
      await outbox.clear(conversationId);
      setVisible(false);
      if (navigation.isFocused()) navigation.goBack();
    } catch (err) {
      setError(err.message || 'Could not clear chat. Please try again.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  };

  return (
    <>
      <PrimaryButton title="Clear chat" variant="danger" disabled={disabled || !conversationId}
        style={styles.trigger} onPress={() => { setError(''); setDeleteStarred(false); setVisible(true); }} />
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={styles.card} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">Clear this chat?</Text>
            <Text style={styles.body}>This clears your history across your devices and removes unsent messages on this device. Others keep their copies.</Text>
            <View style={styles.option}>
              <Text style={[styles.body, {flex:1}]}>Also delete starred messages</Text>
              <Switch accessibilityLabel="Also delete starred messages" disabled={loading}
                value={deleteStarred} onValueChange={setDeleteStarred} />
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            <PrimaryButton title="Clear for me" onPress={confirm} loading={loading} />
            <PrimaryButton title="Cancel" variant="secondary" onPress={close} disabled={loading} />
          </View>
        </View>
      </Modal>
    </>
  );
}

const useStyles = createThemeStyles(({ colors }) => StyleSheet.create({
  trigger: { marginHorizontal: 16, marginTop: 8 },
  option: { flexDirection:'row',alignItems:'center',gap:8 },
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22, backgroundColor: colors.overlay },
  card: { width: '100%', maxWidth: 380, padding: 20, gap: 12, borderRadius: 20, backgroundColor: colors.surface },
  title: { fontSize: 20, ...systemType.bold, color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  error: { color: colors.danger, fontSize: 14 },
}));
