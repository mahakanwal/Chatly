const $=s=>document.querySelector(s), all=s=>document.querySelectorAll(s);
const display=$('#screen'),show=$('#show'),device=$('#device');
const names=['Conversation','Chats','Calls','Dashboard'];
let current=0, color='Coral', person=0;
const icon=name=>'<i data-i="'+name+'"></i>';
const contacts=['Sara Khan','Weekend crew','Ali Raza','Design team','Noor Ahmed','Omar Malik'];
const history=contacts.map((name,k)=>k?[['Hi! Ready for the weekend?',false],['Yes! See you at 9.',true]]:[]);
const avatar=k=>k===0?'<img src="sara.webp" alt="">':'<div class="avatar">'+([1,3].includes(k)?icon('users'):contacts[k][0])+'</div>';
function icons(){all('i[data-i]').forEach(i=>i.style.setProperty('--icon','url("./icons/'+i.dataset.i+'.svg")'))}
function bubble(text,mine){
 const el=document.createElement('div');
 el.className='bubble'+(mine?' me':'');
 el.textContent=text;
 const stamp=document.createElement('small');
 stamp.innerHTML='9:41 AM'+(mine?icon('check-check'):'');
 el.append(stamp);
 $('.thread').append(el);
}
function conversation(){
 display.innerHTML='<div class="bar"><button data-page="1" aria-label="Chats">'+icon('chevron-left')+'</button>'+avatar(person)+'<div class="who">'+contacts[person]+'<small>Online</small></div><button data-page="2" aria-label="Video call history">'+icon('video')+'</button><button data-page="2" aria-label="Call history">'+icon('phone')+'</button></div><div class="thread"><time>Today</time></div><form class="type">'+icon('smile')+'<input autocomplete="off" placeholder="Type a message" maxlength="100" aria-label="Sample message"><button aria-label="Send demo message">'+icon('send')+'</button></form>';
 if(person===0){
 bubble('Found our weekend spot! 🏕️',false);
 const photo=document.createElement('div');
 photo.className='bubble photo';
 photo.innerHTML='<button aria-label="Expand photo"><img src="lake.webp" alt="Campsite at sunset"></button><div>Look at this view 😍</div>';
 $('.thread').append(photo);
 photo.querySelector('button').onclick=()=>$('dialog').showModal();
 bubble('Okay, I’m packing already!',true);
 bubble('See you at 7? ☀️',false);
 }
 openPerson=person;$('.type input').value=drafts[person]||'';
 $('.type input').onfocus=()=>{$('#hint').hidden=true};
 const thread=$('.thread');
 for(const entry of history[person])bubble(...entry);
 if(history[person].length)thread.scrollTop=thread.scrollHeight;
 $('.type').onsubmit=e=>{
 e.preventDefault();
 const input=$('.type input'),text=input.value.trim();
 if(!text)return;
 history[person].push([text,true]);bubble(text,true);icons();input.value='';thread.scrollTop=thread.scrollHeight;
 };
}
const drafts = {};
let openPerson=0;
function render(index){
 if($('.type input'))drafts[openPerson]=$('.type input').value;
 current=(index+4)%4;
 $('#hint').hidden=current!==0 || history[person].length>0;
 $('#scene').textContent=names[current];
 all('#dots button').forEach((b,i)=>b.classList.toggle('on',i===current));
 if(!current)conversation();
 else{
 display.innerHTML='<div class="phoneTitle">'+(current===3?'Overview':names[current])+'</div>';
 if(current===3){
 dashboard();
 }else contacts.forEach((name,k)=>{
 const b=document.createElement('button');b.className='person';
 b.innerHTML=avatar(k)+'<span class="who">'+name+'<small>'+(current===1?['See you at 7?','Meera sent a photo','See you at 9.','New logo is ready!','Thank you ✨','Voice message'][k]:['Incoming call','Outgoing call','Missed call'][k%3])+'</small></span>'+(current===1?'<small>'+(9-k)+':24 AM</small>':icon(k%2?'phone':'video'));
 b.onclick=()=>{person=k;render(0)};display.append(b);
 });
 display.insertAdjacentHTML('beforeend','<div class="tabs">'+['messages-square','phone','chart-no-axes-combined'].map((i,k)=>'<button data-page="'+(k+1)+'" aria-label="'+names[k+1]+'" class="'+(current===k+1?'on':'')+'">'+icon(i)+'</button>').join('')+'</div>');
 }
 icons();
}
names.forEach((name,i)=>{const b=document.createElement('button');b.setAttribute('aria-label',name);b.dataset.page=i;$('#dots').append(b)});
document.addEventListener('click',e=>{
 const item=e.target.closest('[data-page]');if(!item)return;
 render(+item.dataset.page);
 if(item.closest('.cards,.steps')){show.classList.add('active');show.scrollIntoView({block:'center'})}
});
$('#prev').onclick=()=>render(current-1);
$('#next').onclick=()=>render(current+1);
$('#try').onclick=()=>{
 person=0;render(0);show.classList.add('active');show.scrollIntoView({block:'center'});
 $('.type input').focus({preventScroll:true});
};
$('.stage').onpointermove=e=>{
 if(e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 const rect=$('.stage').getBoundingClientRect();
 device.style.setProperty('--ry',-14+20*((e.clientX-rect.left)/rect.width-.5)+'deg');
 device.style.setProperty('--rx',4-14*((e.clientY-rect.top)/rect.height-.5)+'deg');
};
$('.stage').onpointerleave=()=>{device.style.removeProperty('--rx');device.style.removeProperty('--ry');show.classList.remove('active')};
let start;
device.ontouchstart=e=>start=e.touches[0].clientX;
device.ontouchend=e=>{const diff=start-e.changedTouches[0].clientX;if(Math.abs(diff)>65&&e.target.tagName!=='INPUT')render(current+Math.sign(diff))};
function brand(){
 const name=$('#name').value.trim()||'Chatly';$('#word').textContent=name;
 all('.contact').forEach(a=>{
 const msg=a.closest('#custom')?'I would like a quote for '+name+' in '+color+'.':'I would like a Chatly demo and pricing details.';
 a.href='https://wa.me/923194743468?text='+encodeURIComponent('Hi! '+msg);
 a.target='_blank';a.rel='noopener noreferrer';
 });
}
$('#name').oninput=brand;
for(const [name,hex] of Object.entries({Coral:'#ef433b',Indigo:'#564eea',Ocean:'#007d9e',Emerald:'#078568',Plum:'#a93880'})){
 const b=document.createElement('button');b.style.setProperty('--swatch',hex);b.setAttribute('aria-label',name);
 b.onclick=()=>{color=name;$('.custom').style.setProperty('--accent',hex);all('#colors button').forEach(el=>el.setAttribute('aria-pressed',el===b));brand()};
 $('#colors').append(b);
}
$('#colors button').click();render(0);

function dashboard(){
 display.innerHTML=`<div class="overview">
 <div class="admin-head"><img src="chatly.png?v=07" alt="">Chatly <small>ADMIN</small><span>Sample data</span></div>
 <div class="admin-title">Overview</div>
 <div class="metrics"></div>
 <div class="activity"><div class="period">User activity <span>Last 7 days</span></div>
 <div class="toggle"><button>Active senders</button><button>New accounts</button></div>
 <svg viewBox="0 0 268 124" role="img"></svg></div>
 <div class="review">Needs review <span>7 reports</span></div></div>`;
 for(const [title,count,symbol] of [['Total users','1,248','users'],['Online now','186','signal'],['New today','32','plus'],['Open reports','7','shield-check']]){
  $('.metrics').insertAdjacentHTML('beforeend','<div>'+icon(symbol)+title+'<strong>'+count+'</strong></div>');
 }
 const chart=$('.activity svg');
 function plot(index){
  const values=index?[8,13,10,19,25,22,32]:[170,215,194,281,320,171,210];
  const max=index?40:400;
  const y=v=>102-92*v/max;
  let line='M32 '+y(values[0]);
  let grid='';
  for(let i=0;i<=4;i++){
   const top=10+i*23;
   grid+='<text x="0" y="'+(top+3)+'">'+max*(4-i)/4+'</text><path stroke="#303640" d="M32 '+top+'h224"/>';
  }
  values.forEach((v,i)=>{
   const x=32+i*37;
   if(i)line+=' C'+(x-19)+' '+y(values[i-1])+' '+(x-18)+' '+y(v)+' '+x+' '+y(v);
   grid+='<text text-anchor="middle" x="'+x+'" y="119">'+['Thu','Fri','Sat','Sun','Mon','Tue','Wed'][i]+'</text>';
  });
  chart.innerHTML=`<defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#ff534a" stop-opacity=".48"/><stop offset="1" stop-color="#ff534a" stop-opacity=".01"/></linearGradient></defs>
  ${grid}<path fill="url(#area)" d="${line} V102 H32Z"/><path stroke="#ff655d" stroke-width="3" fill="none" d="${line}"/><circle cx="254" cy="${y(values[6])}" r="4" fill="#ff655d"/>`;
  all('.toggle button').forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
  chart.setAttribute('aria-label',(index?'New accounts':'Active senders')+' over seven days: '+values.join(', '));
 }
 all('.toggle button').forEach((b,i)=>b.onclick=()=>plot(i));
 plot(0);
}

$('#hint').onclick=$('#write').onclick=()=>$('#try').click();
$('#picture').onclick=()=>{
 person=0;
 render(0);
 show.scrollIntoView({block:'center',behavior:'instant'});
 $('.photo button').click();
};
all('.offer').forEach(link=>{
 link.href='https://wa.me/923194743468?text='+encodeURIComponent('Hi! I’d like to discuss '+link.dataset.interest+' for Chatly. Could you share pricing and next steps?');
 link.target='_blank';
 link.rel='noopener noreferrer';
});
