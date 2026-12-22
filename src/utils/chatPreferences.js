export function sortConversations(list) {
  return [...list].sort((a, b) => {
    if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
    if (!!a.isAI !== !!b.isAI) return a.isAI ? -1 : 1;
    const ta = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
    const tb = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
    return tb - ta;
  });
}

export function filterChats(list, filter) {
  return list.filter(chat => {
    if (filter === 'archived') return chat.archived;
    if (chat.archived) return false;
    if (filter === 'unread') return chat.unread > 0;
    if (filter === 'favourites') return chat.isFavourite;
    if (filter === 'groups') return chat.isGroup;
    return true;
  });
}
