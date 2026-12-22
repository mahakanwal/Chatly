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

async function fixture(t) {
  const me = new User(), other = new User();
  const chat = { _id:new Conversation()._id, participants:[me._id,other._id], admins:[], clearedAt:{} };
  const message = { _id:new Message()._id, conversation:chat._id, type:'text', text:'hello', sender:me._id, createdAt:new Date() };
  const events = [];
  const query = value => ({ select:() => ({ lean:async () => value }) });
  t.mock.method(realtime,'emitToUser',(id,event,data) => events.push({id,event,data}));
  t.mock.method(Conversation,'findOne', filter => {
    assert.equal(String(filter.participants),String(me._id));
    return query(chat.participants.includes(me._id) ? chat : null);
  });
  t.mock.method(User,'findById',() => query(other));
  t.mock.method(Message,'findOne',filter => {
    assert.equal(String(filter.conversation),String(chat._id));
    assert.equal(String(filter.deletedFor.$ne),String(me._id));
    assert.equal(filter.deletedForEveryone.$ne,true);
    assert.equal(filter.viewOnce.$ne,true);
    assert.equal(filter.type.$ne,'system');
    assert.equal(filter.createdAt?.$gt,chat.clearedAt[me._id]);
    return query(String(filter._id) === String(message._id) && !message.viewOnce && !message.deletedForEveryone &&
      !(message.createdAt <= filter.createdAt?.$gt) ? message : null);
  });
  t.mock.method(Conversation,'findOneAndUpdate',(filter,change) => {
    assert.equal(String(filter.participants),String(me._id));
    if (filter.pinnedMessage && filter.pinnedMessage !== chat.pinnedMessage) return query(null);
    chat.pinnedMessage = change.$set.pinnedMessage;
    return query(chat);
  });
  const app = express();
  app.use(express.json(),(req,res,next) => {req.user=me;next();},require('../src/routes/conversations'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/'+chat._id+'/pin';
  const patch=(pinned=true,messageId=message._id)=>fetch(url,{
    method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({messageId,pinned}),
  });
  const read=async()=> (await fetch(url)).json();
  return {me,other,chat,message,events,read,patch};
}

test('shared pin survives reload, signals both participants without content, and unpins',async t=>{
  const {chat,message,read,patch,events}=await fixture(t);
  assert.equal((await read()).pin,null);
  assert.equal((await patch()).status,200);
  assert.equal((await read()).pin.text,'hello');
  assert.equal(events.length,2);
  assert.deepEqual(events[0].data,{conversationId:String(chat._id)});
  assert.equal(events[0].event,'conversation:pin');
  chat.pinnedMessage = new Message()._id;
  assert.equal((await patch(false)).status,409);
  chat.pinnedMessage = message._id;
  assert.equal((await patch(false)).status,200);
  assert.equal((await read()).pin,null);
});

test('hidden or unrelated messages cannot be pinned or exposed',async t=>{
  const {me,other,chat,message,read,patch}=await fixture(t);
  assert.equal((await patch(true,'bad')).status,400);
  assert.equal((await patch(true,new Message()._id)).status,404);
  chat.pinnedMessage=message._id;
  for (const field of ['deletedForEveryone','viewOnce']) {
    message[field]=true;
    assert.equal((await read()).pin,null);
    assert.equal((await patch()).status,404);
    message[field]=false;
  }
  chat.clearedAt[me._id]=new Date(Date.now()+100);
  assert.equal((await read()).pin,null);
  assert.equal((await patch()).status,404);
  other.blocked=[me._id];
  assert.equal((await patch()).status,403);
});

test('ordinary group members can pin, restricted groups require admin, removed members denied',async t=>{
  const {me,chat,patch}=await fixture(t);
  chat.isGroup=true;
  assert.equal((await patch()).status,200);
  chat.onlyAdminsCanSend=true;
  assert.equal((await patch()).status,403);
  chat.admins=[me._id];
  assert.equal((await patch()).status,200);
  chat.participants=[];
  assert.equal((await patch()).status,404);
});
