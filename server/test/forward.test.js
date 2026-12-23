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

test('forward requires visible source and destination access and copies only allowed fields',async t=>{
  const me=new User(), original=new Conversation(), target=new Conversation({isGroup:true});
  const message=new Message({text:'caption',type:'image',media:{url:'https://res.cloudinary.com/example/photo.jpg'}});
  const source={conversationId:original.id,messageId:message.id};
  const query=value=>({select:()=>({lean:async()=>value})});
  let access=true,visible=true;
  const actions=[];
  t.mock.method(Conversation,'findOne',filter=>{
    assert.equal(filter.participants,me._id);
    return query(filter._id===original.id?(access?original:null):target);
  });
  t.mock.method(Message,'findOne',filter=>{
    assert.equal(filter._id,message.id);
    assert.equal(filter.conversation,original._id);
    assert.equal(filter.deletedFor.$ne,me._id);
    assert.equal(filter.viewOnce.$ne,true);
    assert.equal(filter.deletedForEveryone,false);
    assert.equal(filter.type.$ne,'system');
    return query(visible?message:null);
  });
  t.mock.method(require('../src/services/messages'),'createGroupMessage',async options=>{
    actions.push(options);
    return {created:true,message:{_id:message.id}};
  });
  const app=express();
  app.use(express.json(),(req,res,next)=>{req.user=me;next();},require('../src/routes/conversations'));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await new Promise(resolve=>server.once('listening',resolve));
  const send=()=>fetch('http://127.0.0.1:'+server.address().port+'/'+target.id+'/messages',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({forwardFrom:source,text:'edited',replyTo:message.id,clientId:'test',viewOnce:true})
  });
  access=false;
  assert.equal((await send()).status,404);
  access=true;visible=false;
  assert.equal((await send()).status,404);
  visible=true;target.onlyAdminsCanSend=true;
  assert.equal((await send()).status,403);
  target.onlyAdminsCanSend=false;
  assert.equal((await send()).status,201);
  assert.equal(actions.length,1);
  const [action]=actions;
  assert.equal(action.text,'caption');
  assert.equal(action.media.url,message.media.url);
  assert.equal(action.forwarded,true);
  assert.equal(action.replyTo,null);
  assert.equal(action.viewOnce,false);
});
