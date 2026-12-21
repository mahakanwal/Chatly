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
 $('#scene').textContent=names[current];
 all('#dots button').forEach((b,i)=>b.classList.toggle('on',i===current));
 if(!current)conversation();
 else{
 display.innerHTML='<div class="phoneTitle">'+(current===3?'Overview':names[current])+'</div>';
 if(current===3){
 display.insertAdjacentHTML('beforeend','<div class="mini"><small>Sample owner dashboard</small><div class="metrics">'+['Total users|1,248','Online now|186','New today|32','Open reports|7'].map(s=>'<div>'+s.split('|')[0]+'<b>'+s.split('|')[1]+'</b></div>').join('')+'</div><article>User activity<svg viewBox="0 0 240 110"><path d="M0 94Q20 42 55 62T118 42T174 33T239 9" fill="none" stroke="#fa554c" stroke-width="4"/></svg><small>Active senders · Last 7 days</small></article><article>Needs review<p>Repeated messages · 2</p><p>Suspicious links · 1</p></article></div>');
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
 if(item.closest('.cards')){show.classList.add('active');focusTour()}
});
$('#prev').onclick=()=>render(current-1);
$('#next').onclick=()=>render(current+1);
$('#try').onclick=()=>{
 person=0;render(0);show.classList.add('active');focusTour();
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
