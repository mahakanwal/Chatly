import test from 'node:test';
import assert from 'node:assert/strict';
import { canForward,eligible,forwardBatch } from '../src/utils/forward.js';

test('forward only sent content to eligible recipients',()=>{
  const message={_id:'m',type:'text',text:'hi'};
  assert.ok(canForward(message));
  for(const key of ['viewOnce','deleted','failed','pending','uploading']) assert.ok(!canForward({...message,[key]:true}));
  assert.ok(!canForward({...message,type:'system'}));
  for(const type of ['audio','document','video','image']) assert.ok(canForward({...message,type,media:{url:'url'}}));
  const group={peer:{},group:{onlyAdminsCanSend:true}};
  assert.ok(!eligible(group));
  assert.ok(eligible({...group,isAdmin:true}));
  assert.ok(!eligible({peer:{},blockedByMe:true}));
});
test('multiple forwards deduplicate chats, create missing chats and retry only failures with same ID',async()=>{
  const source={conversationId:'a',messageId:'b'};
  const rows=Array.from({length:12},(_,i)=>({_id:i?'chat'+i:null,peer:{_id:'user'+i},clientId:'id'+i}));
  const sent=[];
  let active=0,peak=0;
  async function api(path,{body}) {
    if(path==='/conversations'){
      assert.equal(body.userId,'user0');
      return {conversation:{_id:'chat0'}};
    }
    assert.deepEqual(body.forwardFrom,source);
    assert.equal(body.accountId,'owner');
    assert.equal(body.text,undefined);
    sent.push(body.clientId);
    peak=Math.max(peak,++active);
    await Promise.resolve();
    active--;
    if(body.clientId==='id3' && sent.filter(x=>x==='id3').length===1)throw new Error('offline');
    return {message:{_id:'ok'}};
  }
  const progress=[];
  const failed=await forwardBatch(api,source,[...rows,rows[3]],'owner',n=>progress.push(n));
  assert.equal(sent.length,12);
  assert.equal(progress.at(-1),12);
  assert.ok(peak<=4);
  assert.deepEqual(failed.map(c=>c.clientId),['id3']);
  assert.deepEqual(await forwardBatch(api,source,failed,'owner',()=>{}),[]);
  assert.equal(sent.at(-1),'id3');
});
