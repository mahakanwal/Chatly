'use strict';
let span = 7, field = 'active', series = [];
const icons = {
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5L19 19 M19 5l-1.5 1.5 M6.5 17.5L5 19',
  moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',
  exit:'M10 4H4v16h6 M9 12h12 M16 7l5 5-5 5',
  refresh:'M20 10A8.5 8.5 0 1 0 19 17 M20 4v6h-6',
  home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bell:'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3z M10 20q2 3 4 0',
  history:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l3 2',
  people: 'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M17 4a3.5 3.5 0 0 1 0 7 M18 14q4 1 3 6',
  online: 'M2 12h5l3-8 4 16 3-8h5',
  join: 'M16 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M19 7v6 M16 10h6',
  flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
  warn: 'M10 4Q12 1 14 4L22 18Q23 21 20 21H4Q1 21 2 18Z M12 9v5 M12 17v.2',
  chat: 'M21 11a9 9 0 0 1-13 8l-5 2 1-6A9 9 0 1 1 21 11Z M8 10h8 M8 14h5',
  image: 'M3 3h18v18H3z M3 17l6-6 4 4 4-4 4 4 M16 7h.2',
  call: 'M4 3h5l2 5-3 2q2 4 6 6l2-3 5 2v5Q4 22 4 3Z',
};
function icon(parent, key) {
  const host = add(parent, 'span', null, 'icon ' + key);
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',icons[key]);
  svg.append(path);
  host.append(svg);
}
function clearChart() {
  chart?.destroy();
  chart = null;
  series = [];
}
function drawSeries() {
  chart?.destroy();
  chart = null;
  const days = series.slice(-span);
  const values = days.map(day => day[field]);
  const label = field === 'active' ? 'Active senders' : 'New accounts';
  const color = name => getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();
  const accent = color('red');
  $('#metric').textContent = 'User activity';
  $('#plot').setAttribute('aria-label', label + ' over ' + span + ' days. Daily values below.');
  $('#period').textContent = 'Daily values · UTC';
  $('#daily').replaceChildren();
  for (const d of days.slice().reverse()) {
    const line = add($('#daily'),'div',null,'row');
    add(line,'span',d.date);
    add(line,'span',d.active + ' active · ' + d.joins + ' new');
  }
  for (const b of document.querySelectorAll('.switch button')) b.setAttribute('aria-pressed', String(field === b.dataset.key));
  if (!window.Chart) { $('#values').open = true; return; }
  const fmt = (s, opts) => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US',{...opts,timeZone:'UTC'});
  chart = new Chart($('#plot'), {
    type:'line',
    data:{labels:days.map(d=>fmt(d.date,span===7?{weekday:'short'}:{month:'short',day:'numeric'})),
      datasets:[{label,data:values,borderColor:accent,borderWidth:2.7,cubicInterpolationMode:'monotone',
        fill:true,pointRadius:ctx=>ctx.dataIndex===days.length-1?4:0,pointHoverRadius:5,pointBackgroundColor:accent,pointBorderWidth:0,
        backgroundColor:({chart:c})=>{
          const area=c.chartArea;
          if(!area) return 'transparent';
          const gradient=c.ctx.createLinearGradient(0,area.top,0,area.bottom);
          gradient.addColorStop(0,accent+'88');
          gradient.addColorStop(1,accent+'02');
          return gradient;
        }}]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,layout:{padding:{top:6,right:5}},
      interaction:{intersect:false,mode:'index'},
      plugins:{legend:{display:false},tooltip:{displayColors:false,padding:12,callbacks:{
        title:items=>fmt(days[items[0].dataIndex].date,{weekday:'short',month:'short',day:'numeric'})
      }}},
      scales:{x:{border:{display:false},grid:{display:false},ticks:{color:color('sub'),maxRotation:0,maxTicksLimit:span===7?7:4,font:{size:11}}},
        y:{beginAtZero:true,suggestedMax:4,border:{display:false},grid:{color:color('line'),drawTicks:false},
          ticks:{precision:0,maxTicksLimit:5,padding:7,color:color('sub'),font:{size:11}}}}}
  });
}
function overview(s, flags) {
  series=s.days;
  $('#updated').textContent = 'Updated ' + new Date(s.at).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
  const grid=add(view,'div',null,'grid');
  for(const [name,value,key] of [['Total users',s.users,'people'],['Online now',s.online,'online'],
    ['New today',s.days.at(-1).joins,'join'],['Open reports',s.reports,'flag']]){
    const card=add(grid,'article',null,'stat');
    icon(card,key);
    const body=add(card,'div');
    add(body,'span',name);
    add(body,'strong',value.toLocaleString());
  }
  const columns=add(view,'div',null,'columns');
  const box=add(columns,'article',null,'graph');
  const header=add(box,'div',null,'row');
  add(header,'h2').id='metric';
  const period=add(header,'select');
  period.setAttribute('aria-label','Date range');
  for(const n of [7,14,30]) period.add(new Option('Last '+n+' days',n,false,n===span));
  period.onchange=()=>{span=Number(period.value);drawSeries();};
  const toggle=add(box,'div',null,'switch');
  for(const [key,name] of [['active','Active senders'],['joins','New accounts']]){
    button(toggle,name,()=>{field=key;drawSeries();}).dataset.key=key;
  }
  add(add(box,'div',null,'plot'),'canvas').id='plot';
  const details=add(box,'details');
  details.id='values';
  add(details,'summary').id='period';
  add(details,'div').id='daily';
  const review=add(columns,'article',null,'review');
  add(review,'h2','Needs review');
  function reviewRow(title,n,key,go) {
    const b=button(review,'',go,'task');
    icon(b,key);
    add(b,'span',title);
    add(b,'b',n);
    add(b,'span','›','arrow');
  }
  reviewRow('Open reports',s.reports,'flag',()=>{closed=false;render('Reports');});
  if(flags){
    const recent=flags.filter(f=>Date.parse(f.at)>Date.now()-86400000);
    const links=recent.filter(f=>f.action.includes('link')).length;
    const repeats=recent.filter(f=>f.action.includes('Same text')).length;
    reviewRow('Repeated messages',repeats,'warn',()=>render('Alerts'));
    reviewRow('Suspicious links',links,'warn',()=>render('Alerts'));
    if(recent.length>links+repeats) reviewRow('Other alerts',recent.length-links-repeats,'warn',()=>render('Alerts'));
    add(review,'p','Alerts from the last 24 hours · Latest 100 checked');
  } else button(review,'View alerts',()=>render('Alerts'));
  const stats=add(view,'article',null,'totals');
  const joins=n=>s.days.slice(-n).reduce((a,d)=>a+d.joins,0);
  for(const [name,n,key] of [['New · 7 days',joins(7),'join'],['New · 30 days',joins(30),'people'],['Messages',s.messages,'chat'],['Images',s.images,'image'],['Call attempts',s.calls,'call']]){
    const line=add(stats,'div',null,'stat');
    icon(line,key);
    const body=add(line,'div');
    add(body,'span',name);
    add(body,'strong',n.toLocaleString());
  }
  add(view,'p','Refreshes every minute','foot');
  drawSeries();
}
