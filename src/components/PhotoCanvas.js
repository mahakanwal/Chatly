'use dom';

import React, { useEffect, useRef, useState } from 'react';

const colours = ['#ff514b', '#ffe349', '#48e5a2', '#50bcff', '#b47bff', '#ffffff', '#15161c'];
const stickers = ['❤️','😂','😍','🔥','👍','✨','😎','🙈','🎉','🥰','✅','❌','⭐','👀','👉','💯','😢','🤍','🌹','🤫'];
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));

function textLayer(ctx, box, draft) {
  const { x, y, w, h } = box;
  const lines = draft.text.trim().split('\n');
  ctx.save();
  ctx.font = 'bold 100px sans-serif';
  const width = Math.max(1, ...lines.map(line => ctx.measureText(line).width)) / 100;
  ctx.restore();
  const size = Math.min(Math.min(w,h) * draft.scale / 100, w * 0.92 / width, h * 0.75 / lines.length);
  return { lines, size, color: draft.color, x: x+w/2, y: y+h/2,
    halfWidth: width * size / 2, halfHeight: lines.length * size * 0.62 };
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
      ctx.fillStyle = item.color;
      ctx.lineJoin = 'round';
      ctx.lineWidth = item.size * 0.09;
      ctx.strokeStyle = item.color === '#15161c' ? '#ffffffdd' : '#000b';
      item.lines.forEach((line, index) => {
        const top = item.y + (index - (item.lines.length - 1) / 2) * item.size * 1.24;
        ctx.strokeText(line, item.x, top);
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

export default function PhotoCanvas({ loadPhoto, onSubmit, onCancel }) {
  const canvas = useRef(null);
  const image = useRef(null);
  const gesture = useRef(null);
  const [history, setHistory] = useState([]);
  const [mode, setMode] = useState('Preview');
  const [crop, setCrop] = useState(null);
  const [color, setColor] = useState(colours[1]);
  const [size, setSize] = useState(5);
  const [caption, setCaption] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = history[history.length - 1];

  useEffect(() => {
    let alive = true;
    async function init() {
      const img = new Image();
      const source = await loadPhoto();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = source;
      });
      if (!alive) return;
      const scale = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
      const base = document.createElement('canvas');
      const w = base.width = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = base.height = Math.max(1, Math.round(img.naturalHeight * scale));
      base.getContext('2d').drawImage(img, 0, 0, w, h);
      image.current = base;
      setHistory([{ box: { x: 0, y: 0, w, h }, layers: [] }]);
    }
    init().catch(() => { if (alive) setError('Cannot edit this photo. You can send the original.'); });
    return () => { alive = false; };
  }, []);

  function withText() {
    if (!draft?.text.trim()) return current;
    const layer = textLayer(canvas.current.getContext('2d'), current.box, draft);
    return { ...current, layers: [...current.layers, layer] };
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

  async function send() {
    if (busy || gesture.current) return;
    setBusy(true);
    try {
      let result = null;
      if (history.length > 1) {
        const c = canvas.current;
        paint(c, image.current, current);
        result = { data: c.toDataURL('image/jpeg',0.92), width: c.width, height: c.height };
      }
      if (!await onSubmit(result, caption.trim())) throw new Error();
    } catch {
      setError('Could not send. Please try again.');
      setBusy(false);
    }
  }

  return <div className="photoEdit">
    <style>{`
      .photoEdit {position:fixed;inset:0;display:flex;flex-direction:column;background:#101116;color:white;
        font:15px system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
      .photoEdit header,.photoEdit nav,.photoEdit aside {display:flex;align-items:center;gap:8px;padding:8px 12px}
      .photoEdit header {justify-content:space-between}
      .photoEdit button {background:#26272e;color:white;border:0;border-radius:24px;min-height:42px;min-width:42px;
        padding:0 10px;font:600 14px system-ui;cursor:pointer}
      .photoEdit button:disabled {opacity:.4}
      .photoEdit .send {background:#ee463c;padding:0 20px}
      .photoEdit [aria-pressed=true] {background:#fff;color:#18191e}
      .photoEdit main {flex:1;min-height:0;display:grid;place-items:center;grid-template:100% / 100%;background:#07080a}
      .photoEdit canvas {max-width:100%;max-height:100%;touch-action:none}
      .photoEdit aside {justify-content:center;flex-wrap:wrap;gap:6px}
      .photoEdit .swatch {min-width:28px;min-height:28px;border:1px solid #ffffff55}
      .photoEdit .swatch[aria-pressed=true] {outline:2px solid white;outline-offset:2px}
      .photoEdit .tray {display:flex;overflow-x:auto;gap:5px;touch-action:pan-x;padding:5px 12px}
      .photoEdit .tray button {font-size:25px;padding:0 5px}
      .photoEdit nav {justify-content:center;padding:8px 4px 15px;gap:5px;flex-wrap:wrap}
      .photoEdit .row {display:flex;align-items:center;gap:8px;padding:4px 12px 10px}
      .photoEdit textarea {flex:1;min-width:0;resize:none;background:#26272e;color:white;
        border:1px solid #41414a;border-radius:20px;user-select:text;-webkit-user-select:text;
        padding:10px 14px;font:16px/22px system-ui;touch-action:pan-y}
      .photoEdit textarea:focus {outline:1px solid #ff756c}
      .photoEdit textarea::placeholder {color:#b4b5bf}
      .photoEdit nav.tools {padding-bottom:6px}
      .photoEdit .scale {display:flex;align-items:center;justify-content:center;gap:10px;width:100%}
      .photoEdit input {accent-color:#ff514b}
      .photoEdit small {display:block;text-align:center;color:#cccdd5;padding:8px 4px}
    `}</style>
    <header>
      <button disabled={busy} onClick={() => onCancel()}>Cancel</button>
      <strong>Edit photo</strong>
      <button disabled={busy || !!crop || !!draft || history.length < 2}
        onClick={() => setHistory(history.slice(0,-1))}>Undo</button>
    </header>
    <main>
      {!current && !error && <span>Loading photo…</span>}
      <canvas ref={canvas} style={{ display: current ? 'block' : 'none' }}
        onPointerDown={start} onPointerMove={e => move(e)} onPointerUp={e => move(e,true)}
        onPointerCancel={() => { gesture.current = null; paint(canvas.current,image.current,current,crop); }} />
    </main>
    {error && <small role="alert">{error}</small>}
    {draft ? <>
      <aside>
        {colours.map(c => <button className="swatch" key={c} aria-label={c} aria-pressed={draft.color === c}
          style={{ background:c }} onClick={() => setDraft({ ...draft, color:c })} />)}
        <label className="scale">Size
          <input aria-label="Text size" type="range" min="4" max="24" value={draft.scale}
            onChange={e => setDraft({ ...draft, scale:Number(e.target.value) })} />
        </label>
      </aside>
      <div className="row">
        <textarea autoFocus rows={2} maxLength={200} dir="auto" placeholder="Text on photo"
          aria-label="Text on photo" value={draft.text}
          onChange={e => setDraft({ ...draft, text:e.target.value })} />
      </div>
      <nav>
        <button onClick={() => setDraft(null)}>Cancel text</button>
        <button className="send" disabled={!draft.text.trim()} onClick={() => {
          commit(withText());
          setDraft(null);
        }}>Add text</button>
      </nav>
    </> : crop ? <>
      <small>Drag the corners to crop</small>
      <nav>
        <button onClick={() => setCrop(null)}>Cancel crop</button>
        <button className="send" onClick={() => {
          commit({ ...current, box: crop });
          setCrop(null);
          setMode('Preview');
        }}>Apply crop</button>
      </nav>
    </> : <>
      {mode === 'Marker' && <aside>
        {colours.map(c => <button className="swatch" key={c} aria-label={c} aria-pressed={color === c}
          style={{ background:c }} onClick={() => setColor(c)} />)}
        <label style={{ width:'100%', textAlign:'center', marginTop:8 }}>
          {size >= 4 ? 'Highlight' : 'Pen'} <input aria-label="Stroke width" type="range" min="1" max="10"
            value={size} onChange={e => setSize(Number(e.target.value))} />
        </label>
      </aside>}
      {mode === 'Stickers' && <>
        <small>Tap to add, then drag on the photo</small>
        <div className="tray">{stickers.map(icon =>
          <button key={icon} onClick={() => addSticker(icon)}>{icon}</button>)}</div>
      </>}
      {mode === 'Preview' && current?.layers.some(item => item.lines) && <small>Drag text to move it</small>}
      {current && <nav className="tools">
          <button onClick={() => setCrop(current.box)}>Crop</button>
          <button onClick={() => {
            setMode('Preview');
            setDraft({ text:'', color:'#ffffff', scale:10 });
          }}>Text</button>
          {['Marker','Stickers'].map(tool => <button key={tool} aria-pressed={mode === tool}
            onClick={() => setMode(mode === tool ? 'Preview' : tool)}>{tool}</button>)}
      </nav>}
      <div className="row">
        <textarea rows={caption.includes('\n') || caption.length > 25 ? 2 : 1} dir="auto"
          placeholder="Add a caption…" aria-label="Photo caption" maxLength={8000}
          disabled={busy} value={caption} onFocus={() => setMode('Preview')}
          onChange={e => setCaption(e.target.value)} />
        <button className="send" disabled={busy || (!current && !error)} onClick={send}>
          {busy ? 'Sending…' : current || !error ? 'Send' : 'Send original'}
        </button>
      </div>
    </>}
  </div>;
}
