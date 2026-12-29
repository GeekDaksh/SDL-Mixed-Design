// Pixel swap: square blocks of paper cover the old content in random order, the content changes, then the blocks clear.
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function pixelSwap(cv: HTMLCanvasElement, color: string, swap: () => void, block = 14) {
  if (still()) { swap(); return () => {}; }
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
  const ctx = cv.getContext('2d')!; const b = block * dpr;
  const cols = Math.ceil(cv.width / b), rows = Math.ceil(cv.height / b), n = cols * rows;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [order[i], order[j]] = [order[j], order[i]]; }
  const IN = 150, OUT = 210; let t0 = 0, swapped = false, raf = 0;
  const draw = (k: number) => {
    ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillStyle = color;
    const m = Math.round(n * k);
    for (let i = 0; i < m; i++) { const c = order[i]; ctx.fillRect((c % cols) * b, ((c / cols) | 0) * b, b + 1, b + 1); }
  };
  const tick = (t: number) => {
    if (!t0) t0 = t; const e = t - t0;
    if (e < IN) draw(e / IN);
    else { if (!swapped) { swapped = true; swap(); } if (e < IN + OUT) draw(1 - (e - IN) / OUT); else { ctx.clearRect(0, 0, cv.width, cv.height); return; } }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); if (!swapped) swap(); ctx.clearRect(0, 0, cv.width, cv.height); };
}

// Reveal: blocks clear away once, the first time an element comes into view.
export function pixelReveal(el: HTMLElement, color: string) {
  if (still()) return;
  const cv = document.createElement('canvas'); cv.className = 'reveal'; cv.setAttribute('aria-hidden', 'true'); el.appendChild(cv);
  const r = el.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const ctx = cv.getContext('2d')!; ctx.fillStyle = color; ctx.fillRect(0, 0, cv.width, cv.height);
  const io = new IntersectionObserver(es => {
    if (!es[0].isIntersecting) return; io.disconnect();
    const b = 22 * dpr, cols = Math.ceil(cv.width / b), rows = Math.ceil(cv.height / b), n = cols * rows;
    // clear roughly top-left to bottom-right with noise, so it reads as a sweep, not static
    const key = Array.from({ length: n }, (_, c) => ((c % cols) + ((c / cols) | 0)) / (cols + rows) + Math.random() * 0.35);
    const order = Array.from({ length: n }, (_, i) => i).sort((a, z) => key[a] - key[z]);
    let t0 = 0; const D = 520;
    const tick = (t: number) => {
      if (!t0) t0 = t; const k = Math.min(1, (t - t0) / D), m = Math.round(n * k);
      for (let i = 0; i < m; i++) { const c = order[i]; ctx.clearRect((c % cols) * b, ((c / cols) | 0) * b, b + 1, b + 1); }
      if (k < 1) requestAnimationFrame(tick); else cv.remove();
    };
    requestAnimationFrame(tick);
  }, { threshold: 0.25 });
  io.observe(el);
}
