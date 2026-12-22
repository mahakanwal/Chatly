// Direct and group pushes both carry a conversationId. Moments share their
// Android channel, so the channel alone cannot identify a message.
function conversationOf(notification) {
  const data = notification?.request?.content?.data;
  if (!data?.conversationId || data.moment || data.callId || (data.type && data.type !== 'message')) return null;
  return String(data.conversationId);
}

export function createMessageTray(notifications, appState) {
  let focused = null;

  async function clear(conversationId, background = false) {
    if (!background && appState.currentState !== 'active') return;
    try {
      const presented = await notifications.getPresentedNotificationsAsync();
      if (!background && appState.currentState !== 'active') return;
      const ids = new Set();
      for (const notification of presented) {
        const chat = conversationOf(notification);
        const id = notification?.request?.identifier;
        if (id && chat && (!conversationId || chat === conversationId)) ids.add(id);
      }
      await Promise.allSettled([...ids].map(id => notifications.dismissNotificationAsync(id)));
    } catch {
      // The tray may be unavailable. Opening a chat must still work.
    }
  }

  function watch() {
    const sub = appState.addEventListener('change', state => {
      if (state === 'active') clear();
    });
    clear();
    return () => sub.remove();
  }

  function focus(id) {
    const current = { id: String(id) };
    focused = current;
    clear(current.id);
    return () => {
      if (focused === current) focused = null;
    };
  }

  async function handleNotification(notification) {
    const chat = conversationOf(notification);
    const show = !(chat && focused?.id === chat && appState.currentState === 'active');
    return {
      shouldShowAlert: show,
      shouldShowBanner: show,
      shouldShowList: show,
      shouldPlaySound: show,
      shouldSetBadge: false,
    };
  }

  return { watch, focus, handleNotification, dismissChat: id => clear(id, true) };
}
