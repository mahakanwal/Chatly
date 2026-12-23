import test from 'node:test';
import assert from 'node:assert/strict';
import {canForward,forwardBatch} from '../src/utils/forward.js';
import {selectedMessages,deleteBatch,applyDeletions,canDeleteForEveryone,DELETE_WINDOW_MS} from '../src/utils/selection.js';

const now=Date.now();
const msg=_id=>({_id,type:'text',text:'hello',sender:'me',createdAt:new Date(now-1000).toISOString()});
const history=['third','second','first'].map(msg);

test('selection uses chat order and ignores missing, pending and system messages',()=>{
  const ids=new Set(['second','third','missing','first','pending','system']);
  const rows=selectedMessages([...history,{...msg('pending'),pending:true},{...msg('system'),type:'system'}],ids);
  assert.deepEqual(rows.map(m=>m._id),['first','second','third']);
  assert.equal(history[0]._id,'third');
  assert.ok(![...rows,{...msg('private'),viewOnce:true}].every(canForward));
});

test('delete for everyone requires all selected messages to be eligible',()=>{
  assert.ok(canDeleteForEveryone(history,'me',false,now));
  for(const field of [{sender:'other'},{deleted:true},{createdAt:new Date(now-DELETE_WINDOW_MS).toISOString()}]){
    assert.ok(!canDeleteForEveryone([...history,{...msg('extra'),...field}],'me',false,now));
  }
  assert.ok(!canDeleteForEveryone(history,'me',true,now));
  assert.ok(!canDeleteForEveryone([],'me',false,now));
});

test('partial delete keeps failures, clears deleted content and leaves other messages untouched',async()=>{
  for(const scope of ['me','everyone']){
    const api=async(path,opts)=>{
      assert.equal(opts.method,'DELETE');
      assert.ok(path.endsWith('?scope='+scope));
      if(path.includes('second'))throw Error('failure');
    };
    const {deleted,failed}=await deleteBatch(api,history,scope);
    assert.deepEqual([...failed],['second']);
    const updated=applyDeletions(history,deleted,scope);
    if(scope==='me')assert.deepEqual(updated,[history[1]]);
    else {
      assert.equal(updated[1],history[1]);
      for(const i of [0,2]){
        assert.equal(updated[i].deleted,true);
        assert.equal(updated[i].text,'');
        assert.equal(updated[i].media,null);
      }
    }
  }
});

test('multi-forward keeps each destination ordered and retries from the failed message only',async()=>{
  const sources=history.slice().reverse().map(m=>({conversationId:'src',messageId:m._id}));
  const dest=['a','b'].map(id=>({_id:id,peer:{_id:id},clientId:id}));
  const sent={a:[],b:[]};
  async function api(path,{body}){
    const id=path.split('/')[2];
    sent[id].push([body.forwardFrom.messageId,body.clientId]);
    if(id==='a' && sent.a.length===2)throw Error('response lost');
    return {message:{_id:'ok'}};
  }
  const retry=await forwardBatch(api,sources,dest,'me',()=>{});
  assert.equal(retry.length,1);
  assert.equal(retry[0].next,1);
  assert.deepEqual(await forwardBatch(api,sources,retry,'me',()=>{}),[]);
  assert.deepEqual(sent.a,[['first','a'],['second','a_1'],['second','a_1'],['third','a_2']]);
  assert.deepEqual(sent.b,[['first','b'],['second','b_1'],['third','b_2']]);
});
