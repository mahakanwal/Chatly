export function activeFeed({ feed = [], mine = [] }, now = Date.now()) {
  const live = m => !m.expiresAt || Date.parse(m.expiresAt) > now;
  const groups = [];
  for (const group of feed) {
    const moments = group.moments.filter(live);
    if (moments.length) groups.push({ ...group, moments, allSeen: moments.every(m => m.seen) });
  }
  return { mine: mine.filter(live), feed: groups };
}

// Quotes resolve only against the signed-in user's current audience, never a cached thumbnail.
export function findMoment({ mine, feed }, user, id) {
  const own = mine.find(m => m._id === id);
  if (own) return { user, moments: [own] };
  for (const group of feed) {
    const post = group.moments.find(m => m._id === id);
    if (post) return { user: group.user, moments: [post] };
  }
  return null;
}
