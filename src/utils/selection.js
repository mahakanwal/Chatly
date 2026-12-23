export const DELETE_WINDOW_MS = 48 * 60 * 60 * 1000;

export function selectable(m) {
  return !!m?._id && m.type !== 'system' && !m.pending && !m.failed && !m.uploading;
}

// History is newest first. Selection order must never reorder a conversation.
export function selectedMessages(history, ids) {
  if (!ids.size) return [];
  return history.filter(m=>ids.has(m._id) && selectable(m)).reverse();
}

export function canDeleteForEveryone(messages, userId, isAI, now=Date.now()) {
  return !isAI && messages.length > 0 && messages.every(m=>
    selectable(m) && !m.deleted && String(m.sender) === String(userId) &&
    now - Date.parse(m.createdAt) < DELETE_WINDOW_MS);
}

export async function deleteBatch(api, messages, scope) {
  const queue = messages.slice();
  const deleted = new Set();
  const failed = new Set();
  async function worker() {
    while (queue.length) {
      const {_id} = queue.shift();
      try {
        await api('/messages/'+_id+'?scope='+scope, {method:'DELETE',timeout:20000});
        deleted.add(_id);
      } catch {
        failed.add(_id);
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
  return {deleted,failed};
}

export function applyDeletions(history, deleted, scope) {
  const kept = scope==='me' ? history.filter(m=>!deleted.has(m._id)) : history;
  return kept.map(m=>{
    if (deleted.has(m._id)) return {...m, deleted:true, starred:false, text:'', media:null,
      type:'text', replyTo:null, momentRef:null, reactions:[]};
    if (scope==='everyone' && deleted.has(m.replyTo?._id)) return {...m,replyTo:null};
    return m;
  });
}
