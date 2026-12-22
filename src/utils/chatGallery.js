export function mergePhotos(existing, messages, conversationId) {
  const byId = new Map(existing.map(p => [p.id, p]));
  for (const m of messages) {
    if (m.conversation && String(m.conversation) !== String(conversationId)) continue;
    if (!m._id || m.type !== 'image' || !m.media?.url || m.deleted || m.viewOnce || m.pending || m.failed) continue;
    const id = String(m._id);
    byId.set(id, { id, url:m.media.url, createdAt:m.createdAt });
  }
  return [...byId.values()].sort((a,b) =>
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
}

export function viewerParams(message, messages, conversationId) {
  const { type, media, viewOnce } = message;
  const base = { type, url:media?.url, name:media?.name, viewOnce:!!viewOnce };
  if (!conversationId || !mergePhotos([], [message], conversationId).length) return base;
  return { ...base, conversationId, selectedId:String(message._id),
    photos:mergePhotos([], [...messages, message], conversationId) };
}

export function swipeStep(dx, dy, duration, width) {
  const distance = Math.abs(dx);
  if (distance < 20 || distance <= Math.abs(dy) * 1.25) return 0;
  if (distance < Math.min(100, width * 0.23) && distance < duration * 0.5) return 0;
  return dx < 0 ? 1 : -1;
}
