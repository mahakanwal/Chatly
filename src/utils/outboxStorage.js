import { Directory, File, Paths } from 'expo-file-system';

// Only remove files created in this account's outbox, never the original picker URI.
function directory(userId) {
  return new Directory(Paths.document, 'chatly-outbox', String(userId));
}

function attachment(dir, message) {
  const ext = message.file.name?.match(/\.[a-z0-9]{1,8}$/i)?.[0] || '.bin';
  return new File(dir, message.clientId + '-attachment' + ext);
}

function withLocalFile(message, uri) {
  return { ...message, file: { ...message.file, uri }, media: { ...message.media, url: uri } };
}

export async function save(message) {
  const dir = directory(message.sender);
  dir.create({ intermediates: true, idempotent: true });
  const record = new File(dir, message.clientId + '.json');
  const temp = new File(dir, message.clientId + '.tmp');
  const copy = message.file && attachment(dir, message);
  if (record.exists || copy?.exists) throw new Error('Duplicate outbox ID');
  try {
    if (copy) await new File(message.file.uri).copy(copy);
    const saved = copy ? withLocalFile(message, copy.uri) : message;
    temp.write(JSON.stringify(saved));
    temp.moveSync(record);
    return saved;
  } catch (error) {
    if (temp.exists) temp.delete();
    if (copy?.exists) copy.delete();
    throw error;
  }
}

// Cache a completed upload separately so an interrupted write cannot damage the draft.
export async function saveUpload(message) {
  const receipt = new File(directory(message.sender), message.clientId + '.upload');
  receipt.write(JSON.stringify({ type: message.type, media: message.media }));
}

export async function load(userId) {
  const dir = directory(userId);
  if (!dir.exists) return [];
  const messages = [];
  for (const record of dir.list()) {
    if (!/^c_\w+\.json$/.test(record.name)) continue;
    try {
      const message = JSON.parse(await record.text());
      if (record.name !== message.clientId + '.json' || message.sender !== userId) continue;
      if (!message.file) {
        messages.push(message);
        continue;
      }
      const receipt = new File(dir, message.clientId + '.upload');
      if (receipt.exists) {
        try {
          const uploaded = JSON.parse(await receipt.text());
          messages.push({ ...message, ...uploaded, uploaded: true });
          continue;
        } catch {
          // The local copy is still available for a fresh upload.
        }
      }
      // iOS may move the app's document directory across launches.
      messages.push(withLocalFile(message, attachment(dir, message).uri));
    } catch {
      console.warn('Could not read an outbox record.');
    }
  }
  return messages;
}

export async function remove(message) {
  const dir = directory(message.sender);
  const record = new File(dir, message.clientId + '.json');
  if (record.exists) record.delete();
  const copy = message.file && attachment(dir, message);
  if (copy?.exists) copy.delete();
  const receipt = new File(dir, message.clientId + '.upload');
  if (receipt.exists) receipt.delete();
}
