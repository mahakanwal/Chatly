import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInvite, linkParts} from '../src/utils/links.js';
test('invite URL, app scheme and pasted codes resolve identically',()=>{
  for (const value of ['https://chatly-utce.onrender.com/join/abcDE01234?source=test','chatly://join/abcDE01234','abcDE01234'])
    assert.equal(parseInvite(value),'abcDE01234');
  assert.equal(parseInvite('chatly://join/abcDE01234/other'),undefined);
});
test('TikTok links are separated from punctuation and surrounding text',()=>{
  assert.deepEqual(linkParts('Watch https://vt.tiktok.com/Example/, www.example.com.'),['Watch ','https://vt.tiktok.com/Example/',', ','www.example.com','.']);
});
