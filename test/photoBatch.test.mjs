import test from 'node:test';
import assert from 'node:assert/strict';
import { submitPhotos } from '../src/utils/photoBatch.js';
import { createOutbox } from '../src/utils/outbox.js';

const photo = async index => ({ result:index === 2 ? null : { width:100 + index }, caption:' caption ' + index + ' ' });

test('independent captions, edits and untouched originals survive removal and retry', async () => {
  const selected = [0,2,3];
  const sent = [];
  let fail = true;
  async function submit(result, caption, saveOnly, index) {
    assert.equal(saveOnly,false);
    if (index === 2 && fail) return false;
    sent.push([index,caption,result?.width]);
    return true;
  }
  const failed = await submitPhotos(selected,photo,submit);
  assert.equal(failed,2);
  fail = false;
  assert.equal(await submitPhotos(selected.slice(selected.indexOf(failed)),photo,submit),null);
  assert.deepEqual(sent,[[0,'caption 0',100],[2,'caption 2',undefined],[3,'caption 3',103]]);
});

test('a failed edit export never sends the unedited file', async () => {
  const sent = [];
  const failed = await submitPhotos([0,1,2], i => {
    if (i === 1) throw new Error('decode');
    return photo(i);
  }, async (_,caption) => {sent.push(caption);return true;});
  assert.equal(failed,1);
  assert.deepEqual(sent,['caption 0']);
});

test('chat queues photos immediately but uploads them in order within a conversation', async () => {
  const uploads = [], deliveries = [];
  let release;
  const hold = new Promise(resolve => {release=resolve;});
  const outbox = createOutbox({
    userId:'me', isCurrent:()=>true, reportError:assert.fail,
    storage:{load:async()=>[],save:async m=>m,saveUpload:async()=>{},remove:async()=>{}},
    uploadFile:async (_,file)=>{
      uploads.push(file.uri);
      if (file.uri === 'a') await hold;
      return {media:{url:file.uri},type:'image'};
    },
    api:async (_, {body}) => {
      deliveries.push(body.text);
      return {message:{_id:body.clientId}};
    },
  });
  for (const id of ['a','b','c']) {
    assert.ok(await outbox.enqueue({clientId:id,sender:'me',conversation:id==='c'?'other':'chat',
      type:'image',text:id,file:{kind:'image',uri:id}}));
  }
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(uploads,['a','c']);
  release();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(deliveries,['c','a','b']);
  assert.equal(outbox.snapshot().length,0);
});
