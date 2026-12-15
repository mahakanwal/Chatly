// IndexedDB preserves the actual Blob across reloads. A blob: URL alone expires.
function transact(mode, run) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('chatly-outbox', 1);
    open.onupgradeneeded = () => {
      const store = open.result.createObjectStore('messages', { keyPath: ['sender', 'clientId'] });
      store.createIndex('sender', 'sender');
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('messages', mode);
        const request = run(tx.objectStore('messages'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function save(message) {
  if (message.file) {
    const blob = message.file.file || await (await fetch(message.file.uri)).blob();
    message = { ...message, file: { ...message.file, file: blob } };
  }
  await transact('readwrite', (store) => store.add(message));
  return message;
}

export async function saveUpload(message) {
  const record = { ...message, file: null, objectUrl: null, pending: false };
  await transact('readwrite', (store) => store.put(record));
}

export async function load(userId) {
  const messages = await transact('readonly', (store) => store.index('sender').getAll(userId));
  return messages.map((message) => {
    if (!message.file) return message;
    const uri = URL.createObjectURL(message.file.file);
    return { ...message, file: { ...message.file, uri }, media: { ...message.media, url: uri }, objectUrl: uri };
  });
}

export async function remove(message) {
  await transact('readwrite', (store) => store.delete([message.sender, message.clientId]));
  if (message.objectUrl) URL.revokeObjectURL(message.objectUrl);
}
