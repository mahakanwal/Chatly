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


const { serialize } = require('../src/services/messages');
const me = new User({name:'Alice'}), peer = new User({name:'Bob'});
const id = new Conversation()._id;
const message = { _id:new Message()._id, conversation:id, sender:peer._id, type:'text',
  text:'hello', createdAt:new Date(), starredBy:[me._id] };
const query = value => ({
  select(){return this;}, sort(){return this;}, limit(){return this;}, lean:async()=>value,
});

async function fixture(t) {
  const app=express();
  const events=[];
  t.mock.method(realtime,'emitToUser',(uid,event,data)=>events.push({uid,event,data}));
  app.use(express.json(),(req,res,next)=>{req.user=me;next();});
  app.use('/messages',require('../src/routes/messages'));
  app.use('/conversations',require('../src/routes/conversations'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  return {events, request:(path,method='GET',body)=>fetch(url+path,{
    method, headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  })};
}

test('star is personal and absent from shared socket serialization',()=>{
  assert.equal(serialize(message,me._id).starred,true);
  assert.equal(serialize(message,peer._id).starred,false);
  assert.equal(serialize(message).starred,undefined);
  assert.equal(serialize(message,me._id).starredBy,undefined);
  assert.equal(serialize({...message,deletedForEveryone:true},me._id).starred,false);
});

test('star and unstar require membership, visibility and an ordinary message',async t=>{
  const {request,events}=await fixture(t);
  let member=false;
  const updates=[];
  t.mock.method(Conversation,'findOne',filter=>{
    assert.equal(filter.participants,me._id);
    return query(member?{_id:id}:null);
  });
  t.mock.method(Message,'updateOne',async(filter,update)=>{
    assert.equal(filter.deletedFor.$ne,me._id);
    assert.equal(filter.conversation,id);
    assert.equal(filter.viewOnce.$ne,true);
    assert.equal(filter.deletedForEveryone,false);
    assert.equal(filter.type.$ne,'system');
    updates.push(update);
    return {matchedCount:1};
  });
  const change=starred=>request('/messages/'+message._id+'/star','PATCH',{conversationId:id,starred});
  assert.equal((await change(true)).status,404);
  member=true;
  assert.equal((await change('true')).status,400);
  assert.equal((await change(true)).status,200);
  assert.equal((await change(false)).status,200);
  assert.deepEqual(updates,[{$addToSet:{starredBy:me._id}},{$pull:{starredBy:me._id}}]);
  assert.equal(events.length,2);
  assert.ok(events.every(e=>e.uid===me._id&&e.event==='message:starred'));
});

test('all chats and per-chat lists exclude inaccessible or pre-join history',async t=>{
  const {request}=await fixture(t);
  t.mock.method(Message,'find',filter=>{
    assert.equal(filter.starredBy,me._id);
    assert.equal(filter.deletedFor.$ne,me._id);
    return query([message,{...message,createdAt:new Date(0)},{...message,conversation:new Conversation()._id}]);
  });
  t.mock.method(Conversation,'find',filter=>{
    assert.equal(filter.participants,me._id);
    return query([{_id:id,participants:[me._id,peer._id],clearedAt:{[me._id]:new Date(1)}}]);
  });
  t.mock.method(User,'find',()=>query([peer]));
  for(const suffix of ['', '?conversationId='+id]){
    const data=await (await request('/messages/starred'+suffix)).json();
    assert.equal(data.messages.length,1);
    assert.equal(data.messages[0].chatName,'Bob');
    assert.equal(data.messages[0].starred,true);
  }
});

test('clear keeps stars by default, explicit removal advances only my cutoff and pulls only my stars',async t=>{
  const {request}=await fixture(t);
  const cutoff=new Date(100);
  const chat={_id:id,clearedAt:new Map([[String(me._id),cutoff]]),save:async()=>{}};
  t.mock.method(Conversation,'findOne',async()=>chat);
  t.mock.method(Message,'exists',async filter=>filter.starredBy===me._id);
  const updates=[];
  t.mock.method(Message,'updateMany',async(filter,update)=>updates.push({filter,update}));
  const path='/conversations/'+id+'/messages';
  assert.equal((await request(path,'DELETE')).status,200);
  assert.equal(chat.clearedAt.get(String(me._id)),cutoff);
  assert.equal(updates[0].filter.createdAt.$gt,cutoff);
  assert.equal(updates[0].filter.$or[0].starredBy.$ne,me._id);
  assert.equal(updates[0].update.$addToSet.deletedFor,me._id);
  updates.length=0;
  assert.equal((await request(path+'?deleteStarred=true','DELETE')).status,200);
  assert.ok(chat.clearedAt.get(String(me._id))>cutoff);
  assert.equal(updates[0].update.$pull.starredBy,me._id);
  assert.equal(updates[0].filter.conversation,id);
});
