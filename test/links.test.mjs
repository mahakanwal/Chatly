import test from 'node:test';
import assert from 'node:assert/strict';
import {webInviteCode, chatlyInvite, parseInvite, linkParts, webAddress} from '../src/utils/links.js';
test('invite URL, app scheme and pasted codes resolve identically',()=>{
  for (const value of ['https://chatly-utce.onrender.com/join/abcDE01234?source=test','chatly://join/abcDE01234','abcDE01234'])
    assert.equal(parseInvite(value),'abcDE01234');
  assert.equal(parseInvite('chatly://join/abcDE01234/other'),undefined);
});
test('TikTok links are separated from punctuation and surrounding text',()=>{
  assert.deepEqual(linkParts('Watch https://vt.tiktok.com/Example/, www.example.com.'),['Watch ','https://vt.tiktok.com/Example/',', ','www.example.com','.']);
});

test('chat and caption links keep video IDs, query strings and original text',()=>{
  const video='https://www.tiktok.com/@creator/video/123456789?_t=a%2Fb&lang=en';
  const caption='Watch ('+video+').\nvt.tiktok.com/Z123/ and vm.tiktok.com/AB7/\u06d4';
  const parts=linkParts(caption);
  assert.equal(parts.join(''),caption);
  assert.deepEqual(parts.filter((_,i)=>i%2).map(webAddress),[
    video,'https://vt.tiktok.com/Z123/','https://vm.tiktok.com/AB7/'
  ]);
});
test('ordinary text, email and non-web schemes stay plain',()=>{
  const text='hello user@tiktok.com javascript:alert(1) file:///test https://';
  assert.deepEqual(linkParts(text),[text]);
  assert.equal(webAddress('www.example.com'),'https://www.example.com');
  assert.deepEqual(linkParts('See https://example.org/a(b).'),['See ','https://example.org/a(b)','.']);
});

test('only Chatly deep links and our own web invites open inside Chatly',()=>{
  const base='https://chatly-utce.onrender.com';
  for(const code of ['Ctest123456','Gtest123456','Mtest123456']){
    assert.equal(chatlyInvite('chatly://join/'+code,base),code);
    const link=linkParts('Join '+base+'/join/'+code+'?manual=1.')[1];
    assert.equal(chatlyInvite(link,base),code);
  }
  for(const url of ['https://example.com/join/Ctest123456',base+'.example.com/join/Ctest123456',
    base+'/join/not',base+'/join/Ctest123456/more','https://vt.tiktok.com/ABC/','Ctest123456',null]){
    assert.equal(chatlyInvite(url,base),undefined);
  }
});

test('desktop invite handoff reads only Chatly invite fragments',()=>{
  assert.equal(webInviteCode('#invite=Ctest123456'),'Ctest123456');
  for(const bad of ['#invite=https://example.com','#invite=Gtest123456/extra','#invite=X123456789','']){
    assert.equal(webInviteCode(bad),undefined);
  }
});
