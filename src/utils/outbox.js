// One instance per signed-in session. Navigating away from a chat keeps sends alive.
export function createOutbox({ userId, storage, api, uploadFile, isCurrent, reportError }) {
  const listeners = new Set();
  const sentListeners = new Set();
  let items = [];
  let loading;
  const photoUploads = new Map();

  function publish(next) {
    items = next;
    listeners.forEach((fn) => fn());
  }

  function restore() {
    if (!loading) {
      loading = storage.load(userId).then((records) => {
        // A previous session may have ended after the server accepted the request.
        // Reconcile against history and leave any remaining sends for manual retry.
        const restored = records.filter((m) => m.sender === userId)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((m) => ({ ...m, failed: true, status: 'failed' }));
        publish(restored);
        return true;
      }).catch(() => {
        loading = null;
        reportError('Could not restore your unsent messages.');
        return false;
      });
    }
    return loading;
  }

  function replace(item, changes) {
    const next = { ...item, ...changes };
    publish(items.map((m) => m === item ? next : m));
    return next;
  }

  function discard(item) {
    if (!items.includes(item)) return;
    publish(items.filter((m) => m !== item));
    return storage.remove(item).catch(() => reportError('Could not remove a saved message from this device.'));
  }

  function confirm(message) {
    if (!message.clientId || message.sender !== userId) return;
    const current = items.find((m) => m.conversation === message.conversation && m.clientId === message.clientId);
    if (current) discard(current);
  }

  async function send(item, previousPhoto) {
    if (!isCurrent() || !items.includes(item) || item.pending) return;
    const upload = item.file && !item.uploaded;
    item = replace(item, {
      pending: true, uploading: Boolean(upload), failed: false, waiting: false, status: 'pending',
    });
    try {
      if (previousPhoto) {
        await previousPhoto;
        if (!isCurrent() || !items.includes(item)) return;
      }
      if (upload) {
        const { file } = item;
        const { media, type } = await uploadFile('/media/upload', file, { duration: file.duration });
        if (!isCurrent() || !items.includes(item)) return;
        item = replace(item, {
          uploading: false,
          uploaded: true,
          type: file.kind === 'audio' ? 'audio' : type,
          media: {
            ...media,
            width: media.width || file.width,
            height: media.height || file.height,
            duration: media.duration || file.duration,
          },
        });
        await storage.saveUpload(item).catch(() => {
          // The original draft remains recoverable if the upload receipt could not be cached.
          console.warn('Could not cache an upload receipt.');
        });
        if (!isCurrent() || !items.includes(item)) return;
      }
      const { clientId, type, text, media, replyTo } = item;
      const { message } = await api(`/conversations/${item.conversation}/messages`, {
        method: 'POST',
        body: { clientId, type, text, media, replyTo: replyTo?._id },
        timeout: 45000,
      });
      if (!isCurrent() || !items.includes(item)) return;
      if (!message?._id) throw new Error('Missing message acknowledgement');
      sentListeners.forEach((fn) => fn(message));
      discard(item);
    } catch (error) {
      // The socket may already have acknowledged this send before HTTP failed.
      if (!items.includes(item)) return;
      replace(item, {
        pending: false, uploading: false, failed: true, waiting: error.status === 0, status: 'failed',
      });
    }
  }

  async function enqueue(message) {
    if (!await restore() || !isCurrent() || message.sender !== userId) return false;
    let saved;
    try {
      saved = await storage.save(message);
    } catch {
      reportError('Could not save this message. Check device storage and try again.');
      return false;
    }
    publish([saved, ...items]);
    schedule(saved);
    return true;
  }

  function schedule(saved) {
    if (saved.pending || !items.includes(saved)) return;
    if (saved.file?.kind === 'image') {
      // Preserve selection order without blocking the editor on network uploads.
      const id = saved.conversation;
      const upload = send(saved, photoUploads.get(id));
      photoUploads.set(id, upload);
      upload.finally(() => {
        if (photoUploads.get(id) === upload) photoUploads.delete(id);
      });
    } else send(saved);
  }

  return {
    restore, enqueue, confirm, discard, retry: schedule,
    async clear(conversationId) {
      await restore();
      await Promise.all(items.filter((m) => m.conversation === conversationId).map(discard));
    },
    reconnect() {
      items.filter((m) => m.waiting).reverse().forEach(schedule);
    },
    snapshot: () => items,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onSent(fn) {
      sentListeners.add(fn);
      return () => sentListeners.delete(fn);
    },
  };
}
