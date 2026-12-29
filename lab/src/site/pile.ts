// The footer pile: things from the lab drop onto the giant wordmark and settle on the letters.
// Each piece collides as its own shape (box, cone, pail or stone). A mouse pushes them; touch scrolls as normal.
import Matter from 'matter-js';
export type Sprite = { src: string; shape: 'box' | 'cone' | 'pail' | 'round'; size: number; many: number; w: number; h: number };

export function createPile(wrap: HTMLElement, word: HTMLElement, cv: HTMLCanvasElement, sprites: Sprite[]) {
  const { Engine, Bodies, Composite, Body } = Matter, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const imgs = sprites.map(s => { const i = new Image(); i.src = s.src; i.onload = () => { if (!raf) draw(); }; return i; }), ctx = cv.getContext('2d')!;
  let engine = Engine.create(), W = 0, H = 0, dropped = false, visible = false, raf = 0, s = 11, lastW = 0;
  type Piece = { b: Matter.Body; k: number; w: number; h: number; ox: number; oy: number }; let pieces: Piece[] = [];
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const UP = 460;   // the canvas reaches up past the columns, so pieces fall in from the top of the footer
  const W0 = () => wrap.clientWidth;
  const layout = () => {
    word.style.fontSize = '100px';
    const cs = getComputedStyle(wrap), inner = wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const fs = Math.floor(Math.min(100 * inner / word.scrollWidth * 0.99, W0() < 760 ? 1e4 : wrap.clientHeight * 0.74)); word.style.fontSize = `${fs}px`;
    const dpr = Math.min(2, devicePixelRatio); W = wrap.clientWidth; H = wrap.clientHeight; lastW = W; cv.width = W * dpr; cv.height = (H + UP) * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, UP * dpr);
    engine = Engine.create({ enableSleeping: true }); pieces = []; dropped = false;
    // every letter is a solid block, as tall as its real outline (macron included)
    const box = wrap.getBoundingClientRect(), m = document.createElement('canvas').getContext('2d')!; m.font = `800 ${fs}px "Big Shoulders Display"`;
    const ref = m.measureText('H'), asc = ref.fontBoundingBoxAscent, desc = ref.fontBoundingBoxDescent;
    for (const sp of Array.from(word.children) as HTMLElement[]) {
      const b = sp.getBoundingClientRect(), t = m.measureText(sp.textContent || ''), base = b.top - box.top + (b.height - asc - desc) / 2 + asc, top = base - t.actualBoundingBoxAscent;
      Composite.add(engine.world, Bodies.rectangle(b.left - box.left + b.width / 2, (top + H) / 2, b.width * 0.96, H - top, { isStatic: true, friction: 0.9 }));
    }
    Composite.add(engine.world, [Bodies.rectangle(W / 2, H + 30, W * 2, 60, { isStatic: true }), Bodies.rectangle(-30, 0, 60, H * 8, { isStatic: true }), Bodies.rectangle(W + 30, 0, 60, H * 8, { isStatic: true })]);
  };
  const drop = () => {
    if (dropped) return; dropped = true; const u = (W < 760 ? 54 : Math.min(84, W * 0.046)) ; const list: number[] = [];
    sprites.forEach((sp, k) => { for (let i = 0; i < Math.round(sp.many * (W < 760 ? 0.6 : 0.85)); i++) list.push(k); });
    list.sort(() => r() - 0.5);
    list.forEach((k, i) => {
      const sp = sprites[k], h = sp.size * u * (0.92 + r() * 0.16), w = h * sp.w / sp.h, x = w / 2 + r() * (W - w), y = -h - i * H * 0.07 - r() * 60, o = { restitution: 0.12, friction: 0.7, frictionAir: 0.01, density: 0.002 };
      const poly = (a: number, c: number) => Bodies.fromVertices(x, y, [[{ x: -a * w / 2, y: -h / 2 }, { x: a * w / 2, y: -h / 2 }, { x: c * w / 2, y: h / 2 }, { x: -c * w / 2, y: h / 2 }]], o);
      const b = sp.shape === 'round' ? Bodies.circle(x, y, h * 0.46, o) : sp.shape === 'cone' ? poly(0.55, 0.98) : sp.shape === 'pail' ? poly(0.98, 0.8) : Bodies.rectangle(x, y, w * 0.94, h * 0.94, o);
      const oy = sp.shape === 'cone' || sp.shape === 'pail' ? (b.bounds.min.y + b.bounds.max.y) / 2 - b.position.y : 0;   // centre of mass is not the picture's centre
      Body.setAngle(b, (r() - 0.5) * 1.4); pieces.push({ b, k, w, h, ox: 0, oy }); Composite.add(engine.world, b);
    });
    if (still()) { for (let i = 0; i < 900; i++) Engine.update(engine, 1000 / 60); draw(); }
  };
  const draw = () => {
    ctx.clearRect(0, -UP, W, H + UP);
    for (const p of pieces) { const im = imgs[p.k]; if (!im.complete || !im.naturalWidth) continue; ctx.save(); ctx.translate(p.b.position.x, p.b.position.y); ctx.rotate(p.b.angle);
      ctx.drawImage(im, -p.w / 2 + p.ox, -p.h / 2 + p.oy, p.w, p.h); ctx.restore(); }
  };
  let mx = -1e4, my = -1e4;
  const pm = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; const b = wrap.getBoundingClientRect(); mx = e.clientX - b.left; my = e.clientY - b.top; }, pl = () => { mx = my = -1e4; };
  wrap.addEventListener('pointermove', pm); wrap.addEventListener('pointerleave', pl);
  let last = 0;
  const tick = (now = 0) => {
    const steps = Math.min(5, Math.max(1, Math.round((now - last) / 16.7))); last = now;   // same speed on slow screens
    for (const { b } of pieces) { const dx = b.position.x - mx, dy = b.position.y - my, d = Math.hypot(dx, dy), R = 110; if (d < R && d > 1) { Matter.Sleeping.set(b, false); const f = 0.0035 * b.mass * (1 - d / R); Body.applyForce(b, b.position, { x: dx / d * f, y: dy / d * f - 0.0015 * b.mass }); } }
    for (let i = 0; i < steps; i++) Engine.update(engine, 1000 / 60);
    draw(); raf = visible && !still() ? requestAnimationFrame(tick) : 0;
  };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { drop(); if (!raf && !still()) raf = requestAnimationFrame(tick); } }, { threshold: 0.2 });
  let rt = 0; const relayout = () => { layout(); if (visible) drop(); else draw(); };
  const onR = () => { if (wrap.clientWidth === lastW) return; clearTimeout(rt); rt = window.setTimeout(relayout, 200); };
  addEventListener('resize', onR); layout(); io.observe(wrap);
  document.fonts.load('800 100px "Big Shoulders Display"', 'PRAMĀṆA').then(relayout);
  return () => { io.disconnect(); cancelAnimationFrame(raf); clearTimeout(rt); removeEventListener('resize', onR); wrap.removeEventListener('pointermove', pm); wrap.removeEventListener('pointerleave', pl); };
}
