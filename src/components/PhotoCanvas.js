'use dom';

import { submitPhotos } from '../utils/photoBatch';
import React, { useEffect, useRef, useState } from 'react';

const colours = ['#ff514b', '#ffe349', '#48e5a2', '#50bcff', '#b47bff', '#ffffff', '#15161c'];
const stickers = ['❤️','😂','😍','🔥','👍','✨','😎','🙈','🎉','🥰','✅','❌','⭐','👀','👉','💯','😢','🤍','🌹','🤫'];
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

const paths = {
  download: 'M12 3v12M7 10l5 5 5-5M4 16v4h16v-4',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M4 12l5 5L20 6',
  undo: 'M9 4L3 10l6 6M4 10h10a7 7 0 0 1 7 7v2',
  crop: 'M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13',
  pen: 'M4 16L16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4',
  sticker: 'M4 8a5 5 0 0 1 5-5h6a6 6 0 0 1 6 6v5l-7 7H9a5 5 0 0 1-5-5zM14 21v-4a3 3 0 0 1 3-3h4M9 9v.5M15 9v.5M8.5 13q1.8 2 4 1',
  send: 'M3 4l18 8-18 8 3-8zM6 12h9',
  trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
};

function Tool({ label, icon, children, ...props }) {
  return <button aria-label={label} title={label} {...props}>
    {icon ? <svg aria-hidden="true" width="23" height="23" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[icon]} />
    </svg> : children}
  </button>;
}

function Palette({ value, onPick, transparent }) {
  return <div className="palette">
    {(transparent ? ['', ...colours] : colours).map(c =>
      <button key={c} aria-label={c || 'Transparent'} aria-pressed={value === c}
        onClick={() => onPick(c)}>
        <span style={{background: c || 'linear-gradient(135deg,transparent 45%,#ff514b 46% 54%,transparent 55%)'}} />
      </button>)}
  </div>;
}


function textLayer(ctx, box, draft) {
  const { x, y, w, h } = box;
  const lines = draft.text.trim().split('\n');
  ctx.save();
  ctx.font = 'bold 100px sans-serif';
  const width = Math.max(1, ...lines.map(line => ctx.measureText(line).width)) / 100;
  ctx.restore();
  const size = Math.min(Math.min(w,h) * draft.scale / 100, w * 0.96 / (width + 0.54), h * 0.72 / lines.length);
  const halfWidth = (width / 2 + 0.27) * size;
  const halfHeight = (lines.length * 0.62 + 0.05) * size;
  return { lines, size, color: draft.color, background: draft.background, scale: draft.scale,
    x: clamp(draft.x ?? x+w/2, x+halfWidth, x+w-halfWidth),
    y: clamp(draft.y ?? y+h/2, y+halfHeight, y+h-halfHeight), halfWidth, halfHeight };
}

function paint(canvas, image, { box, layers }, draft) {
  const { x, y, w, h } = box;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(-x, -y);
  ctx.drawImage(image, 0, 0);
  for (const item of layers) {
    if (item.lines) {
      ctx.save();
      ctx.font = 'bold ' + item.size + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (item.background) {
        const left = item.x - item.halfWidth, top = item.y - item.halfHeight;
        ctx.fillStyle = item.background;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(left, top, item.halfWidth*2, item.halfHeight*2, item.size*0.2);
        else ctx.rect(left, top, item.halfWidth*2, item.halfHeight*2);
        ctx.fill();
      }
      ctx.fillStyle = item.color;
      ctx.lineJoin = 'round';
      ctx.lineWidth = item.size * 0.09;
      ctx.strokeStyle = item.color === '#15161c' ? '#ffffffdd' : '#000b';
      item.lines.forEach((line, index) => {
        const top = item.y + (index - (item.lines.length - 1) / 2) * item.size * 1.24;
        if (!item.background || (item.color !== '#15161c' && item.background !== '#15161c')) {
          ctx.strokeText(line, item.x, top);
        }
        ctx.fillText(line, item.x, top);
      });
      ctx.restore();
    } else if (item.emoji) {
      ctx.font = item.size + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#000';
      ctx.fillText(item.emoji, item.x, item.y);
    } else {
      ctx.beginPath();
      ctx.strokeStyle = item.color;
      ctx.lineWidth = item.size;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.globalAlpha = item.alpha;
      ctx.moveTo(item.points[0].x, item.points[0].y);
      for (const p of item.points) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (draft) {
    ctx.fillStyle = '#000a';
    ctx.beginPath();
    ctx.rect(x,y,w,h);
    ctx.rect(draft.x,draft.y,draft.w,draft.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(1, w / 300);
    ctx.strokeRect(draft.x,draft.y,draft.w,draft.h);
    ctx.fillStyle = 'white';
    const radius = Math.min(w,h) * 0.026;
    for (const dx of [0,draft.w]) for (const dy of [0,draft.h]) {
      ctx.beginPath();
      ctx.arc(draft.x + dx, draft.y + dy, radius, 0, 2*Math.PI);
      ctx.fill();
    }
  }
  ctx.restore();
}

async function decodePhoto(source) {
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = source;
  });
  const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
  const base = document.createElement('canvas');
  const w = base.width = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = base.height = Math.max(1, Math.round(img.naturalHeight * scale));
  base.getContext('2d').drawImage(img, 0, 0, w, h);
  return base;
}

export default function PhotoCanvas(props) {
  const pages = useRef(new Map());
  return <PhotoPage key={props.active ?? 0} {...props} pages={pages.current} />;
}

function PhotoPage({ loadPhoto, onSubmit, onCancel, moment = false, active = 0, indices = [0], pages, onBatch }) {
  const saved = pages.get(active);
  const canvas = useRef(null);
  const image = useRef(null);
  const gesture = useRef(null);
  const [history, setHistory] = useState([]);
  const [mode, setMode] = useState('Preview');
  const [crop, setCrop] = useState(null);
  const [color, setColor] = useState(saved?.color ?? colours[1]);
  const [size, setSize] = useState(saved?.size ?? 5);
  const [caption, setCaption] = useState(saved?.caption ?? '');
  const [draft, setDraft] = useState(null);
  const [ink, setInk] = useState(saved?.ink ?? 'color');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = history[history.length - 1];

  // Persist edit instructions per thumbnail without retaining full-size canvases.
  useEffect(() => {
    if (current || !saved?.history) pages.set(active, { history, caption, mode, crop, color, size, draft, ink });
  }, [active, history, caption, mode, crop, color, size, draft, ink]);

  useEffect(() => {
    let alive = true;
    async function init() {
      const source = await loadPhoto(active);
      if (!alive) return;
      const base = await decodePhoto(source);
      if (!alive) return;
      image.current = base;
      setMode(saved?.mode ?? 'Preview');
      setCrop(saved?.crop ?? null);
      setDraft(saved?.draft ?? null);
      setHistory(saved?.history || [{ box: { x: 0, y: 0, w:base.width, h:base.height }, layers: [] }]);
    }
    init().catch(() => { if (alive) setError('Cannot load this photo for editing.'); });
    return () => { alive = false; image.current = null; };
  }, []);

  function withText() {
    if (!draft?.text.trim()) return current;
    const layer = textLayer(canvas.current.getContext('2d'), current.box, draft);
    const layers = current.layers.slice();
    layers[draft.index ?? layers.length] = layer;
    return { ...current, layers };
  }

  useEffect(() => {
    if (current) paint(canvas.current, image.current, withText(), crop);
  }, [current, crop, draft]);

  function commit(next) {
    setHistory(items => [...items.slice(-39), next]);
  }

  function addSticker(emoji) {
    const { x,y,w,h } = current.box;
    const sticker = { emoji, size: Math.min(w,h) * 0.22, x: x+w/2, y: y+h/2 };
    commit({ ...current, layers: [...current.layers, sticker] });
  }

  function position(e) {
    const rect = canvas.current.getBoundingClientRect();
    const { x,y,w,h } = current.box;
    return {
      x: x + clamp(Math.round((e.clientX-rect.left)*w/rect.width),0,w),
      y: y + clamp(Math.round((e.clientY-rect.top)*h/rect.height),0,h),
    };
  }

  function start(e) {
    if (!current || busy || draft || !e.isPrimary || gesture.current) return;
    const p = position(e);
    const { w,h } = current.box;
    const g = { start: p, id: e.pointerId, layers: current.layers.slice() };
    if (crop) {
      const right = crop.x + crop.w;
      const bottom = crop.y + crop.h;
      g.anchor = { x: p.x < crop.x + crop.w/2 ? right : crop.x,
        y: p.y < crop.y + crop.h/2 ? bottom : crop.y };
    } else if (mode === 'Marker') {
      g.pen = { points: [p], size: Math.min(w,h)*size/100, color, alpha: size >= 4 ? 0.55 : 1 };
      g.layers.push(g.pen);
    } else {
      for (let i = g.layers.length-1; i >= 0; i--) {
        const item = g.layers[i];
        const hitText = item.lines && Math.abs(item.x-p.x) <= Math.max(item.halfWidth, w*0.05)
          && Math.abs(item.y-p.y) <= Math.max(item.halfHeight, h*0.05);
        if (hitText || (item.emoji && Math.hypot(item.x-p.x,item.y-p.y) < item.size*0.72)) {
          g.index = i;
          g.layer = g.layers.splice(i,1)[0];
          break;
        }
      }
      if (!g.layer) return;
    }
    gesture.current = g;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e, finish = false) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const p = position(e);
    if (g.anchor) {
      const a = g.anchor;
      const w = Math.abs(a.x-p.x), h = Math.abs(a.y-p.y);
      if (w >= current.box.w*0.1 && h >= current.box.h*0.1) {
        setCrop({ x: Math.min(a.x,p.x), y: Math.min(a.y,p.y), w,h });
      }
    } else {
      const layers = g.layers.slice();
      if (g.pen) g.pen.points.push(p);
      if (g.layer) {
        const { x, y, w, h } = current.box;
        if (finish && g.layer.lines && Math.hypot((p.x-g.start.x)/w, (p.y-g.start.y)/h) < 0.012) {
          gesture.current = null;
          setMode('Preview');
          setInk('color');
          setDraft({ ...g.layer, index:g.index, text:g.layer.lines.join('\n') });
          return;
        }
        const dx = Math.min(g.layer.halfWidth || 0, w/2);
        const dy = Math.min(g.layer.halfHeight || 0, h/2);
        layers.push({ ...g.layer,
          x: clamp(g.layer.x+p.x-g.start.x, x+dx, x+w-dx),
          y: clamp(g.layer.y+p.y-g.start.y, y+dy, y+h-dy) });
      }
      const next = { ...current, layers };
      if (finish) commit(next);
      else paint(canvas.current,image.current,next);
    }
    if (finish) gesture.current = null;
  }

  async function exportPhoto(index) {
    const page = index === active ? { history:current ? history : saved?.history, caption } : pages.get(index);
    if (!page?.history || page.history.length < 2) return { result:null, caption:page?.caption ?? '' };
    const base = index === active && image.current ? image.current : await decodePhoto(await loadPhoto(index));
    const c = document.createElement('canvas');
    try {
      paint(c, base, page.history[page.history.length - 1]);
      const result = { data:c.toDataURL('image/jpeg', 0.92), width:c.width, height:c.height };
      return { result, caption:page.caption };
    } finally {
      c.width = 0;
      if (index !== active) base.width = 0;
    }
  }

  async function send(saveOnly = false) {
    if (busy || gesture.current) return;
    setBusy(true);
    try {
      if (!saveOnly && indices.length > 1) {
        const unfinished = indices.find(i => pages.get(i)?.draft || pages.get(i)?.crop);
        if (unfinished != null) {
          setError('Finish the edit on photo ' + (indices.indexOf(unfinished)+1) + ' first.');
          setBusy(false);
          return;
        }
        if (!await onBatch('start', active)) throw new Error();
        const failed = await submitPhotos(indices, exportPhoto, onSubmit);
        await onBatch(failed == null ? 'complete' : 'failed', failed);
        if (failed != null) setBusy(false);
        return;
      }
      const { result } = await exportPhoto(active);
      const done = await onSubmit(result, caption.trim(), saveOnly, active);
      if (saveOnly) setBusy(false);
      else if (!done) throw new Error();
    } catch {
      setError(saveOnly ? 'Could not save photo.' : 'Could not send. Please try again.');
      setBusy(false);
    }
  }

  const exitTool = () => {
    setMode('Preview');
    setCrop(null);
    setDraft(null);
  };

  function chooseColour(c) {
    const next = { ...draft, [ink]: c };
    // Keep matching foreground and background choices legible.
    if (next.color === next.background) {
      next[ink === 'color' ? 'background' : 'color'] =
        ['#15161c','#b47bff','#ff514b'].includes(c) ? '#ffffff' : '#15161c';
    }
    setDraft(next);
  }

  return <div className="photoEdit" style={{pointerEvents:busy ? 'none' : 'auto'}}>
    <style>{`
      .photoEdit {position:fixed;inset:0;display:flex;flex-direction:column;background:#08090b;color:white;
        font:15px system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
      .photoEdit header,.photoEdit .row,.photoEdit .palette,.photoEdit .scale {
        display:flex;align-items:center;justify-content:space-between;gap:4px;padding:8px 12px}
      .photoEdit header {background:linear-gradient(#191a20,#101115);padding:10px 2.5%}
      .photoEdit button {display:grid;place-items:center;flex:none;border:0;cursor:pointer;
        width:clamp(36px,12.8vw,46px);height:clamp(40px,12.8vw,46px);padding:0;
        background:#292a31;color:#fff;border-radius:50%;font:600 20px system-ui;-webkit-tap-highlight-color:transparent}
      .photoEdit button:disabled {opacity:.36}
      .photoEdit button:active {transform:scale(.94)}
      .photoEdit .send {background:#f34a40;color:white}
      .photoEdit button[aria-pressed=true] {background:#fff;color:#16171c}
      .photoEdit main {flex:1;min-height:0;display:grid;place-items:center;grid-template:100% / 100%}
      .photoEdit canvas {max-width:100%;max-height:100%;touch-action:none}
      .photoEdit aside,.photoEdit .tray {background:#101115;border-radius:0 0 20px 20px}
      .photoEdit .palette {padding:0 3%;gap:0}
      .photoEdit .palette button {background:none;flex:1;max-width:44px;min-width:0;height:40px}
      .photoEdit .palette span {box-sizing:border-box;border:1px solid #ffffff55;width:26px;height:26px;border-radius:50%}
      .photoEdit .palette [aria-pressed=true] span {outline:2px solid white;outline-offset:2px}
      .photoEdit .tray {display:flex;overflow-x:auto;gap:5px;touch-action:pan-x;padding:4px 12px 10px;scrollbar-width:none}
      .photoEdit .tray::-webkit-scrollbar {display:none}
      .photoEdit .tray button {font-size:25px;background:transparent}
      .photoEdit .row {gap:10px;padding:9px 12px 12px}
      .photoEdit textarea {flex:1;min-width:0;resize:none;background:#24252c;color:white;
        border:1px solid #383940;border-radius:24px;user-select:text;-webkit-user-select:text;
        padding:11px 16px;font:16px/22px system-ui;touch-action:pan-y}
      .photoEdit textarea:focus {outline:1px solid #ff756c}
      .photoEdit textarea::placeholder {color:#b4b5bf}
      .photoEdit .scale {gap:14px;padding:4px 22px 10px}
      .photoEdit input {accent-color:#ff514b;flex:1;height:26px;min-width:0}
      .photoEdit small {display:block;text-align:center;color:#cccdd5;padding:8px}
      .photoEdit .bg {font-size:17px;line-height:24px;width:24px;border-radius:5px;border:1px solid currentColor}
      .photoEdit .ink {line-height:23px;border-bottom:3px solid}
      .photoEdit .row .send {width:46px;height:46px}
      .photoEdit .row .post {width:76px;border-radius:24px;font-size:15px}
      @media(max-height:420px) {.photoEdit header,.photoEdit .row {padding-block:3px}}
    `}</style>
    <header>
      {draft || crop ? <>
        <Tool label={draft ? 'Cancel text' : 'Cancel crop'} icon="close" onClick={exitTool} />
        {draft && <>
          <Tool label="Text colour" aria-pressed={ink === 'color'} onClick={() => setInk('color')}>
            <span className="ink" style={{borderColor:draft.color, boxShadow:'0 1px #999'}}>A</span>
          </Tool>
          <Tool label="Text background" aria-pressed={ink === 'background'} onClick={() => setInk('background')}>
            <span className="bg" style={{background:draft.background || '#34353c',color:draft.background ? draft.color : 'white'}}>A</span>
          </Tool>
          {draft.index != null && <Tool label="Delete text" icon="trash" onClick={() => {
            commit({ ...current, layers: current.layers.filter((_,i) => i !== draft.index) });
            exitTool();
          }} />}
        </>}
        {crop && <small>Drag the corners to crop</small>}
        <Tool label={draft ? 'Add text' : 'Apply crop'} icon="check" className="send"
          disabled={!!draft && !draft.text.trim()} onClick={() => {
            commit(draft ? withText() : { ...current, box:crop });
            exitTool();
          }} />
      </> : <>
        <Tool label="Cancel" icon="close" disabled={busy} onClick={() => onCancel()} />
        {current && <>
          <Tool label="Crop" icon="crop" onClick={() => { exitTool(); setCrop(current.box); }} />
          <Tool label="Stickers" icon="sticker" aria-pressed={mode === 'Stickers'}
            onClick={() => setMode(mode === 'Stickers' ? 'Preview' : 'Stickers')} />
          <Tool label="Text" onClick={() => {
            exitTool();
            setInk('color');
            setDraft({ text:'', color:'#ffffff', background:'#15161c', scale:10 });
          }}>Aa</Tool>
          <Tool label="Marker" icon="pen" aria-pressed={mode === 'Marker'}
            onClick={() => setMode(mode === 'Marker' ? 'Preview' : 'Marker')} />
          <Tool label="Undo" icon="undo" disabled={busy || history.length < 2}
            onClick={() => setHistory(history.slice(0,-1))} />
        </>}
      </>}
    </header>
    {(draft || mode === 'Marker') && <aside>
      <Palette value={draft ? draft[ink] : color} onPick={draft ? chooseColour : setColor}
        transparent={draft && ink === 'background'} />
      <label className="scale">
        <span style={{fontSize:13}}>{draft ? 'A' : '●'}</span>
        <input type="range" aria-label={draft ? 'Text size' : 'Stroke width'}
          min={draft ? 4 : 1} max={draft ? 24 : 10} value={draft ? draft.scale : size}
          onChange={e => draft ? setDraft({ ...draft, scale:Number(e.target.value) }) : setSize(Number(e.target.value))} />
        <span style={{fontSize:22}}>{draft ? 'A' : '●'}</span>
      </label>
    </aside>}
    {mode === 'Stickers' && <div className="tray">{stickers.map(icon =>
      <button key={icon} onClick={() => { addSticker(icon); exitTool(); }}>{icon}</button>)}</div>}
    <main>
      {!current && !error && <span>Loading photo…</span>}
      <canvas ref={canvas} style={{ display: current ? 'block' : 'none' }}
        onPointerDown={start} onPointerMove={e => move(e)} onPointerUp={e => move(e,true)}
        onPointerCancel={() => { gesture.current = null; paint(canvas.current,image.current,current,crop); }} />
    </main>
    {error && <small role="alert">{error}</small>}
    {draft ? <div className="row">
      <textarea key="text" autoFocus rows={draft.text.includes('\n') ? 2 : 1} maxLength={200} dir="auto"
        placeholder="Text on photo" aria-label="Text on photo" value={draft.text}
        onChange={e => setDraft({ ...draft, text:e.target.value })} />
    </div> : !crop && <div className="row">
      <Tool label="Save photo" icon="download" disabled={busy || (!current && !error)} onClick={() => send(true)} />
      <textarea key="caption" rows={caption.includes('\n') || caption.length > 25 ? 2 : 1} dir="auto"
        placeholder={moment ? 'Moment caption…' : 'Add a caption…'} aria-label="Photo caption" maxLength={moment ? 700 : 8000}
        disabled={busy || (!current && !error)} value={caption} onFocus={() => setMode('Preview')}
        onChange={e => setCaption(e.target.value)} />
      <Tool label={moment ? 'Post moment' : current || !error ? 'Send' : 'Send original'} className={moment || indices.length > 1 ? 'send post' : 'send'}
        icon={busy || moment || indices.length > 1 ? null : 'send'} disabled={busy || (!current && !error)} onClick={() => send()}>{busy ? '…' : indices.length > 1 ? (moment ? 'Post ' : 'Send ') + indices.length : 'Post'}</Tool>
    </div>}
  </div>;
}
