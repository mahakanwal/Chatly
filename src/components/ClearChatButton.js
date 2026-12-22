import { systemType } from '../systemType';
import React, { useRef, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { api } from '../api/client';
import { useSocket } from '../context/SocketContext';
import { createThemeStyles } from '../context/ThemeContext';
import PrimaryButton from './PrimaryButton';

export default function ClearChatButton({ conversationId, navigation, disabled }) {
  const { styles } = useStyles();
  const { outbox } = useSocket();
  const [visible, setVisible] = useState(false);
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
      const result = await api(`/conversations/${conversationId}/messages`, { method: 'DELETE' });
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
        style={styles.trigger} onPress={() => { setError(''); setVisible(true); }} />
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={styles.card} accessibilityViewIsModal>
            <Text style={styles.title} accessibilityRole="header">Clear this chat?</Text>
            <Text style={styles.body}>This removes the chat history for you across your devices. Others will keep their copies. Unsent messages on this device will also be removed.</Text>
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
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 22, backgroundColor: colors.overlay },
  card: { width: '100%', maxWidth: 380, padding: 20, gap: 12, borderRadius: 20, backgroundColor: colors.surface },
  title: { fontSize: 20, ...systemType.bold, color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  error: { color: colors.danger, fontSize: 14 },
}));
