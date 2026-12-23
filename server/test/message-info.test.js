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

const { serialize } = require('../src/services/messages');

async function fixture(t) {
  const [me,a,b,late] = ['Me','A','B','Later'].map(name=>new User({name}));
  const chat = { _id:new Conversation()._id, participants:[me._id,a._id,late._id], isGroup:true };
  const at = new Date('2026-01-03T03:24:00Z');
  const msg = { _id:new Message()._id, sender:me._id, createdAt:new Date(0),
    groupRecipients:[a._id,b._id], readBy:[{user:a._id,at}], deliveredTo:[a._id,b._id] };
  const query = value=>({select:()=>({lean:async()=>value})});
  t.mock.method(Conversation,'findOne',filter=>query(chat.participants.includes(filter.participants)?chat:null));
  t.mock.method(Message,'findOne',filter=>{
    assert.equal(filter.conversation,chat._id);
    assert.equal(filter.deletedForEveryone,false);
    assert.equal(filter.deletedFor.$ne,me._id);
    assert.equal(filter.type.$ne,'system');
    return query(filter.sender===msg.sender?msg:null);
  });
  t.mock.method(User,'find',()=>query([me,a,b,late]));
  const app=express();
  app.use((req,res,next)=>{req.user=me;next();},require('../src/routes/messages'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const get=()=>fetch('http://127.0.0.1:'+server.address().port+'/'+msg._id+'/info?conversationId='+chat._id);
  return {me,a,b,late,at,chat,msg,get};
}

test('group uses original recipients even after exits and joins, with individual read times',async t=>{
  const {msg,a,b,at,get}=await fixture(t);
  const result=await (await get()).json();
  assert.equal(result.legacy,false);
  assert.deepEqual(result.rows,[
    {id:a.id,name:'A',seenAt:at.toISOString(),delivered:true},
    {id:b.id,name:'B',seenAt:null,delivered:true}
  ]);
  delete msg.groupRecipients;
  assert.equal((await (await get()).json()).legacy,true);
});

test('only the sender with chat access can see info',async t=>{
  const {msg,chat,me,a,get}=await fixture(t);
  msg.sender=a._id;
  assert.equal((await get()).status,404);
  msg.sender=me._id;
  chat.participants=[];
  assert.equal((await get()).status,404);
});

test('private read times respect both settings and never expose suppressed receipts',async t=>{
  const {msg,me,a,chat,at,get}=await fixture(t);
  chat.isGroup=false;
  Object.assign(msg,{recipient:a._id,seenAt:at,deliveredAt:new Date(10),status:'seen'});
  const read=async()=>(await (await get()).json()).rows[0];
  assert.equal((await read()).seenAt,at.toISOString());
  assert.equal((await read()).deliveredAt,new Date(10).toISOString());
  me.readReceipts=false;
  assert.equal((await read()).seenAt,null);
  me.readReceipts=true;
  a.readReceipts=false;
  assert.equal((await read()).seenAt,null);
  a.readReceipts=true;
  msg.status='delivered';
  assert.equal((await read()).seenAt,null);
  assert.equal(serialize(msg).seenAt,undefined);
});

test('reading a direct message preserves its original delivery time and first read',async t=>{
  const {markSeen}=require('../src/socket');
  const me=new User(), other=new User(), chat=new Conversation({participants:[me._id,other._id]});
  const msg=new Message({sender:other._id,recipient:me._id});
  const query=value=>({select:()=>({lean:async()=>value})});
  t.mock.method(Conversation,'findOne',()=>query(chat));
  t.mock.method(Message,'find',()=>query([msg]));
  t.mock.method(User,'find',()=>query([me,other]));
  const update=t.mock.method(Message,'updateMany',async()=>({matchedCount:1}));
  await markSeen(me._id,chat._id);
  const [filter,pipeline]=update.mock.calls[0].arguments;
  assert.equal(filter.seenAt,null);
  const fields=pipeline[0].$set;
  assert.equal(fields.status,'seen');
  assert.ok(fields.seenAt instanceof Date);
  assert.deepEqual(fields.deliveredAt,{$ifNull:['$deliveredAt',fields.seenAt]});
});
