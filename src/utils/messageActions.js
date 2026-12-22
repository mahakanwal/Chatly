export const REPLY = 'chatlyReply';
export const READ = 'chatlyRead';

export function messageActions(foreground) {
  const options = { opensAppToForeground: foreground, isAuthenticationRequired: true };
  return [
    { identifier: REPLY, buttonTitle: 'Reply', options, textInput: { placeholder: 'Type a reply', submitButtonTitle: 'Send' } },
    { identifier: READ, buttonTitle: 'Mark as read', options },
  ];
}

// Expo can deliver the same Android response to the listener and a background task.
export function createActionHandler({ post, dismiss, notifyFailure }) {
  const handled = new Map();
  return async function handle(response) {
    const action = response?.actionIdentifier;
    if (action !== REPLY && action !== READ) return;
    const content = response.notification?.request?.content;
    let data = content?.data;
    if (!data?.conversationId && content?.dataString) {
      try { data = JSON.parse(content.dataString); } catch { return; }
    }
    const { conversationId, messageId, accountId } = data || {};
    if (![conversationId, messageId, accountId].every(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id))) return;
    const text = response.userText?.trim();
    if (action === REPLY && !text) return;
    const key = action + messageId;
    if (handled.has(key)) return handled.get(key);
    const run = async () => {
      const base = '/conversations/' + conversationId;
      let sent = false;
      try {
        if (action === REPLY) {
          await post(base + '/messages', { accountId, type: 'text', text, clientId: 'push-' + messageId });
          sent = true;
        }
        await post(base + '/read', { accountId });
        await dismiss(conversationId);
      } catch {
        handled.delete(key);
        await notifyFailure(action === REPLY && !sent ? 'Could not confirm your reply. Check the chat before retrying.' :
          'Could not mark messages as read. Open the chat to try again.', conversationId);
      }
    };
    if (handled.size >= 80) handled.delete(handled.keys().next().value);
    const promise = run();
    handled.set(key, promise);
    return promise;
  };
}
