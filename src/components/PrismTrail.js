'use dom';

import React, { useEffect, useRef, useState } from 'react';
import { levels, distance, hint, trace } from '../utils/prism';

const worlds = [
  ['Tidal dawn','#55ffe0','#115272'],
  ['Violet reach','#d1a7ff','#542aa4'],
  ['Solar gates','#ffcb75','#913658'],
];
const number = i => String(i+1).padStart(2,'0');
const star = 'M0 -28 Q4 -5 22 0 Q4 5 0 28 Q-4 5 -22 0 Q-4 -5 0 -28';

function Board({board,mask,ray,rotate,guide}) {
  const {size,start,exit,mirrors,gems,portals}=board;
  const point = c => 'translate('+(c%size*100+50)+' '+(Math.floor(c/size)*100+50)+')';
  return <svg className="optics" viewBox={'-10 -10 '+(size*100+20)+' '+(size*100+20)} aria-label="Prism puzzle">
    {Array.from({length:size*size},(_,c)=><g key={c} transform={point(c)}>
      <rect x="-47" y="-47" width="94" height="94" rx="18" fill="#c8e6ff" fillOpacity=".038" stroke="#c8e6ff" strokeOpacity=".085"/>
      <circle r="2.5" fill="#91afce" opacity=".32"/>
    </g>)}
    {ray.paths.map((points,i)=>{
      const path=points.map(([x,y])=>x*100+','+y*100).join(' ');
      return <g key={i} fill="none" stroke="var(--beam)" strokeLinejoin="round" strokeLinecap="round">
        <polyline points={path} strokeWidth="21" opacity=".12"/>
        <polyline points={path} strokeWidth="8"/>
        <polyline points={path} strokeWidth="3" stroke="white" strokeDasharray="12 24" className="pulse"/>
      </g>;
    })}
    <g transform={point(start)}><circle r="27" fill="#0e1c32" stroke="var(--beam)" strokeWidth="4"/>
      <path d="M-7 -13L14 0L-7 13Z" fill="var(--beam)"/></g>
    <g transform={point(exit)} stroke="#ff93ac" strokeWidth="5">
      <circle r="32" fill="#361f43" strokeDasharray="30 9" className="orbit"/>
      <circle r="17" fill={ray.won?'white':'#fe527c'}/>
    </g>
    {portals.map(c=><g transform={point(c)} key={c}>
      <circle r="30" fill="#201841" stroke="#af92ff" strokeWidth="5" strokeDasharray="9 6" className="orbit"/>
      <ellipse rx="12" ry="20" fill="none" stroke="#eee3ff" strokeWidth="4" transform="rotate(30)"/>
    </g>)}
    {gems.map(c=><g key={c} transform={point(c)}>
      {ray.lit.has(c)&&<circle r="36" fill="#ffe678" opacity=".23"/>}
      <path d={star} stroke="#ffdf80" strokeWidth="4" fill={ray.lit.has(c)?'#fffacd':'#43304a'}/>
    </g>)}
    {mirrors.map((c,i)=><g key={c} transform={point(c)} role="button" tabIndex={0}
      aria-label={'Rotate mirror '+(i+1)} onClick={()=>rotate(i)}
      onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();rotate(i);}}} style={{cursor:'pointer'}}>
      <rect x="-47" y="-47" width="94" height="94" rx="18" fill="#c9dfff" fillOpacity=".065"
        stroke={guide===i?'#ffda73':'none'} strokeWidth="5" className={guide===i?'glint':''}/>
      <g style={{transform:'rotate('+(mask & (1<<i)?-45:45)+'deg)',transition:'transform .19s ease'}}>
        <rect x="-39" y="-9" width="78" height="18" rx="8" fill="#7993c9"/>
        <rect x="-39" y="-9" width="78" height="11" rx="5" fill="#ebf6ff"/>
        <circle r="8" fill="#22354d" stroke="white" strokeWidth="3"/>
      </g>
    </g>)}
  </svg>;
}

export default function PrismTrail({initial,save,close}) {
  const [scores,setScores]=useState(initial.scores || {});
  const unlocked=Math.min(levels.length-1,Object.keys(scores).length);
  const [level,setLevel]=useState(unlocked);
  const [map,setMap]=useState(false);
  const [history,setHistory]=useState([]);
  const [guide,setGuide]=useState(-1);
  const [helped,setHelped]=useState(false);
  const [sound,setSound]=useState(initial.sound!==false);
  const [warning,setWarning]=useState(false);
  const audio=useRef(null);
  useEffect(()=>()=>{audio.current?.close();},[]);
  const board=levels[level];
  const mask=history.length?history[history.length-1]:board.initial;
  const ray=trace(board,mask);
  const par=distance(board.initial,board.solutions);
  const world=Math.floor(level/10);
  const [name,beam,sky]=worlds[world];
  const stars=history.length<=par&&!helped?3:history.length<=par+2?2:1;

  function play(notes, enabled=sound) {
    if(!enabled)return;
    try {
      const ctx=audio.current ||= new AudioContext();
      if(ctx.state==='suspended')ctx.resume();
      notes.forEach((hz,i)=>{
        const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+i*0.09;
        osc.frequency.value=hz;
        gain.gain.setValueAtTime(.045,t);
        gain.gain.exponentialRampToValueAtTime(.0001,t+.32);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);osc.stop(t+.34);
      });
    } catch { /* Sound is optional on muted or older WebViews. */ }
  }
  function persist(next,enabled) {
    save({scores:next,sound:enabled}).then(ok=>setWarning(!ok)).catch(()=>setWarning(true));
  }
  function rotate(i) {
    if(ray.won)return;
    const next=mask^(1<<i);
    setGuide(-1);setHistory([...history,next]);
    const result=trace(board,next);
    if(result.won){
      const rating=history.length+1<=par&&!helped?3:history.length+1<=par+2?2:1;
      const updated={...scores,[level]:Math.max(scores[level]||0,rating)};
      setScores(updated);persist(updated,sound);play([440,554,659,880,1108]);
    } else play(result.lit.size>ray.lit.size?[660,880]:[330+33*i]);
  }
  function start(i) {
    setLevel(i);setHistory([]);setGuide(-1);setHelped(false);setMap(false);
  }
  return <main className="prism" style={{'--beam':beam,'--sky':sky}}>
    <style>{css}</style>
    <div className="cosmos" aria-hidden="true">{Array.from({length:48},(_,i)=>
      <i key={i} style={{left:(i*79%101)+'%',top:(i*i*11%97)+'%',animationDelay:-(i%9)/3+'s'}}/>)}</div>
    <header>
      <button aria-label={map?'Return to puzzle':'Exit game'} onClick={()=>map?setMap(false):close()}>{map?'‹':'×'}</button>
      <strong>PRISM <span>TRAIL</span></strong>
      <button onClick={()=>{setSound(!sound);play([660],!sound);persist(scores,!sound);}} aria-label="Toggle sound">{sound?'♫':'Off'}</button>
    </header>
    {warning&&<small>Progress could not be saved on this phone.</small>}
    {map?<article>
      <h2>Star atlas</h2>
      {worlds.map(([title,color],w)=><section key={title}>
        <h3 style={{color}}>{title}</h3>
        <div className="levels">{levels.slice(w*10,w*10+10).map((_,n)=>{
          const i=w*10+n;
          return <button key={i} disabled={i>unlocked} onClick={()=>start(i)}>
            {number(i)}<small>{'★'.repeat(scores[i]||0)}</small>
          </button>;
        })}</div>
      </section>)}
    </article>:<>
      <div className="level"><button onClick={()=>setMap(true)}>▦ &nbsp; Levels</button>
        <span>{name}</span><b>{number(level)} / 30</b></div>
      <div className="stats"><b>✦ {ray.lit.size} / {board.gems.length}</b>
        <span>{history.length} moves</span><span>Par {par}</span></div>
      <div className="panel">
        <Board board={board} mask={mask} ray={ray} rotate={rotate} guide={guide}/>
        {ray.won&&<div className="win">
          <div className="stars">{'★'.repeat(stars)}{'☆'.repeat(3-stars)}</div>
          <h2>{level===29?'Atlas complete':stars===3?'Perfect alignment':'Trail complete'}</h2>
          <p>{history.length} moves · Best {scores[level]} / 3 stars</p>
          <button className="next" onClick={()=>level===29?setMap(true):start(level+1)}>{level===29?'Star atlas':'Next level  →'}</button>
          <button onClick={()=>start(level)}>Replay</button>
        </div>}
      </div>
      <p aria-live="polite">{ray.won?'All crystals charged.':guide>=0?'Rotate the gold mirror. Hints cap this run at two stars.':
        ray.reached?'Light every crystal before reaching the pink core.':
        world===2?'Violet portals carry light in the same direction.':
        level<3?'Tap a mirror to aim the beam through the gold star into the pink core.':
        'Light every star and reach the pink core. Match par without hints for three stars.'}</p>
      <footer>
        <button disabled={!history.length||ray.won} onClick={()=>{setHistory(history.slice(0,-1));setGuide(-1);}}>↶ Undo</button>
        <button onClick={()=>start(level)}>↻ Reset</button>
        <button disabled={ray.won} onClick={()=>{setGuide(hint(board,mask));setHelped(true);play([554,660]);}}>✧ Hint</button>
      </footer>
    </>}
  </main>;
}

const css = `
body:has(.prism){margin:0;background:#080e20}
.prism,.prism *{box-sizing:border-box}
.prism{position:relative;isolation:isolate;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:space-evenly;padding:12px 14px;gap:10px;overflow:hidden;background:radial-gradient(ellipse at 88% -25%,var(--sky),transparent 60%),radial-gradient(ellipse at -20% 100%,#352256,transparent 60%),#080e20;color:#f4f7ff;font:500 14px system-ui;user-select:none;-webkit-user-select:none}
.prism button{color:inherit;font:600 14px system-ui;border:1px solid #ffffff24;background:#ffffff0d;border-radius:15px;min-height:44px;padding:0 12px;touch-action:manipulation;cursor:pointer}
.prism button:active{background:#ffffff29}
.prism button:disabled{opacity:.36}
.prism header,.prism .level,.prism .stats,.prism footer{width:100%;max-width:460px;display:flex;align-items:center;justify-content:space-between}
.prism header button{font-size:19px;min-width:44px;border-radius:25px;padding:0 7px}
.prism strong{font-size:17px;letter-spacing:3px}
.prism strong span,.prism .level span{color:var(--beam)}
.prism .level{font-size:13px}
.prism .level button{padding:0 9px;font-size:13px}
.prism .stats{padding:0 7px;color:#c6d4ef;font-variant-numeric:tabular-nums}
.prism .stats b,.prism small,.prism .stars{color:#ffdc84}
.prism .panel{position:relative;width:min(100%,460px,max(260px,calc(100dvh - 305px)));background:#08142bd9;border-radius:22px;border:1px solid #b6ceff40;box-shadow:0 16px 45px #03061480;overflow:hidden}
.prism .optics{display:block;width:100%;touch-action:manipulation}
.prism .pulse{animation:trail 1s linear infinite}
.prism .orbit{transform-origin:0 0;animation:spin 10s linear infinite}
.prism .glint,.prism .cosmos i{animation:twinkle 1.6s ease-in-out infinite alternate}
.prism .cosmos{position:absolute;inset:0;z-index:-1;pointer-events:none}
.prism .cosmos i{position:absolute;border-radius:50%;background:white;width:2px;height:2px}
.prism p{margin:0;text-align:center;max-width:365px;min-height:40px;line-height:20px;color:#d4dff8;font-size:13px}
.prism footer{gap:8px}
.prism footer button{flex:1;padding:0 4px}
.prism footer button:last-child{color:#ffe198}
.prism .win{position:absolute;inset:0;background:#080e20ee;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;animation:rise .45s both}
.prism .stars{font-size:34px;letter-spacing:6px;text-shadow:0 0 26px #ffb24588}
.prism h2{margin:0;font-size:22px}
.prism .next{color:#061632;background:var(--beam);width:70%}
.prism article{width:100%;max-width:440px}
.prism h3{font-size:14px;margin:14px 0 8px}
.prism .levels{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.prism .levels button{padding:2px;font-size:15px;min-height:49px}
.prism .levels small{display:block;font-size:10px}
@keyframes trail{to{stroke-dashoffset:-72}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes twinkle{from{opacity:.24}to{opacity:.9}}
@keyframes rise{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.prism *{animation:none!important;transition:none!important}}
`;
