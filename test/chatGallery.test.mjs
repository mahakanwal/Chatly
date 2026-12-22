import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePhotos, viewerParams, swipeStep } from '../src/utils/chatGallery.js';

const photo = (id, props = {}) => ({
  _id:String(id), conversation:'chat', type:'image', media:{url:'image-' + id},
  createdAt:new Date(id * 1000).toISOString(), ...props,
});

test('viewer starts at tapped photo and merges older pages by message ID', () => {
  const params = viewerParams(photo(4), [photo(5), photo(4), photo(3)], 'chat');
  assert.equal(params.selectedId,'4');
  const list = mergePhotos(params.photos,[photo(3),photo(1),photo(2)],'chat');
  assert.deepEqual(list.map(p=>p.id),['1','2','3','4','5']);
  assert.equal(list.findIndex(p=>p.id===params.selectedId),3);
});

test('gallery excludes unavailable photos, other chats, videos and view-once content', () => {
  const messages = [{deleted:true},{pending:true},{failed:true},{viewOnce:true},{conversation:'another'},
    {media:null},{type:'video'},{type:'text'}].map((props,i)=>photo(i,props));
  assert.deepEqual(mergePhotos([],messages,'chat'),[]);
  for (const message of messages) assert.equal(viewerParams(message,[photo(9)],'chat').photos,undefined);
});

test('different messages with the same photo and timestamp keep a stable order', () => {
  const list = mergePhotos([], [photo(1,{_id:'b'}),photo(1,{_id:'a'})],'chat');
  assert.deepEqual(list.map(p=>p.id),['a','b']);
});

test('left swipe advances, right swipe returns, taps and vertical drags stay put', () => {
  assert.equal(swipeStep(-100,10,500,360),1);
  assert.equal(swipeStep(100,0,500,360),-1);
  assert.equal(swipeStep(-35,0,45,360),1);
  assert.equal(swipeStep(35,0,500,360),0);
  assert.equal(swipeStep(10,0,10,360),0);
  assert.equal(swipeStep(-150,180,100,360),0);
});
