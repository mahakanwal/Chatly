export function canForward(message) {
  return !!message?._id && !message.viewOnce && !message.deleted && !message.failed &&
    !message.pending && !message.uploading &&
    (message.type === 'text' ? !!message.text?.trim() :
      ['image','video','document','audio'].includes(message.type) && !!message.media?.url);
}

export function eligible(chat) {
  return chat.peer && !chat.isAI && !chat.peer.isBot && !chat.peer.isDeleted &&
    !chat.blockedByMe && (!chat.group?.onlyAdminsCanSend || chat.isAdmin);
}

// Use the normal message endpoint for each destination so group and privacy
// checks still apply. Keep client IDs stable if a response is lost.
export async function forwardBatch(api, forwardFrom, selected, accountId, onProgress) {
  const sources = Array.isArray(forwardFrom) ? forwardFrom : [forwardFrom];
  const queue = [...new Map(selected.map(row=>[row.peer._id,row])).values()];
  const failed = [];
  let done = 0;
  async function worker() {
    while (queue.length) {
      const row = queue.shift();
      let next = row.next || 0;
      try {
        const id = row._id || (await api('/conversations',{
          method:'POST',body:{userId:row.peer._id},timeout:15000,
        })).conversation._id;
        // Send each chat in chronological order. A failed item pauses only that chat.
        for (; next < sources.length; next++) {
          const clientId = next ? row.clientId + '_' + next : row.clientId;
          const response = await api('/conversations/'+id+'/messages',{
            method:'POST',timeout:30000,
            body:{accountId,forwardFrom:sources[next],clientId},
          });
          if (!response.message?._id) throw new Error('No confirmation received');
        }
      } catch (error) {
        failed.push({...row,next,error:error.message});
      }
      onProgress(++done);
    }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},worker));
  return failed;
}
