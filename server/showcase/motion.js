(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!Element.prototype.animate || !window.IntersectionObserver || motion.matches) return;
  const ease = 'cubic-bezier(.19,1,.28,1)';
  const playing = new Set();
  function play(el, frames, duration, delay = 0) {
    const animation = el.animate(frames, { duration, delay, easing: ease, fill: 'backwards' });
    playing.add(animation);
    const done = () => playing.delete(animation);
    animation.onfinish = animation.oncancel = done;
    return animation;
  }

  // Keep the real heading for text selection, kerning and screen readers.
  // Animate a temporary copy of each glyph at its measured position.
  function lettering(title) {
    const bounds = title.getBoundingClientRect();
    const layer = document.createElement('span');
    layer.className = 'letter-layer';
    layer.setAttribute('aria-hidden', 'true');
    const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let lastLine, delay = 0;
    const glyphs = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const style = getComputedStyle(node.parentElement);
      for (let i = 0; i < node.length; i++) {
        if (!node.data[i].trim()) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const r = range.getBoundingClientRect();
        if (!r.width) continue;
        if (lastLine !== undefined && r.top > lastLine + 5) delay += 85;
        lastLine = r.top;
        const glyph = document.createElement('span');
        glyph.textContent = node.data[i];
        glyph.style.color = style.color;
        glyph.style.left = r.left - bounds.left + 'px';
        glyph.style.top = r.top - bounds.top + 'px';
        glyph.style.height = r.height + 'px';
        glyph.style.lineHeight = r.height + 'px';
        layer.append(glyph);
        glyphs.push({ glyph, delay });
        delay += title.tagName === 'H1' ? 28 : 20;
      }
    }
    if (!glyphs.length) return;
    title.append(layer);
    title.classList.add('revealing');
    const animations = glyphs.map(({glyph, delay}) => play(glyph, [
      { opacity: 0, transform: 'translateY(32%) rotateX(-48deg) rotateZ(5deg)' },
      { opacity: 1, transform: 'translateY(0) rotateX(0) rotateZ(0)' }
    ], 620, delay));
    Promise.allSettled(animations.map(a => a.finished)).then(() => {
      layer.remove();
      title.classList.remove('revealing');
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target;
      observer.unobserve(el);
      if (motion.matches) continue;
      if (el.matches('h1,h2')) lettering(el);
      else if (el.matches('.orbit')) play(el, [
        {opacity:0,transform:'translate(-50%,-50%) rotate(-12deg) scale(.85)'},
        {opacity:1,transform:'translate(-50%,-50%) rotate(0) scale(1)'}
      ], 1150);
      else {
        const delay = el.matches('.pitch p') ? 320 : el.matches('.actions') ? 430 :
          el.matches('.proof') ? 510 : el.matches('.cards button') ? [...el.parentElement.children].indexOf(el)*85 : 0;
        play(el, [{opacity:0,transform:'translateY(20px)'},{opacity:1,transform:'translateY(0)'}],680,delay);
      }
    }
  }, {threshold:0.06});
  document.querySelectorAll('h1,h2,.pitch p,.actions,.proof,.cards button,.orbit,.footlinks').forEach(el=>observer.observe(el));
  function stop() { for (const animation of playing) animation.cancel(); }
  let width = innerWidth;
  addEventListener('resize', () => {
    if (width !== innerWidth) { width = innerWidth; stop(); }
  });
  motion.addEventListener('change', () => {
    if (motion.matches) { observer.disconnect(); stop(); }
  });
})();
