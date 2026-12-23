const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
Object.assign(process.env, {
  NODE_ENV:'test', RENDER:'false', OTP_PROVIDER:'disabled', MAIL_PROVIDER:'log',
  MONGODB_URI:'test-only', JWT_SECRET:'test-only', AI_API_KEY:'test-only',
  CLOUDINARY_CLOUD_NAME:'test-only', CLOUDINARY_API_KEY:'test-only', CLOUDINARY_API_SECRET:'test-only',
});
const Channel = require('../src/models/Channel');
const {landing} = require('../src/routes/invites');
const {expo} = require('../../app.json');

test('channel invites target the configured Android package with a non-looping manual fallback',async t=>{
  const code='Ctest123456';
  t.mock.method(Channel,'findOne',async()=>({name:'Trading <community>'}));
  const app=express();
  app.get('/join/:code',landing);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const page=async(path,agent='Android')=>(await fetch('http://127.0.0.1:'+server.address().port+'/join/'+path,
    {headers:{'user-agent':agent}})).text();
  const desktop=await page(code,'Windows NT 10.0');
  assert.ok(desktop.includes('Open in Chatly Web'));
  assert.ok(desktop.includes('/#invite='+code));
  assert.ok(desktop.includes('data:image/png;base64,'));
  assert.ok(!desktop.includes('chatly://join/'));
  const html=await page(code);
  assert.ok(html.includes('Trading &lt;community&gt;'));
  assert.ok(html.includes('intent://join/'+code+'#Intent;scheme='+expo.scheme+';package='+expo.android.package+';'));
  assert.ok(decodeURIComponent(html).includes('/join/'+code+'?manual=1;end'));
  for(const other of [await page(code+'?manual=1'),await page(code,'iPhone')]){
    assert.ok(other.includes(expo.scheme+'://join/'+code));
    assert.ok(!other.includes('intent://'));
    assert.ok(other.includes('Copy invite code'));
  }
  assert.ok(!(await page('invalid')).includes('id="launch"'));
});
