// Resolve linked groups on each read so later joins and exits take effect immediately.
function audience(community) {
  const ids = new Set((community.members || []).map(String));
  for (const group of community.groups || []) {
    for (const member of group?.participants || []) ids.add(String(member));
  }
  for (const id of community.excluded || []) ids.delete(String(id));
  for (const id of community.admins || []) ids.add(String(id));
  return [...ids];
}
module.exports = { audience };
