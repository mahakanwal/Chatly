import { maxStatus } from './format.js';

function newestFirst(a, b) {
  return Date.parse(b.createdAt) - Date.parse(a.createdAt) || String(b._id).localeCompare(String(a._id));
}

export function mergeUpdates(list, incoming) {
  const byId = new Map(list.map((m) => [m._id, m]));
  for (const message of incoming) {
    const old = byId.get(message._id);
    if (old?.deleted) continue;
    byId.set(message._id, old ? {
      ...message,
      ...(message.starred === undefined && old.starred && !message.deleted ? { starred:true } : {}),
      status: maxStatus(old.status, message.status),
    } : message);
  }
  return [...byId.values()].sort(newestFirst);
}

// Refresh the visible range, including any pages missed while disconnected.
export async function refreshHistory(loadPage, previous, isCurrent) {
  const oldest = previous[previous.length - 1];
  const messages = [];
  let cursor;
  while (isCurrent()) {
    const page = await loadPage(cursor);
    const last = page.messages[page.messages.length - 1];
    messages.push(...page.messages);
    if (!page.hasMore || !last || !oldest || newestFirst(last, oldest) >= 0) {
      return { messages, hasMore: page.hasMore };
    }
    cursor = last;
  }
  return null;
}

// The server snapshot includes deletes and cleared chats. Preserve live changes made
// during the request, including a local deletion that raced the history response.
export function applyRefresh(previous, current, incoming) {
  const before = new Map(previous.map((m) => [m._id, m]));
  const remaining = new Set(current.map((m) => m._id));
  const live = current.filter((m) => before.get(m._id) !== m);
  const page = incoming.filter((m) => !before.has(m._id) || remaining.has(m._id));
  const returned = new Set(page.map((m) => m._id));
  const retained = previous.filter((m) => returned.has(m._id));
  return mergeUpdates(mergeUpdates(retained, page), live);
}
