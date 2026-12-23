const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
Object.assign(process.env, {
  NODE_ENV:'test', RENDER:'false', OTP_PROVIDER:'disabled', MAIL_PROVIDER:'log',
  MONGODB_URI:'test-only', JWT_SECRET:'test-only', AI_API_KEY:'test-only',
  CLOUDINARY_CLOUD_NAME:'test-only', CLOUDINARY_API_KEY:'test-only', CLOUDINARY_API_SECRET:'test-only',
});
const User = require('../src/models/User');
const Conversation = require('../src/models/Conversation');
const Message = require('../src/models/Message');
const realtime = require('../src/realtime');

const ChannelPost = require('../src/models/ChannelPost');
const Community = require('../src/models/Community');
const { audience } = require('../src/services/audience');

test('linked members are deduplicated and exits are respected',()=>{
  const group = {participants:['1','2','3']};
  const com = {groups:[group],members:['1'],admins:['4'],excluded:['2']};
  assert.deepEqual(audience(com),['1','3','4']);
  group.participants.pop();
  assert.deepEqual(audience(com),['1','4']);
});
test('both timed messages and statuses have TTL indexes',()=>{
  for (const model of [Message,ChannelPost])
    assert.ok(model.schema.indexes().some(([key,opts])=>key.expiresAt && opts.expireAfterSeconds===0));
});
test('only admins publish, linked members can record a view, expired posts deny access',async t=>{
  const me = new User(), admin = new User();
  const com = new Community({admins:[admin._id]});
  const group = {participants:[me._id],admins:[admin._id],_id:new Conversation()._id};
  const post = new ChannelPost({scope:'community',channel:com._id,author:admin._id});
  t.mock.method(Community,'findById',()=>({populate:async()=>({_id:com._id,admins:com.admins,groups:[group]})}));
  t.mock.method(Conversation,'findOne',async()=>group);
  t.mock.method(ChannelPost,'findById',async()=>post);
  t.mock.method(ChannelPost,'updateOne',async(filter,update)=>post.seenBy.addToSet(update.$addToSet.seenBy));
  t.mock.method(ChannelPost,'create',async fields=>({...fields,_id:post._id,seenBy:[],populate:async()=>{}}));
  t.mock.method(realtime,'emitToUser',()=>{});
  const app = express();
  app.use(express.json(),(req,res,next)=>{req.user=me;next();},require('../src/routes/channels'));
  const server = app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const request=(path,method='POST')=>fetch('http://127.0.0.1:'+server.address().port+'/'+path,{
    method,headers:{'Content-Type':'application/json'},body:method==='POST'?JSON.stringify({text:'hello'}):undefined});
  assert.equal((await request(com._id+'/posts?scope=community')).status,403);
  const path='posts/'+post._id;
  assert.equal((await request(path+'/viewers','GET')).status,404);
  for(let i=0;i<2;i++) assert.equal((await request(path+'/seen')).status,200);
  assert.equal(post.seenBy.length,1);
  group.participants=[];
  assert.equal((await request(path+'/seen')).status,404);
  group.participants=[me._id];
  post.expiresAt=new Date(0);
  assert.equal((await request(path+'/seen')).status,404);
  const status=group._id+'/posts?scope=group&status=true';
  assert.equal((await request(status)).status,403);
  group.admins.push(me._id);
  const response=await request(status);
  assert.equal(response.status,201);
  assert.ok(Math.abs(Date.parse((await response.json()).post.expiresAt)-Date.now()-86400000)<5000);
});

test('all changed routers load at server startup',()=>{
  for (const name of ['groups','invites','channels','communities','messages','conversations']) {
    const route = require('../src/routes/'+name);
    assert.equal(typeof (route.router || route),'function');
  }
});
